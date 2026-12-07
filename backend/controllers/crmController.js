const Lead = require("../models/Lead");
const LeadActivity = require("../models/LeadActivity");
const CrmTask = require("../models/CrmTask");
const Campaign = require("../models/Campaign");
const CampaignRecipient = require("../models/CampaignRecipient");
const Segment = require("../models/Segment");
const EmailTemplate = require("../models/EmailTemplate");
const Automation = require("../models/Automation");
const AutomationRun = require("../models/AutomationRun");
const User = require("../models/User");
const Booking = require("../models/Booking");
const Query = require("../models/Query");
const catchAsync = require("../utils/catchAsync");
const AppError = require("../utils/AppError");
const leadService = require("../services/crm/leadService");
const campaignService = require("../services/crm/campaignService");
const automationEngine = require("../services/crm/automationEngine");
const mailer = require("../services/crm/mailer");
const settingsService = require("../services/crm/settingsService");
const crypto = require("crypto");
const { RECIPES, TEMPLATES } = require("../services/crm/recipes");
const { STAGES, SOURCES, STAGE_PROBABILITY } = Lead;

const ok = (res, data, status = 200, extra = {}) => res.status(status).json({ status: "success", ...extra, data });

const pageParams = (q, defLimit = 25) => {
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(q.limit, 10) || defLimit));
  return { page, limit, skip: (page - 1) * limit };
};

const LEAD_FIELDS = [
  "name", "email", "phone", "country", "city", "source", "sourceDetail",
  "destinationInterest", "tourInterest", "budget", "travelers", "travelDates",
  "dealValue", "notes", "owner", "nextFollowUpAt", "subscribed", "doNotCall", "lostReason",
];
const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

/* ───────────────────────────── META ───────────────────────────── */
let metaCache = { at: 0, data: null };
exports.getMeta = catchAsync(async (req, res) => {
  if (!metaCache.data || Date.now() - metaCache.at > 20000) {
    const [team, tags, settings] = await Promise.all([
      User.find({ role: "admin" }).select("name email avatar").lean(),
      Lead.distinct("tags"),
      settingsService.get(),
    ]);
    const A = require("../models/Automation");
    metaCache = {
      at: Date.now(),
      data: {
        stages: STAGES.map((s) => ({ key: s, probability: STAGE_PROBABILITY[s] })),
        sources: SOURCES,
        triggers: A.TRIGGERS,
        nodeTypes: A.NODE_TYPES,
        stepTypes: A.NODE_TYPES,
        operators: require("../services/crm/expr").OPERATORS,
        team,
        tags: tags.sort(),
        customFields: settings.customFields || [],
        mergeTags: ["name", "firstName", "email", "phone", "destination", "siteUrl", "toursUrl", "giftCardsUrl", "unsubscribeUrl", "custom.<field>", "lead.<field>", "trigger.<value>"],
      },
    };
  }
  ok(res, metaCache.data);
});
exports.invalidateMeta = () => (metaCache = { at: 0, data: null });

