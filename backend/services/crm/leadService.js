const Lead = require("../../models/Lead");
const LeadActivity = require("../../models/LeadActivity");

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const asArray = (v) => (v === undefined || v === null || v === "" ? [] : Array.isArray(v) ? v : String(v).split(","));
const toBool = (v) => (v === true || v === "true" ? true : v === false || v === "false" ? false : undefined);

/** Translate a filter object (from query string, segment, automation, campaign) into a Mongo query. */
const buildLeadQuery = (f = {}) => {
  const q = {};
  const and = [];

  if (toBool(f.archived) !== true) q.isArchived = { $ne: true };

  if (f.search) {
    // Fast path: every typed word must prefix-match an indexed token (name/email/phone/destination/tag words)
    const toks = String(f.search).toLowerCase().trim().split(/\s+/).filter(Boolean).slice(0, 5);
    for (const tok of toks) {
      const digits = tok.replace(/\D/g, "");
      const alts = [{ searchTokens: { $regex: "^" + escapeRegex(tok) } }];
      if (digits.length >= 3 && digits.length >= tok.length - 2) alts.push({ searchTokens: { $regex: "^" + digits } });
      and.push(alts.length > 1 ? { $or: alts } : alts[0]);
    }
  }
  // Custom-field filters arrive as cf_<key>=value
  for (const [k, v] of Object.entries(f)) {
    if (!k.startsWith("cf_") || v === undefined || v === "") continue;
    const key = k.slice(3);
    if (!/^[a-z][a-z0-9_]{0,29}$/.test(key)) continue;
    q[`custom.${key}`] = new RegExp("^" + escapeRegex(String(v)) + "$", "i");
  }
  const stages = asArray(f.stages ?? f.stage);
  if (stages.length) q.stage = { $in: stages };
  const sources = asArray(f.sources ?? f.source);
  if (sources.length) q.source = { $in: sources };
  const tags = asArray(f.tags ?? f.tag).map((t) => String(t).trim().toLowerCase()).filter(Boolean);
  if (tags.length) q.tags = { $in: tags };
  const excludeTags = asArray(f.excludeTags).map((t) => String(t).trim().toLowerCase()).filter(Boolean);
  if (excludeTags.length) q.tags = { ...(q.tags || {}), $nin: excludeTags };

  if (f.owner === "unassigned") q.owner = { $exists: false };
  else if (f.owner) q.owner = f.owner;

  const score = {};
  if (f.minScore !== undefined && f.minScore !== "") score.$gte = Number(f.minScore);
  if (f.maxScore !== undefined && f.maxScore !== "") score.$lte = Number(f.maxScore);
  if (f.temperature === "hot") score.$gte = 70;
  if (f.temperature === "warm") Object.assign(score, { $gte: 40, $lt: 70 });
  if (f.temperature === "cold") score.$lt = 40;
  if (Object.keys(score).length) q.score = score;

  if (toBool(f.hasPhone) === true) q.phone = { $exists: true, $ne: "" };
  if (toBool(f.hasEmail) === true) q.email = { $exists: true, $ne: "" };
  if (toBool(f.subscribed) !== undefined) q.subscribed = toBool(f.subscribed);
  if (f.destination) q.destinationInterest = new RegExp(escapeRegex(f.destination), "i");
  if (f.country) q.country = new RegExp(escapeRegex(f.country), "i");

  const created = {};
  if (f.createdAfter) created.$gte = new Date(f.createdAfter);
  if (f.createdBefore) created.$lte = new Date(f.createdBefore);
  if (Object.keys(created).length) q.createdAt = created;

  if (f.inactiveDays) {
    q.lastActivityAt = { $lt: new Date(Date.now() - Number(f.inactiveDays) * 86400000) };
    if (!stages.length) q.stage = { $nin: ["won", "lost"] };
  }
  if (toBool(f.followUpDue) === true) q.nextFollowUpAt = { $lte: new Date() };

  if (and.length) q.$and = and;
  return q;
};

const fire = (type, lead, payload) => {
  // lazy require to avoid circular dependency
  try {
    return require("./automationEngine").fireTrigger(type, lead, payload);
  } catch (err) {
    console.error("[CRM] trigger failed:", err.message);
  }
};

const logActivity = async (leadId, data = {}) => {
  const activity = await LeadActivity.create({ lead: leadId, ...data });
  const set = { lastActivityAt: new Date() };
  const contactTypes = ["call", "email", "whatsapp", "sms", "meeting"];
  if (contactTypes.includes(data.type) && data.direction !== "internal") set.lastContactedAt = new Date();
  await Lead.updateOne({ _id: leadId }, { $set: set });
  return activity;
};

const settingsSvc = () => require("./settingsService");

const pickDefined = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== ""));

/**
 * Create or merge a lead by email/phone. Never throws to callers that use captureLeadSafe.
 */