/* ─────────────────────────── DASHBOARD ─────────────────────────── */
const dashCache = new Map();
exports.getDashboard = catchAsync(async (req, res) => {
  const days = Math.min(365, Math.max(7, parseInt(req.query.days, 10) || 30));
  const hit = dashCache.get(days);
  if (hit && Date.now() - hit.at < 20000 && !req.query.fresh) return ok(res, hit.data);
  const since = new Date(Date.now() - days * 86400000);
  const prevSince = new Date(since.getTime() - days * 86400000);
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(startOfDay.getTime() + 86400000);
  const live = { isArchived: { $ne: true } };

  const [
    totalLeads, newLeads, prevNewLeads, wonAgg, prevWon, lostCount, funnel, bySource, perDay, wonPerDay,
    overdueTasks, dueToday, openTasks, hotLeads, followUps, recentCampaigns, recentActivities,
    subscribed, pipelineOpen, callsToday, unassigned, ownerBoard,
  ] = await Promise.all([
    Lead.countDocuments(live),
    Lead.countDocuments({ ...live, createdAt: { $gte: since } }),
    Lead.countDocuments({ ...live, createdAt: { $gte: prevSince, $lt: since } }),
    Lead.aggregate([
      { $match: { ...live, stage: "won", wonAt: { $gte: since } } },
      { $group: { _id: null, count: { $sum: 1 }, value: { $sum: "$dealValue" } } },
    ]),
    Lead.countDocuments({ ...live, stage: "won", wonAt: { $gte: prevSince, $lt: since } }),
    Lead.countDocuments({ ...live, stage: "lost", lostAt: { $gte: since } }),
    Lead.aggregate([
      { $match: live },
      { $group: { _id: "$stage", count: { $sum: 1 }, value: { $sum: "$dealValue" } } },
    ]),
    Lead.aggregate([
      { $match: { ...live, createdAt: { $gte: since } } },
      { $group: { _id: "$source", count: { $sum: 1 }, won: { $sum: { $cond: [{ $eq: ["$stage", "won"] }, 1, 0] } } } },
      { $sort: { count: -1 } },
    ]),
    Lead.aggregate([
      { $match: { ...live, createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, count: { $sum: 1 } } },
    ]),
    Lead.aggregate([
      { $match: { ...live, stage: "won", wonAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$wonAt" } }, count: { $sum: 1 }, value: { $sum: "$dealValue" } } },
    ]),
    CrmTask.countDocuments({ status: "open", dueAt: { $lt: startOfDay } }),
    CrmTask.countDocuments({ status: "open", dueAt: { $gte: startOfDay, $lt: endOfDay } }),
    CrmTask.countDocuments({ status: "open" }),
    Lead.find({ ...live, stage: { $nin: ["won", "lost"] } }).sort("-score").limit(6).select("name email phone score stage source destinationInterest owner").populate("owner", "name"),
    Lead.find({ ...live, stage: { $nin: ["won", "lost"] }, nextFollowUpAt: { $lte: endOfDay } }).sort("nextFollowUpAt").limit(8).select("name phone stage nextFollowUpAt score"),
    Campaign.find().sort("-createdAt").limit(5).select("name status stats sentAt scheduledAt createdAt"),
    LeadActivity.find().sort("-createdAt").limit(12).populate("lead", "name").populate("createdBy", "name"),
    Lead.countDocuments({ ...live, subscribed: true, email: { $exists: true } }),
    Lead.aggregate([
      { $match: { ...live, stage: { $nin: ["won", "lost"] } } },
      { $group: { _id: null, value: { $sum: "$dealValue" }, weighted: { $sum: { $multiply: ["$dealValue", { $divide: [{ $switch: { branches: Object.entries(STAGE_PROBABILITY).map(([k, v]) => ({ case: { $eq: ["$stage", k] }, then: v })), default: 0 } }, 100] }] } } } },
    ]),
    LeadActivity.countDocuments({ type: "call", createdAt: { $gte: startOfDay } }),
    Lead.countDocuments({ ...live, owner: { $exists: false }, stage: { $nin: ["won", "lost"] } }),
    Lead.aggregate([
      { $match: { ...live, owner: { $exists: true } } },
      { $group: { _id: "$owner", leads: { $sum: 1 }, won: { $sum: { $cond: [{ $eq: ["$stage", "won"] }, 1, 0] } }, value: { $sum: { $cond: [{ $eq: ["$stage", "won"] }, "$dealValue", 0] } } } },
      { $sort: { leads: -1 } },
      { $limit: 8 },
    ]),
  ]);

  // fill gaps in the daily series
  const series = [];
  const perDayMap = Object.fromEntries(perDay.map((d) => [d._id, d.count]));
  const wonMap = Object.fromEntries(wonPerDay.map((d) => [d._id, d]));
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    series.push({ date: d, leads: perDayMap[d] || 0, won: wonMap[d]?.count || 0, revenue: wonMap[d]?.value || 0 });
  }

  const owners = await User.find({ _id: { $in: ownerBoard.map((o) => o._id) } }).select("name");
  const ownerName = Object.fromEntries(owners.map((u) => [String(u._id), u.name]));

  const won = wonAgg[0] || { count: 0, value: 0 };
  const closed = won.count + lostCount;
  const stageMap = Object.fromEntries(funnel.map((f) => [f._id, f]));

  const payload = {
    period: { days },
    kpis: {
      totalLeads,
      newLeads,
      newLeadsChange: prevNewLeads ? Math.round(((newLeads - prevNewLeads) / prevNewLeads) * 100) : null,
      won: won.count,
      wonChange: prevWon ? Math.round(((won.count - prevWon) / prevWon) * 100) : null,
      wonValue: won.value,
      lost: lostCount,
      winRate: closed ? Math.round((won.count / closed) * 100) : 0,
      pipelineValue: pipelineOpen[0]?.value || 0,
      weightedPipeline: Math.round(pipelineOpen[0]?.weighted || 0),
      subscribed,
      overdueTasks,
      dueToday,
      openTasks,
      callsToday,
      unassigned,
    },
    funnel: STAGES.map((s) => ({ stage: s, count: stageMap[s]?.count || 0, value: stageMap[s]?.value || 0 })),
    bySource: bySource.map((s) => ({ source: s._id, count: s.count, won: s.won })),
    series,
    hotLeads,
    followUps,
    recentCampaigns,
    recentActivities,
    team: ownerBoard.map((o) => ({ owner: ownerName[String(o._id)] || "Unknown", leads: o.leads, won: o.won, value: o.value })),
  };
  dashCache.set(days, { at: Date.now(), data: payload });
  ok(res, payload);
});

/* ───────────────────────────── LEADS ───────────────────────────── */
const SORTS = {
  newest: "-createdAt",
  oldest: "createdAt",
  score: "-score",
  name: "name",
  activity: "-lastActivityAt",
  value: "-dealValue",
  followup: "nextFollowUpAt",
};

exports.getLeads = catchAsync(async (req, res) => {
  const { page, limit, skip } = pageParams(req.query);
  const q = leadService.buildLeadQuery(req.query);
  const sort = SORTS[req.query.sort] || SORTS.newest;
  const [rows, total] = await Promise.all([
    Lead.find(q).sort(sort).skip(skip).limit(limit).select("-searchTokens -alternateEmails").populate("owner", "name email").populate("tourInterest", "name slug").lean(),
    Lead.countDocuments(q),
  ]);
  const leads = rows.map((l) => ({ ...l, id: String(l._id), temperature: l.score >= 70 ? "hot" : l.score >= 40 ? "warm" : "cold", probability: STAGE_PROBABILITY[l.stage] ?? 0 }));
  ok(res, { leads }, 200, { results: leads.length, total, page, pages: Math.ceil(total / limit) });
});

exports.createLead = catchAsync(async (req, res, next) => {
  if (!req.body.email && !req.body.phone) return next(new AppError("A lead needs an email or a phone number", 400));
  if (!req.body.name) return next(new AppError("Name is required", 400));
  const exists = req.body.email && (await Lead.findOne({ email: String(req.body.email).toLowerCase().trim() }));
  if (exists) return next(new AppError("A lead with this email already exists", 409));
  const { lead } = await leadService.captureLead(
    { ...pick(req.body, LEAD_FIELDS), custom: req.body.custom, tags: req.body.tags, source: req.body.source || "manual", stage: req.body.stage, createdBy: req.user._id, owner: req.body.owner || req.user._id },
    { activitySubject: `Lead added manually by ${req.user.name}` }
  );
  ok(res, { lead }, 201);
});

exports.getLead = catchAsync(async (req, res, next) => {
  const lead = await Lead.findById(req.params.id).populate("owner", "name email").populate("tourInterest", "name slug").populate("user", "name email");
  if (!lead) return next(new AppError("Lead not found", 404));
  const [activities, tasks, runs, recipients, bookings] = await Promise.all([
    LeadActivity.find({ lead: lead._id }).sort("-createdAt").limit(150).populate("createdBy", "name"),
    CrmTask.find({ lead: lead._id }).sort({ status: -1, dueAt: 1 }).limit(50).populate("assignedTo", "name"),
    AutomationRun.find({ lead: lead._id }).sort("-createdAt").limit(10).populate("automation", "name"),
    CampaignRecipient.find({ lead: lead._id }).sort("-createdAt").limit(15).populate("campaign", "name subject"),
    lead.user
      ? Booking.find({ user: lead.user._id }).sort("-createdAt").limit(10).populate("tour", "name slug").select("bookingReference tour startDate status price payment.status numberOfTravelers")
      : [],
  ]);
  ok(res, { lead, activities, tasks, automationRuns: runs, campaigns: recipients, bookings });
});

exports.updateLead = catchAsync(async (req, res, next) => {
  const lead = await Lead.findById(req.params.id);
  if (!lead) return next(new AppError("Lead not found", 404));
  const data = pick(req.body, LEAD_FIELDS);
  if (data.email) data.email = String(data.email).toLowerCase().trim();
  if (data.email && data.email !== lead.email && (await Lead.findOne({ email: data.email, _id: { $ne: lead._id } }))) {
    return next(new AppError("Another lead already uses this email", 409));
  }
  if (data.owner === "") data.owner = undefined;
  const ownerChanged = "owner" in req.body && String(req.body.owner || "") !== String(lead.owner || "");
  Object.assign(lead, data);
  if (req.body.scoreAdjust !== undefined) lead.scoreAdjust = Number(req.body.scoreAdjust) || 0;
  if (req.body.custom && typeof req.body.custom === "object") settingsService.applyCustom(lead, req.body.custom, await settingsService.fieldDefs());
  if (req.body.tags) {
    const next_ = req.body.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean);
    const added = next_.filter((t) => !lead.tags.includes(t));
    lead.tags = [...new Set(next_)];
    await lead.save();
    for (const t of added) require("../services/crm/automationEngine").fireTrigger("tag_added", lead, { tag: t });
  } else {
    await lead.save();
  }
  if (req.body.stage && req.body.stage !== lead.stage) {
    await leadService.changeStage(lead, req.body.stage, { user: req.user._id, reason: req.body.lostReason });
  }
  if (ownerChanged) {
    const u = lead.owner ? await User.findById(lead.owner).select("name") : null;
    await leadService.logActivity(lead._id, { type: "system", subject: u ? `Assigned to ${u.name}` : "Unassigned", createdBy: req.user._id });
  }
  const fresh = await Lead.findById(lead._id).populate("owner", "name email").populate("tourInterest", "name slug");
  ok(res, { lead: fresh });
});

exports.deleteLead = catchAsync(async (req, res, next) => {
  const lead = await Lead.findByIdAndDelete(req.params.id);
  if (!lead) return next(new AppError("Lead not found", 404));
  await Promise.all([
    LeadActivity.deleteMany({ lead: lead._id }),
    CrmTask.deleteMany({ lead: lead._id }),
    AutomationRun.updateMany({ lead: lead._id, status: "active" }, { status: "cancelled" }),
  ]);
  res.status(204).json({ status: "success", data: null });
});

exports.changeLeadStage = catchAsync(async (req, res, next) => {
  const { stage, reason } = req.body;
  if (!STAGES.includes(stage)) return next(new AppError("Invalid stage", 400));
  const lead = await Lead.findById(req.params.id);
  if (!lead) return next(new AppError("Lead not found", 404));
  if (stage === "lost" && !reason && !lead.lostReason) return next(new AppError("Please provide a reason when marking a lead as lost", 400));
  await leadService.changeStage(lead, stage, { user: req.user._id, reason });
  ok(res, { lead });
});

exports.addActivity = catchAsync(async (req, res, next) => {
  const lead = await Lead.findById(req.params.id);
  if (!lead) return next(new AppError("Lead not found", 404));
  const { type = "note", subject, body, direction, outcome } = req.body;
  if (!subject && !body) return next(new AppError("Add a subject or some notes", 400));
  const activity = await leadService.logActivity(lead._id, {
    type,
    subject,
    body,
    outcome,
    direction: direction || (type === "note" ? "internal" : "outbound"),
    createdBy: req.user._id,
  });
  const fresh = await Lead.findById(lead._id);
  await fresh.save(); // refresh score (lastContactedAt)
  ok(res, { activity }, 201);
});

exports.sendLeadEmail = catchAsync(async (req, res, next) => {
  const lead = await Lead.findById(req.params.id);
  if (!lead) return next(new AppError("Lead not found", 404));
  if (!lead.email) return next(new AppError("This lead has no email address", 400));
  let { subject, html } = req.body;
  if (req.body.templateId) {
    const t = await EmailTemplate.findById(req.body.templateId);
    if (t) {
      subject = subject || t.subject;
      html = html || t.html;
    }
  }
  if (!subject || !html) return next(new AppError("Subject and message are required", 400));
  const body = mailer.render(html, lead);
  const result = await mailer.sendEmail({
    to: lead.email,
    subject: mailer.render(subject, lead).replace(/&amp;/g, "&").replace(/&#39;/g, "'"),
    html: mailer.wrap(body, { footer: `Sent by ${mailer.escapeHtml(req.user.name)} at ${mailer.SITE_NAME}` }),
    fromName: mailer.SITE_NAME,
  });
  if (!result.ok) return next(new AppError(`Email failed: ${result.error}`, 502));
  await Lead.updateOne({ _id: lead._id }, { $inc: { "engagement.emailsSent": 1 } });
  await leadService.logActivity(lead._id, { type: "email", direction: "outbound", subject, body: html.replace(/<[^>]+>/g, " ").slice(0, 1500), createdBy: req.user._id });
  if (lead.stage === "new") await leadService.changeStage(lead, "contacted", { user: req.user._id, force: true });
  ok(res, { sent: true });
});

const CALL_OUTCOMES = ["answered", "no_answer", "voicemail", "busy", "wrong_number", "interested", "not_interested", "callback"];

exports.logCall = catchAsync(async (req, res, next) => {
  const lead = await Lead.findById(req.params.id);
  if (!lead) return next(new AppError("Lead not found", 404));
  const { outcome, notes, nextFollowUpAt, duration } = req.body;
  if (!CALL_OUTCOMES.includes(outcome)) return next(new AppError("Invalid call outcome", 400));

  await leadService.logActivity(lead._id, {
    type: "call",
    direction: "outbound",
    subject: `Call — ${outcome.replace(/_/g, " ")}`,
    body: notes,
    outcome,
    meta: { duration },
    createdBy: req.user._id,
  });

  lead.callAttempts = (lead.callAttempts || 0) + 1;
  lead.lastCallOutcome = outcome;
  lead.lastContactedAt = new Date();
  if (nextFollowUpAt) lead.nextFollowUpAt = new Date(nextFollowUpAt);
  else if (["no_answer", "voicemail", "busy"].includes(outcome)) lead.nextFollowUpAt = new Date(Date.now() + 86400000);
  else if (["answered", "interested"].includes(outcome) && !nextFollowUpAt) lead.nextFollowUpAt = undefined;
  if (outcome === "wrong_number") {
    lead.doNotCall = true;
    if (!lead.tags.includes("wrong-number")) lead.tags.push("wrong-number");
  }
  if (!lead.owner) lead.owner = req.user._id;
  await lead.save();

  if (["answered", "interested", "callback", "voicemail", "no_answer"].includes(outcome) && lead.stage === "new") {
    await leadService.changeStage(lead, "contacted", { user: req.user._id, force: true });
  }
  if (outcome === "interested" && ["new", "contacted"].includes(lead.stage)) {
    await leadService.changeStage(lead, "qualified", { user: req.user._id, force: true });
  }
  if (outcome === "not_interested") {
    await leadService.changeStage(lead, "lost", { user: req.user._id, reason: "Not interested (call)", force: true });
  }
  if (nextFollowUpAt && outcome !== "not_interested" && outcome !== "wrong_number") {
    await CrmTask.create({
      lead: lead._id,
      title: `Call back ${lead.name}`,
      type: "call",
      dueAt: new Date(nextFollowUpAt),
      assignedTo: req.user._id,
      createdBy: req.user._id,
      priority: outcome === "interested" ? "high" : "medium",
    });
  }
  const fresh = await Lead.findById(lead._id);
  ok(res, { lead: fresh });
});

exports.getBoard = catchAsync(async (req, res) => {
  const perStage = Math.min(100, parseInt(req.query.limit, 10) || 40);
  const base = leadService.buildLeadQuery({ ...req.query, stage: undefined, stages: undefined });
  const columns = await Promise.all(
    STAGES.map(async (stage) => {
      const q = { ...base, stage };
      const [leads, count, agg] = await Promise.all([
        Lead.find(q).sort({ score: -1, updatedAt: -1 }).limit(perStage).populate("owner", "name").select("name email phone score stage dealValue source destinationInterest owner nextFollowUpAt tags lastActivityAt createdAt"),
        Lead.countDocuments(q),
        Lead.aggregate([{ $match: q }, { $group: { _id: null, value: { $sum: "$dealValue" } } }]),
      ]);
      return { stage, count, value: agg[0]?.value || 0, probability: STAGE_PROBABILITY[stage], leads };
    })
  );
  ok(res, { columns });
});

exports.getCallQueue = catchAsync(async (req, res) => {
  const { page, limit, skip } = pageParams(req.query, 30);
  const f = { ...req.query, hasPhone: true, stages: req.query.stage || undefined };
  const q = leadService.buildLeadQuery(f);
  q.doNotCall = { $ne: true };
  if (!req.query.stage) q.stage = { $nin: ["won", "lost"] };
  if (req.query.mode === "due") q.nextFollowUpAt = { $lte: new Date() };
  if (req.query.mode === "fresh") q.callAttempts = { $in: [0, null] };
  if (req.query.mode === "retry") q.callAttempts = { $gt: 0 };

  const [leads, total, callsToday, byOutcome] = await Promise.all([
    Lead.find(q)
      .sort({ nextFollowUpAt: 1, score: -1 })
      .skip(skip)
      .limit(limit)
      .populate("owner", "name")
      .select("name phone email score stage source destinationInterest budget travelers travelDates callAttempts lastCallOutcome lastContactedAt nextFollowUpAt owner tags notes"),
    Lead.countDocuments(q),
    (() => {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      return LeadActivity.aggregate([
        { $match: { type: "call", createdAt: { $gte: d } } },
        { $group: { _id: "$outcome", count: { $sum: 1 } } },
      ]);
    })(),
    Promise.resolve(null),
  ]);
  const due = await Lead.countDocuments({ ...q, nextFollowUpAt: { $lte: new Date() } });
  ok(res, { leads, today: { total: callsToday.reduce((s, c) => s + c.count, 0), byOutcome: callsToday }, due, byOutcome }, 200, { total, page, pages: Math.ceil(total / limit) });
});

const csvCell = (v) => {
  if (v === undefined || v === null) return "";
  let s = Array.isArray(v) ? v.join("|") : v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@]/.test(s)) s = "'" + s; // CSV injection guard
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