const captureLead = async (data, opts = {}) => {
  const email = data.email ? String(data.email).trim().toLowerCase() : undefined;
  const phone = data.phone ? String(data.phone).trim() : undefined;
  if (!email && !phone) throw new Error("Lead needs an email or phone");

  let lead = null;
  if (email) lead = await Lead.findOne({ email });
  if (!lead && phone && !email) lead = await Lead.findOne({ phone });

  const incoming = pickDefined({
    name: data.name,
    phone,
    country: data.country,
    city: data.city,
    destinationInterest: data.destinationInterest,
    tourInterest: data.tourInterest,
    budget: data.budget,
    travelers: data.travelers,
    travelDates: data.travelDates,
    user: data.user,
    utm: data.utm,
    referrer: data.referrer,
    landingPage: data.landingPage,
  });
  const tags = asArray(data.tags).map((t) => String(t).trim().toLowerCase()).filter(Boolean);

  if (lead) {
    // merge only into empty fields so we never clobber what the team already curated
    for (const [k, v] of Object.entries(incoming)) {
      if (k === "name") continue;
      if (lead[k] === undefined || lead[k] === null || lead[k] === "") lead[k] = v;
    }
    if (data.dealValue) lead.dealValue = Math.max(lead.dealValue || 0, data.dealValue);
    const newTags = tags.filter((t) => !lead.tags.includes(t));
    if (newTags.length) lead.tags.push(...newTags);
    if (data.stage && opts.forceStage) lead.stage = data.stage;
    if (data.custom) settingsSvc().applyCustom(lead, data.custom, await settingsSvc().fieldDefs());
    lead.lastActivityAt = new Date();
    await lead.save();
    await logActivity(lead._id, {
      type: "system",
      subject: opts.activitySubject || `Returned via ${(data.source || "website").replace(/_/g, " ")}`,
      body: data.notes || undefined,
      direction: "inbound",
    });
    if (!opts.silent) for (const t of newTags) await fire("tag_added", lead, { tag: t });
    return { lead, created: false };
  }

  const defs = await settingsSvc().fieldDefs();
  lead = new Lead({
    email,
    ...incoming,
    name: data.name || (email ? email.split("@")[0] : phone),
    source: data.source || "website",
    sourceDetail: data.sourceDetail,
    stage: data.stage || "new",
    dealValue: data.dealValue || 0,
    notes: data.notes,
    tags,
    subscribed: data.subscribed !== false,
    owner: data.owner,
    createdBy: data.createdBy,
  });
  if (data.custom) settingsSvc().applyCustom(lead, data.custom, defs);
  if (!lead.owner && !opts.skipAssignment) {
    const ownerId = await settingsSvc().pickOwner(lead).catch(() => null);
    if (ownerId) lead.owner = ownerId;
  }
  await lead.save();
  await logActivity(lead._id, {
    type: "system",
    subject: opts.activitySubject || `Lead created from ${(lead.source || "website").replace(/_/g, " ")}`,
    body: data.notes || undefined,
    direction: "inbound",
  });
  if (!opts.silent) {
    fire("lead_created", lead);
    for (const t of tags) fire("tag_added", lead, { tag: t });
  }
  return { lead, created: true };
};

const captureLeadSafe = async (data, opts) => {
  try {
    return await captureLead(data, opts);
  } catch (err) {
    console.error("[CRM] captureLead failed:", err.message);
    return null;
  }
};

const changeStage = async (lead, stage, { user, reason, force } = {}) => {
  if (lead.stage === stage) return lead;
  if (!force) await settingsSvc().assertStageAllowed(lead, stage);
  const from = lead.stage;
  lead.stage = stage;
  if (stage === "lost" && reason) lead.lostReason = reason;
  await lead.save();
  await logActivity(lead._id, {
    type: "stage_change",
    subject: `Stage changed: ${from} → ${stage}`,
    body: reason || undefined,
    meta: { from, to: stage },
    createdBy: user,
  });
  fire("stage_changed", lead, { from, to: stage });
  return lead;
};

const addTags = async (lead, tags) => {
  const clean = asArray(tags).map((t) => String(t).trim().toLowerCase()).filter(Boolean);
  const added = clean.filter((t) => !lead.tags.includes(t));
  if (!added.length) return lead;
  lead.tags.push(...added);
  await lead.save();
  for (const t of added) fire("tag_added", lead, { tag: t });
  return lead;
};

const unsubscribeLead = async (leadId, reason = "Unsubscribed via email link") => {
  const lead = await Lead.findById(leadId);
  if (!lead || !lead.subscribed) return lead;
  lead.subscribed = false;
  lead.unsubscribedAt = new Date();
  await lead.save();
  await logActivity(lead._id, { type: "system", subject: reason, direction: "inbound" });
  return lead;
};

/** Called when a registered user books/pays — promotes lead to a won customer. */
const recordBookingForUser = async (user, booking, tour) => {
  try {
    const total = booking?.price?.totalPrice || 0;
    const { lead } = await captureLead(
      {
        name: user.name,
        email: user.email,
        phone: user.phone,
        user: user._id,
        source: "booking",
        destinationInterest: tour?.name,
        tourInterest: tour?._id,
        travelers: booking?.numberOfTravelers,
        tags: ["customer"],
      },
      { activitySubject: `Booking ${booking?.bookingReference || ""} confirmed` }
    );
    lead.bookingsCount = (lead.bookingsCount || 0) + 1;
    lead.lifetimeValue = (lead.lifetimeValue || 0) + total;
    lead.dealValue = total;
    await lead.save();
    if (lead.stage !== "won") await changeStage(lead, "won", { force: true });
    await fire("booking_confirmed", lead, { bookingId: booking?._id, tour: tour?.name, total });
    return lead;
  } catch (err) {
    console.error("[CRM] recordBookingForUser failed:", err.message);
  }
};

module.exports = {
  buildLeadQuery,
  logActivity,
  captureLead,
  captureLeadSafe,
  changeStage,
  addTags,
  unsubscribeLead,
  recordBookingForUser,
};