exports.exportLeads = catchAsync(async (req, res) => {
  const q = leadService.buildLeadQuery(req.query);
  const leads = await Lead.find(q).sort("-createdAt").limit(20000).populate("owner", "name");
  const cols = ["name", "email", "phone", "country", "city", "stage", "source", "score", "destinationInterest", "budget", "travelers", "travelDates", "dealValue", "tags", "owner", "subscribed", "bookingsCount", "lifetimeValue", "createdAt", "lastActivityAt"];
  const rows = leads.map((l) => cols.map((c) => csvCell(c === "owner" ? l.owner?.name : l[c])).join(","));
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="leads-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send([cols.join(","), ...rows].join("\n"));
});

exports.importLeads = catchAsync(async (req, res, next) => {
  const { rows, source = "import", tags = [], owner, runAutomations = false } = req.body;
  if (!Array.isArray(rows) || !rows.length) return next(new AppError("No rows provided", 400));
  if (rows.length > 5000) return next(new AppError("Import is limited to 5,000 rows at a time", 400));
  const result = { created: 0, updated: 0, skipped: 0, errors: [] };
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i] || {};
    const email = String(r.email || "").trim();
    if (!email && !r.phone) {
      result.skipped++;
      continue;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      result.errors.push({ row: i + 1, message: `Invalid email "${email}"` });
      continue;
    }
    try {
      const { created } = await leadService.captureLead(
        {
          name: r.name || [r.firstName, r.lastName].filter(Boolean).join(" ") || undefined,
          email,
          phone: r.phone,
          country: r.country,
          city: r.city,
          destinationInterest: r.destination || r.destinationInterest,
          budget: r.budget ? Number(r.budget) : undefined,
          travelers: r.travelers ? Number(r.travelers) : undefined,
          travelDates: r.travelDates,
          notes: r.notes,
          source,
          tags: [...tags, ...(r.tags ? String(r.tags).split(/[|;,]/) : [])],
          custom: Object.fromEntries(Object.entries(r).filter(([k]) => /^(custom\.|cf_)/.test(k)).map(([k, v]) => [k.replace(/^(custom\.|cf_)/, ""), v])),
          owner,
          createdBy: req.user._id,
        },
        { silent: !runAutomations, activitySubject: "Imported from file" }
      );
      created ? result.created++ : result.updated++;
    } catch (err) {
      result.errors.push({ row: i + 1, message: err.message });
    }
  }
  result.errors = result.errors.slice(0, 50);
  ok(res, result);
});

exports.bulkLeads = catchAsync(async (req, res, next) => {
  const { ids, filters, action, value } = req.body;
  let q;
  if (Array.isArray(ids) && ids.length) {
    if (ids.length > 2000) return next(new AppError("Select at most 2,000 leads", 400));
    q = { _id: { $in: ids } };
  } else if (filters) q = leadService.buildLeadQuery(filters);
  else return next(new AppError("Select some leads first", 400));

  let affected = 0;
  switch (action) {
    case "assign": {
      const r = await Lead.updateMany(q, { $set: value ? { owner: value } : {}, ...(value ? {} : { $unset: { owner: 1 } }) });
      affected = r.modifiedCount;
      break;
    }
    case "stage": {
      if (!STAGES.includes(value)) return next(new AppError("Invalid stage", 400));
      const leads = await Lead.find(q);
      let skipped = 0;
      for (const l of leads) {
        try {
          await leadService.changeStage(l, value, { user: req.user._id, reason: req.body.reason || (value === "lost" ? "Bulk update" : undefined) });
          affected++;
        } catch (e) {
          skipped++;
        }
      }
      if (skipped && !affected) return next(new AppError(`No leads were moved — ${skipped} didn't meet the requirements for "${value}"`, 400));
      break;
    }
    case "add_tag": {
      const leads = await Lead.find(q);
      for (const l of leads) await leadService.addTags(l, value);
      affected = leads.length;
      break;
    }
    case "remove_tag": {
      const t = String(value || "").toLowerCase();
      const r = await Lead.updateMany(q, { $pull: { tags: t } });
      affected = r.modifiedCount;
      break;
    }
    case "subscribe":
    case "unsubscribe": {
      const sub = action === "subscribe";
      const r = await Lead.updateMany(q, { $set: { subscribed: sub, unsubscribedAt: sub ? undefined : new Date() } });
      affected = r.modifiedCount;
      break;
    }
    case "archive": {
      const r = await Lead.updateMany(q, { $set: { isArchived: value !== false } });
      affected = r.modifiedCount;
      break;
    }
    case "delete": {
      const leads = await Lead.find(q).select("_id");
      const idList = leads.map((l) => l._id);
      await Promise.all([
        Lead.deleteMany({ _id: { $in: idList } }),
        LeadActivity.deleteMany({ lead: { $in: idList } }),
        CrmTask.deleteMany({ lead: { $in: idList } }),
        AutomationRun.updateMany({ lead: { $in: idList }, status: "active" }, { status: "cancelled" }),
      ]);
      affected = idList.length;
      break;
    }
    case "enroll": {
      const automation = await Automation.findById(value);
      if (!automation) return next(new AppError("Automation not found", 404));
      const leads = await Lead.find(q).limit(2000);
      for (const l of leads) {
        const run = await automationEngine.enroll(automation, l, { manual: true });
        if (run) {
          affected++;
          automationEngine.processRun(run._id).catch(() => {});
        }
      }
      break;
    }
    default:
      return next(new AppError("Unknown bulk action", 400));
  }
  ok(res, { affected });
});

exports.enrollLead = catchAsync(async (req, res, next) => {
  const [lead, automation] = await Promise.all([Lead.findById(req.params.id), Automation.findById(req.body.automationId)]);
  if (!lead || !automation) return next(new AppError("Lead or automation not found", 404));
  const run = await automationEngine.enroll(automation, lead, { manual: true });
  if (!run) return next(new AppError("Lead is already (or was previously) enrolled in this automation", 409));
  automationEngine.processRun(run._id).catch(() => {});
  await leadService.logActivity(lead._id, { type: "automation", subject: `Enrolled in "${automation.name}"`, createdBy: req.user._id });
  ok(res, { run }, 201);
});

/* Backfill from registered users, bookings and website queries */
exports.syncCustomers = catchAsync(async (req, res) => {
  const out = { users: 0, queries: 0, customers: 0 };
  const users = await User.find({ role: "user" }).select("name email phone createdAt").lean();
  for (const u of users) {
    const r = await leadService.captureLeadSafe(
      { name: u.name, email: u.email, phone: u.phone, user: u._id, source: "user_signup", tags: ["registered-user"] },
      { silent: true, activitySubject: "Synced from registered users" }
    );
    if (r?.created) out.users++;
  }
  const queries = await Query.find().lean();
  for (const q of queries) {
    const r = await leadService.captureLeadSafe(
      { name: q.fullName, email: q.email, phone: q.phoneNumber, destinationInterest: q.preferredDestination, travelDates: q.travelDates, travelers: parseInt(q.numberOfTravelers, 10) || undefined, notes: q.dreamTripDetails, source: "query", tags: ["trip-enquiry"] },
      { silent: true, activitySubject: "Synced from trip enquiries" }
    );
    if (r?.created) out.queries++;
  }
  const bookings = await Booking.aggregate([
    { $match: { status: { $in: ["confirmed", "completed"] } } },
    { $group: { _id: "$user", count: { $sum: 1 }, total: { $sum: "$price.totalPrice" } } },
  ]);
  for (const b of bookings) {
    const u = await User.findById(b._id).select("name email phone");
    if (!u) continue;
    const r = await leadService.captureLeadSafe({ name: u.name, email: u.email, phone: u.phone, user: u._id, source: "booking", tags: ["customer"] }, { silent: true });
    if (!r) continue;
    const lead = r.lead;
    lead.bookingsCount = b.count;
    lead.lifetimeValue = b.total;
    lead.dealValue = b.total;
    lead.stage = "won";
    await lead.save();
    out.customers++;
  }
  ok(res, out);
});

/* ───────────────────────────── TASKS ───────────────────────────── */
exports.getTasks = catchAsync(async (req, res) => {
  const { page, limit, skip } = pageParams(req.query, 50);
  const q = {};
  if (req.query.status && req.query.status !== "all") q.status = req.query.status;
  if (req.query.assignedTo === "me") q.assignedTo = req.user._id;
  else if (req.query.assignedTo && req.query.assignedTo !== "all") q.assignedTo = req.query.assignedTo;
  if (req.query.lead) q.lead = req.query.lead;
  if (req.query.type) q.type = req.query.type;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start.getTime() + 86400000);
  if (req.query.due === "overdue") Object.assign(q, { dueAt: { $lt: start }, status: "open" });
  if (req.query.due === "today") q.dueAt = { $gte: start, $lt: end };
  if (req.query.due === "week") q.dueAt = { $gte: start, $lt: new Date(start.getTime() + 7 * 86400000) };
  const [tasks, total] = await Promise.all([
    CrmTask.find(q).sort({ status: -1, dueAt: 1 }).skip(skip).limit(limit).populate("lead", "name email phone stage").populate("assignedTo", "name"),
    CrmTask.countDocuments(q),
  ]);
  const [overdue, today, open] = await Promise.all([
    CrmTask.countDocuments({ status: "open", dueAt: { $lt: start } }),
    CrmTask.countDocuments({ status: "open", dueAt: { $gte: start, $lt: end } }),
    CrmTask.countDocuments({ status: "open" }),
  ]);
  ok(res, { tasks, counts: { overdue, today, open } }, 200, { total, page, pages: Math.ceil(total / limit) });
});

exports.createTask = catchAsync(async (req, res, next) => {
  const { title, dueAt } = req.body;
  if (!title || !dueAt) return next(new AppError("Title and due date are required", 400));
  const task = await CrmTask.create({
    ...pick(req.body, ["lead", "title", "description", "type", "priority", "dueAt", "assignedTo"]),
    assignedTo: req.body.assignedTo || req.user._id,
    createdBy: req.user._id,
  });
  if (task.lead) {
    await leadService.logActivity(task.lead, { type: "task", subject: `Task created: ${task.title}`, createdBy: req.user._id });
    await Lead.updateOne({ _id: task.lead, $or: [{ nextFollowUpAt: { $exists: false } }, { nextFollowUpAt: { $gt: task.dueAt } }] }, { $set: { nextFollowUpAt: task.dueAt } });
  }
  ok(res, { task: await task.populate("lead", "name email phone stage") }, 201);
});

exports.updateTask = catchAsync(async (req, res, next) => {
  const task = await CrmTask.findById(req.params.id);
  if (!task) return next(new AppError("Task not found", 404));
  Object.assign(task, pick(req.body, ["title", "description", "type", "priority", "dueAt", "assignedTo", "lead"]));
  if (req.body.status && req.body.status !== task.status) {
    task.status = req.body.status;
    task.completedAt = req.body.status === "done" ? new Date() : undefined;
    if (task.lead && task.status === "done") {
      await leadService.logActivity(task.lead, { type: "task", subject: `Task completed: ${task.title}`, createdBy: req.user._id });
      const nextOpen = await CrmTask.findOne({ lead: task.lead, status: "open", _id: { $ne: task._id } }).sort("dueAt");
      await Lead.updateOne({ _id: task.lead }, nextOpen ? { $set: { nextFollowUpAt: nextOpen.dueAt } } : { $unset: { nextFollowUpAt: 1 } });
    }
  }
  await task.save();
  ok(res, { task: await task.populate("lead", "name email phone stage") });
});

exports.deleteTask = catchAsync(async (req, res, next) => {
  const task = await CrmTask.findByIdAndDelete(req.params.id);
  if (!task) return next(new AppError("Task not found", 404));
  res.status(204).json({ status: "success", data: null });
});

/* ─────────────────────────── SEGMENTS ─────────────────────────── */
exports.getSegments = catchAsync(async (req, res) => {
  const segments = await Segment.find().sort("name");
  const counts = await Promise.all(segments.map((s) => Lead.countDocuments(leadService.buildLeadQuery(s.filters))));
  ok(res, { segments: segments.map((s, i) => ({ ...s.toObject(), count: counts[i] })) });
});

exports.createSegment = catchAsync(async (req, res, next) => {
  if (!req.body.name) return next(new AppError("Segment name is required", 400));
  const segment = await Segment.create({ ...pick(req.body, ["name", "description", "filters"]), createdBy: req.user._id });
  ok(res, { segment }, 201);
});

exports.updateSegment = catchAsync(async (req, res, next) => {
  const segment = await Segment.findByIdAndUpdate(req.params.id, pick(req.body, ["name", "description", "filters"]), { new: true, runValidators: true });
  if (!segment) return next(new AppError("Segment not found", 404));
  ok(res, { segment });
});

exports.deleteSegment = catchAsync(async (req, res, next) => {
  const segment = await Segment.findByIdAndDelete(req.params.id);
  if (!segment) return next(new AppError("Segment not found", 404));
  res.status(204).json({ status: "success", data: null });
});

exports.previewSegment = catchAsync(async (req, res) => {
  const q = leadService.buildLeadQuery(req.body.filters || {});
  const [count, sample] = await Promise.all([Lead.countDocuments(q), Lead.find(q).limit(5).select("name email stage score")]);
  ok(res, { count, sample });
});

/* ─────────────────────────── TEMPLATES ─────────────────────────── */
exports.getTemplates = catchAsync(async (req, res) => {
  if ((await EmailTemplate.countDocuments()) === 0) await EmailTemplate.insertMany(TEMPLATES);
  ok(res, { templates: await EmailTemplate.find().sort("category name") });
});

exports.createTemplate = catchAsync(async (req, res) => {
  const template = await EmailTemplate.create({ ...pick(req.body, ["name", "category", "subject", "html"]), createdBy: req.user._id });
  ok(res, { template }, 201);
});

exports.updateTemplate = catchAsync(async (req, res, next) => {
  const template = await EmailTemplate.findByIdAndUpdate(req.params.id, pick(req.body, ["name", "category", "subject", "html"]), { new: true, runValidators: true });
  if (!template) return next(new AppError("Template not found", 404));
  ok(res, { template });
});

exports.deleteTemplate = catchAsync(async (req, res, next) => {
  const template = await EmailTemplate.findByIdAndDelete(req.params.id);
  if (!template) return next(new AppError("Template not found", 404));
  res.status(204).json({ status: "success", data: null });
});

/* ─────────────────────────── CAMPAIGNS ─────────────────────────── */
const CAMPAIGN_FIELDS = ["name", "subject", "preheader", "fromName", "html", "audience"];
const withRates = (c) => {
  const o = c.toObject ? c.toObject() : c;
  const sent = o.stats?.sent || 0;
  return {
    ...o,
    rates: {
      open: sent ? Math.round((o.stats.opened / sent) * 1000) / 10 : 0,
      click: sent ? Math.round((o.stats.clicked / sent) * 1000) / 10 : 0,
      unsubscribe: sent ? Math.round((o.stats.unsubscribed / sent) * 1000) / 10 : 0,
    },
  };
};

exports.getCampaigns = catchAsync(async (req, res) => {
  const q = req.query.status ? { status: req.query.status } : {};
  const campaigns = await Campaign.find(q).sort("-createdAt").limit(200).select("-html");
  const totals = await Campaign.aggregate([
    { $group: { _id: null, sent: { $sum: "$stats.sent" }, opened: { $sum: "$stats.opened" }, clicked: { $sum: "$stats.clicked" }, campaigns: { $sum: 1 } } },
  ]);
  ok(res, { campaigns: campaigns.map(withRates), totals: totals[0] || { sent: 0, opened: 0, clicked: 0, campaigns: 0 } });
});

exports.createCampaign = catchAsync(async (req, res) => {
  const campaign = await Campaign.create({ ...pick(req.body, CAMPAIGN_FIELDS), createdBy: req.user._id });
  ok(res, { campaign }, 201);
});

exports.getCampaign = catchAsync(async (req, res, next) => {
  const campaign = await Campaign.findById(req.params.id).populate("audience.segment", "name");
  if (!campaign) return next(new AppError("Campaign not found", 404));
  const audienceCount = campaign.status === "draft" || campaign.status === "scheduled" ? await campaignService.countAudience(campaign.audience) : campaign.stats.recipients;
  const clicks = await CampaignRecipient.aggregate([
    { $match: { campaign: campaign._id } },
    { $group: { _id: null, openedRecipients: { $sum: { $cond: [{ $gt: ["$openCount", 0] }, 1, 0] } }, clickedRecipients: { $sum: { $cond: [{ $gt: ["$clickCount", 0] }, 1, 0] } }, opens: { $sum: "$openCount" }, clicks: { $sum: "$clickCount" } } },
  ]);
  ok(res, { campaign: withRates(campaign), audienceCount, engagement: clicks[0] || {} });
});

exports.updateCampaign = catchAsync(async (req, res, next) => {
  const campaign = await Campaign.findById(req.params.id);
  if (!campaign) return next(new AppError("Campaign not found", 404));
  if (!["draft", "scheduled"].includes(campaign.status)) return next(new AppError("Only draft or scheduled campaigns can be edited", 400));
  Object.assign(campaign, pick(req.body, CAMPAIGN_FIELDS));
  campaign.markModified("audience");
  await campaign.save();
  ok(res, { campaign });
});

exports.deleteCampaign = catchAsync(async (req, res, next) => {
  const campaign = await Campaign.findById(req.params.id);
  if (!campaign) return next(new AppError("Campaign not found", 404));
  if (campaign.status === "sending") return next(new AppError("Campaign is sending right now", 400));
  await Promise.all([campaign.deleteOne(), CampaignRecipient.deleteMany({ campaign: campaign._id })]);
  res.status(204).json({ status: "success", data: null });
});

exports.duplicateCampaign = catchAsync(async (req, res, next) => {
  const c = await Campaign.findById(req.params.id);
  if (!c) return next(new AppError("Campaign not found", 404));
  const copy = await Campaign.create({ name: `${c.name} (copy)`, subject: c.subject, preheader: c.preheader, fromName: c.fromName, html: c.html, audience: c.audience, createdBy: req.user._id });
  ok(res, { campaign: copy }, 201);
});

exports.audienceCount = catchAsync(async (req, res) => {
  ok(res, { count: await campaignService.countAudience(req.body.audience || { type: "all" }) });
});

exports.sendCampaignNow = catchAsync(async (req, res, next) => {
  const campaign = await Campaign.findById(req.params.id);
  if (!campaign) return next(new AppError("Campaign not found", 404));
  if (!["draft", "scheduled"].includes(campaign.status)) return next(new AppError(`Campaign is already ${campaign.status}`, 400));
  if (!process.env.GMAIL_EMAIL || !process.env.GMAIL_APP_PASSWORD) return next(new AppError("Email sending is not configured on the server", 500));
  const count = await campaignService.countAudience(campaign.audience);
  if (!count) return next(new AppError("This audience has no subscribed leads with an email address", 400));
  campaignService.sendCampaign(campaign._id).catch((e) => console.error("[CRM] send failed:", e.message));
  ok(res, { queued: count }, 202);
});

exports.scheduleCampaign = catchAsync(async (req, res, next) => {
  const campaign = await Campaign.findById(req.params.id);
  if (!campaign) return next(new AppError("Campaign not found", 404));
  if (!["draft", "scheduled"].includes(campaign.status)) return next(new AppError(`Campaign is already ${campaign.status}`, 400));
  const when = new Date(req.body.scheduledAt);
  if (!req.body.scheduledAt || isNaN(when) || when.getTime() < Date.now() + 60000) return next(new AppError("Pick a time in the future", 400));
  campaign.status = "scheduled";
  campaign.scheduledAt = when;
  await campaign.save();
  ok(res, { campaign });
});

exports.unscheduleCampaign = catchAsync(async (req, res, next) => {
  const campaign = await Campaign.findOneAndUpdate({ _id: req.params.id, status: "scheduled" }, { status: "draft", scheduledAt: undefined }, { new: true });
  if (!campaign) return next(new AppError("Campaign is not scheduled", 400));
  ok(res, { campaign });
});

exports.testCampaign = catchAsync(async (req, res, next) => {
  const campaign = await Campaign.findById(req.params.id);
  if (!campaign) return next(new AppError("Campaign not found", 404));
  const to = req.body.to || req.user.email;
  const sample = { _id: "000000000000000000000000", name: req.user.name, email: to, destinationInterest: "Patagonia" };
  const html = mailer.wrap(mailer.render(campaign.html, sample), { preheader: campaign.preheader, footer: "This is a test send — links are not tracked." });
  const result = await mailer.sendEmail({ to, subject: `[TEST] ${mailer.render(campaign.subject, sample)}`, html, fromName: campaign.fromName });
  if (!result.ok) return next(new AppError(`Test email failed: ${result.error}`, 502));
  ok(res, { sentTo: to });
});

exports.getCampaignRecipients = catchAsync(async (req, res) => {
  const { page, limit, skip } = pageParams(req.query, 50);
  const q = { campaign: req.params.id };
  if (req.query.filter === "opened") q.openCount = { $gt: 0 };
  if (req.query.filter === "clicked") q.clickCount = { $gt: 0 };
  if (req.query.filter === "failed") q.status = "failed";
  const [recipients, total] = await Promise.all([
    CampaignRecipient.find(q).sort("-openedAt -createdAt").skip(skip).limit(limit).populate("lead", "name"),
    CampaignRecipient.countDocuments(q),
  ]);
  ok(res, { recipients }, 200, { total, page, pages: Math.ceil(total / limit) });
});

/* ────────────────────────── WORKFLOWS (AUTOMATIONS) ────────────────────────── */
const AUTOMATION_FIELDS = ["name", "description", "filters", "graph", "allowReEntry"];

/** Normalise graph + denormalise trigger + make sure webhook triggers own a secret token */
const prepareAutomation = (doc, incoming) => {
  if (incoming.graph) {
    doc.graph = {
      nodes: (incoming.graph.nodes || []).map((n) => ({ id: String(n.id), type: n.type, position: { x: Number(n.position?.x) || 0, y: Number(n.position?.y) || 0 }, data: { ...(n.data?.label ? { label: String(n.data.label).slice(0, 60) } : {}), config: n.data?.config || {} } })),
      edges: (incoming.graph.edges || []).map((e) => ({ id: String(e.id || `${e.source}-${e.sourceHandle || "out"}-${e.target}`), source: String(e.source), target: String(e.target), ...(e.sourceHandle && e.sourceHandle !== "out" ? { sourceHandle: String(e.sourceHandle) } : {}) })),
    };
  }
  const t = automationEngine.triggerNode(doc.graph);
  if (t) {
    const cfg = t.data.config || (t.data.config = {});
    if (cfg.triggerType === "webhook" && !cfg.token) cfg.token = crypto.randomBytes(14).toString("hex");
    doc.trigger = { type: cfg.triggerType, config: cfg };
  }
  doc.markModified("graph");
  doc.markModified("trigger");
  doc.markModified("filters");
};

const withMeta = async (a) => {
  const o = a.toObject ? a.toObject() : a;
  const t = automationEngine.triggerNode(o.graph);
  return { ...o, nodeCount: o.graph?.nodes?.length || 0, ...(t?.data?.config?.token ? { webhookUrl: `${mailer.apiPublicUrl()}/crm/public/hooks/${t.data.config.token}` } : {}) };
};

exports.getAutomations = catchAsync(async (req, res) => {
  const automations = await Automation.find().sort("-createdAt").lean();
  const active = await AutomationRun.aggregate([{ $match: { status: "active", parent: null } }, { $group: { _id: "$automation", count: { $sum: 1 } } }]);
  const map = Object.fromEntries(active.map((a) => [String(a._id), a.count]));
  ok(res, {
    automations: await Promise.all(automations.map(async (a) => ({ ...(await withMeta(a)), activeRuns: map[String(a._id)] || 0 }))),
    recipes: RECIPES.map(({ key, name, description, trigger, graph }) => ({ key, name, description, trigger, stepCount: graph.nodes.length - 1 })),
  });
});

exports.createAutomation = catchAsync(async (req, res, next) => {
  if (!req.body.name) return next(new AppError("Name your workflow", 400));
  const automation = new Automation({ name: req.body.name, description: req.body.description, filters: req.body.filters, allowReEntry: req.body.allowReEntry, isActive: false, createdBy: req.user._id });
  prepareAutomation(automation, { graph: req.body.graph || { nodes: [{ id: "trigger", type: "trigger", position: { x: 300, y: 0 }, data: { config: { triggerType: "lead_created" } } }], edges: [] } });
  await automation.save();
  automationEngine.invalidateCache();
  ok(res, { automation: await withMeta(automation), validation: automationEngine.validateGraph(automation.graph) }, 201);
});

exports.createFromRecipe = catchAsync(async (req, res, next) => {
  const recipe = RECIPES.find((r) => r.key === req.body.key);
  if (!recipe) return next(new AppError("Recipe not found", 404));
  const automation = new Automation({ name: recipe.name, description: recipe.description, isActive: false, createdBy: req.user._id });
  prepareAutomation(automation, { graph: JSON.parse(JSON.stringify(recipe.graph)) });
  await automation.save();
  automationEngine.invalidateCache();
  ok(res, { automation: await withMeta(automation) }, 201);
});

exports.getAutomation = catchAsync(async (req, res, next) => {
  const automation = await Automation.findById(req.params.id);
  if (!automation) return next(new AppError("Workflow not found", 404));
  const [active, total] = await Promise.all([AutomationRun.countDocuments({ automation: automation._id, status: "active", parent: null }), AutomationRun.countDocuments({ automation: automation._id, parent: null })]);
  ok(res, { automation: await withMeta(automation), activeRuns: active, totalRuns: total, validation: automationEngine.validateGraph(automation.graph) });
});

exports.updateAutomation = catchAsync(async (req, res, next) => {
  const automation = await Automation.findById(req.params.id);
  if (!automation) return next(new AppError("Workflow not found", 404));
  const data = pick(req.body, AUTOMATION_FIELDS);
  Object.assign(automation, { name: data.name ?? automation.name, description: data.description ?? automation.description, filters: data.filters ?? automation.filters, allowReEntry: data.allowReEntry ?? automation.allowReEntry });
  prepareAutomation(automation, { graph: data.graph });
  const validation = automationEngine.validateGraph(automation.graph);
  if (automation.isActive && validation.errors.length) automation.isActive = false; // never leave a broken workflow running
  await automation.save();
  automationEngine.invalidateCache();
  ok(res, { automation: await withMeta(automation), validation, deactivated: !automation.isActive && req.body.isActive !== false && validation.errors.length > 0 });
});

exports.toggleAutomation = catchAsync(async (req, res, next) => {
  const automation = await Automation.findById(req.params.id);
  if (!automation) return next(new AppError("Workflow not found", 404));
  if (!automation.isActive) {
    const { errors } = automationEngine.validateGraph(automation.graph);
    if (errors.length) return next(new AppError(`Fix this before activating: ${errors[0]}`, 400));
  }
  automation.isActive = !automation.isActive;
  await automation.save();
  automationEngine.invalidateCache();
  ok(res, { automation: await withMeta(automation) });
});

exports.duplicateAutomation = catchAsync(async (req, res, next) => {
  const a = await Automation.findById(req.params.id);
  if (!a) return next(new AppError("Workflow not found", 404));
  const copy = new Automation({ name: `${a.name} (copy)`, description: a.description, filters: a.filters, allowReEntry: a.allowReEntry, isActive: false, createdBy: req.user._id });
  const g = JSON.parse(JSON.stringify(a.graph));
  g.nodes.forEach((n) => n.type === "trigger" && n.data?.config && delete n.data.config.token); // fresh webhook secret
  prepareAutomation(copy, { graph: g });
  await copy.save();
  ok(res, { automation: await withMeta(copy) }, 201);
});

exports.deleteAutomation = catchAsync(async (req, res, next) => {
  const automation = await Automation.findByIdAndDelete(req.params.id);
  if (!automation) return next(new AppError("Workflow not found", 404));
  await AutomationRun.updateMany({ automation: automation._id, status: "active" }, { status: "cancelled" });
  automationEngine.invalidateCache();
  res.status(204).json({ status: "success", data: null });
});

exports.getAutomationRuns = catchAsync(async (req, res) => {
  const { page, limit, skip } = pageParams(req.query, 30);
  const q = { automation: req.params.id, parent: null };
  if (req.query.status) q.status = req.query.status;
  const [runs, total] = await Promise.all([
    AutomationRun.find(q).sort("-createdAt").skip(skip).limit(limit).populate("lead", "name email").lean(),
    AutomationRun.countDocuments(q),
  ]);
  // attach child-branch logs so the UI can show the whole execution
  const children = await AutomationRun.find({ parent: { $in: runs.map((r) => r._id) } }).select("parent log status nodeId").lean();
  const byParent = {};
  children.forEach((c) => (byParent[String(c.parent)] = [...(byParent[String(c.parent)] || []), c]));
  ok(res, { runs: runs.map((r) => ({ ...r, branches: byParent[String(r._id)] || [] })) }, 200, { total, page, pages: Math.ceil(total / limit) });
});

/** Dry-run the workflow against a real lead (or a sample) — no emails, no writes */
exports.testAutomation = catchAsync(async (req, res, next) => {
  const automation = await Automation.findById(req.params.id);
  if (!automation) return next(new AppError("Workflow not found", 404));
  const graph = req.body.graph || automation.graph;
  const { errors } = automationEngine.validateGraph(graph);
  if (errors.length) return next(new AppError(errors[0], 400));
  let lead = req.body.leadId ? await Lead.findById(req.body.leadId) : null;
  if (!lead) lead = new Lead({ name: "Sample Traveller", email: "sample@example.com", phone: "+10000000000", source: "website", destinationInterest: "Patagonia", budget: 4000, travelers: 2 });
  const result = await automationEngine.simulate({ graph }, lead, req.body.trigger || {});
  ok(res, { ...result, lead: { _id: lead._id, name: lead.name } });
});

/* ───────────────────────── PUBLIC ENDPOINTS ───────────────────────── */
const GIF = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
const strip = (v, max = 500) => (v === undefined || v === null ? undefined : String(v).replace(/[<>]/g, "").trim().slice(0, max) || undefined);

exports.publicCapture = catchAsync(async (req, res, next) => {
  const email = strip(req.body.email, 200);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return next(new AppError("Please provide a valid email address", 400));
  if (req.body.website) return ok(res, { captured: true }); // honeypot
  const source = ["newsletter", "website", "query", "social", "ads"].includes(req.body.source) ? req.body.source : "website";
  const result = await leadService.captureLeadSafe(
    {
      name: strip(req.body.name, 120) || email.split("@")[0],
      email,
      phone: strip(req.body.phone, 40),
      destinationInterest: strip(req.body.destination, 120),
      notes: strip(req.body.message, 2000),
      source,
      sourceDetail: strip(req.body.sourceDetail, 120),
      tags: source === "newsletter" ? ["newsletter"] : [],
      utm: req.body.utm && typeof req.body.utm === "object" ? Object.fromEntries(["source", "medium", "campaign", "content", "term"].map((k) => [k, strip(req.body.utm[k], 120)])) : undefined,
      referrer: strip(req.body.referrer, 300),
      landingPage: strip(req.body.landingPage, 300),
    },
    {}
  );
  if (!result) return next(new AppError("Could not save your details", 500));
  ok(res, { captured: true });
});

exports.trackOpen = catchAsync(async (req, res) => {
  const id = req.params.id.replace(/\.gif$/, "");
  res.set({ "Content-Type": "image/gif", "Cache-Control": "no-store, no-cache, must-revalidate, private" });
  try {
    const r = await CampaignRecipient.findById(id);
    if (r) {
      const first = !r.openedAt;
      r.openCount += 1;
      r.openedAt = r.openedAt || new Date();
      await r.save();
      if (first) {
        await Campaign.updateOne({ _id: r.campaign }, { $inc: { "stats.opened": 1 } });
        const lead = await Lead.findById(r.lead);
        if (lead) {
          lead.engagement.emailsOpened += 1;
          lead.engagement.lastOpenedAt = new Date();
          lead.lastActivityAt = new Date();
          await lead.save();
          automationEngine.fireTrigger("email_opened", lead, { campaignId: String(r.campaign) });
        }
      }
    }
  } catch (_) {}
  res.send(GIF);
});

exports.trackClick = catchAsync(async (req, res) => {
  const { id } = req.params;
  const { u, sig } = req.query;
  if (!u || !mailer.verifySig(id + ":" + u, sig)) return res.status(400).send("Invalid link");
  let url;
  try {
    url = Buffer.from(String(u), "base64url").toString();
    if (!/^https?:\/\//i.test(url)) throw new Error("bad");
  } catch {
    return res.status(400).send("Invalid link");
  }
  try {
    const r = await CampaignRecipient.findById(id);
    if (r) {
      const first = !r.clickedAt;
      r.clickCount += 1;
      r.clickedAt = r.clickedAt || new Date();
      if (!r.openedAt) {
        r.openedAt = new Date();
        r.openCount = 1;
        await Campaign.updateOne({ _id: r.campaign }, { $inc: { "stats.opened": 1 } });
      }
      await r.save();
      if (first) {
        await Campaign.updateOne({ _id: r.campaign }, { $inc: { "stats.clicked": 1 } });
        const lead = await Lead.findById(r.lead);
        if (lead) {
          lead.engagement.emailsClicked += 1;
          lead.engagement.lastClickedAt = new Date();
          lead.lastActivityAt = new Date();
          await lead.save();
          await leadService.logActivity(lead._id, { type: "system", subject: "Clicked a link in an email", body: url, direction: "inbound" });
          automationEngine.fireTrigger("email_clicked", lead, { campaignId: String(r.campaign), url });
        }
      }
    }
  } catch (_) {}
  res.redirect(302, url);
});

exports.unsubscribe = catchAsync(async (req, res) => {
  const { id } = req.params;
  const page = (title, msg) =>
    `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>
<body style="margin:0;font-family:'Segoe UI',Arial,sans-serif;background:#f4f4f4;display:flex;min-height:100vh;align-items:center;justify-content:center">
<div style="background:#fff;padding:40px;border-radius:16px;max-width:420px;text-align:center;border:1px solid #e5e7eb">
<h2 style="margin:0 0 8px;color:#1A1A1A">${title}</h2><p style="color:#3F3F42;line-height:1.6">${msg}</p>
<a href="${mailer.clientUrl()}" style="display:inline-block;margin-top:12px;background:#1A1A1A;color:#fff;padding:10px 22px;border-radius:999px;text-decoration:none">Back to site</a></div></body></html>`;
  if (!mailer.verifySig("unsub:" + id, req.query.sig)) return res.status(400).send(page("Invalid link", "This unsubscribe link is invalid or has expired."));
  const lead = await leadService.unsubscribeLead(id);
  if (lead) {
    const r = await CampaignRecipient.findOneAndUpdate({ lead: id, status: "sent", unsubscribedAt: { $exists: false } }, { unsubscribedAt: new Date() }, { sort: { sentAt: -1 } });
    if (r) await Campaign.updateOne({ _id: r.campaign }, { $inc: { "stats.unsubscribed": 1 } });
  }
  res.send(page("You're unsubscribed", "You won't receive marketing emails from us any more. You'll still get important emails about your bookings."));
});
