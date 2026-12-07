const crypto = require("crypto");
const Lead = require("../models/Lead");
const LeadActivity = require("../models/LeadActivity");
const CrmTask = require("../models/CrmTask");
const CampaignRecipient = require("../models/CampaignRecipient");
const Campaign = require("../models/Campaign");
const Automation = require("../models/Automation");
const AutomationRun = require("../models/AutomationRun");
const Form = require("../models/Form");
const User = require("../models/User");
const catchAsync = require("../utils/catchAsync");
const AppError = require("../utils/AppError");
const settingsService = require("../services/crm/settingsService");
const leadService = require("../services/crm/leadService");
const engine = require("../services/crm/automationEngine");
const mailer = require("../services/crm/mailer");
const { FIELD_TYPES } = require("../models/CrmSettings");
const { OPERATORS } = require("../services/crm/expr");

const ok = (res, data, status = 200, extra = {}) => res.status(status).json({ status: "success", ...extra, data });
const strip = (v, max = 500) => (v === undefined || v === null ? undefined : String(v).replace(/[<>]/g, "").trim().slice(0, max) || undefined);
const uid = () => crypto.randomBytes(5).toString("hex");

/* ═══════════════════════════ SETTINGS ═══════════════════════════ */
exports.getSettings = catchAsync(async (req, res) => {
  const [settings, team] = await Promise.all([settingsService.get(true), User.find({ role: "admin" }).select("name email").lean()]);
  ok(res, { settings, team, fieldTypes: FIELD_TYPES, operators: OPERATORS });
});

exports.updateSettings = catchAsync(async (req, res, next) => {
  const body = req.body || {};
  const update = {};

  if (body.customFields) {
    const seen = new Set();
    const defs = [];
    for (const f of body.customFields) {
      const key = String(f.key || "").trim();
      if (!/^[a-z][a-z0-9_]{0,29}$/.test(key)) return next(new AppError(`"${f.key}" isn't a valid field key — use lowercase letters, numbers and underscores (max 30)`, 400));
      if (seen.has(key)) return next(new AppError(`Duplicate field key "${key}"`, 400));
      if (!f.label?.trim()) return next(new AppError(`Field "${key}" needs a label`, 400));
      if (!FIELD_TYPES.includes(f.type)) return next(new AppError(`Invalid type for "${key}"`, 400));
      if (["select", "multiselect"].includes(f.type) && !(f.options || []).filter(Boolean).length) return next(new AppError(`"${f.label}" needs at least one option`, 400));
      seen.add(key);
      defs.push({ key, label: f.label.trim().slice(0, 60), type: f.type, options: (f.options || []).map((o) => String(o).trim()).filter(Boolean).slice(0, 50), required: !!f.required, showInList: !!f.showInList, helpText: strip(f.helpText, 160) });
    }
    if (defs.length > 40) return next(new AppError("You can define up to 40 custom fields", 400));
    update.customFields = defs;
  }

  if (body.scoring) {
    const rules = [];
    for (const r of body.scoring.rules || []) {
      if (!r.field || !OPERATORS.includes(r.operator)) return next(new AppError("Every scoring rule needs a field and a valid condition", 400));
      const pts = Number(r.points);
      if (!Number.isFinite(pts) || pts < -100 || pts > 100) return next(new AppError("Scoring points must be between -100 and 100", 400));
      rules.push({ id: r.id || uid(), name: strip(r.name, 80), active: r.active !== false, field: String(r.field).slice(0, 80), operator: r.operator, value: r.value, points: pts });
    }
    if (rules.length > 50) return next(new AppError("Up to 50 scoring rules are supported", 400));
    update.scoring = { useDefaultModel: body.scoring.useDefaultModel !== false, rules };
  }

  if (body.assignment) {
    const a = body.assignment;
    const rules = (a.rules || []).map((r) => ({
      id: r.id || uid(), name: strip(r.name, 80), active: r.active !== false,
      match: { sources: r.match?.sources || [], tags: (r.match?.tags || []).map((t) => String(t).toLowerCase()), destination: strip(r.match?.destination, 80), country: strip(r.match?.country, 80), minScore: Number(r.match?.minScore) || undefined },
      assignTo: r.assignTo || "round_robin",
    }));
    update["assignment.enabled"] = !!a.enabled;
    update["assignment.pool"] = a.pool || [];
    update["assignment.rules"] = rules;
  }

  if (body.stageRules) {
    const out = {};
    for (const [stage, rule] of Object.entries(body.stageRules)) {
      if (!Lead.STAGES.includes(stage)) continue;
      const fields = (rule.requiredFields || []).map(String).filter((f) => /^(custom\.[a-z][a-z0-9_]*|[a-zA-Z]+)$/.test(f));
      if (fields.length) out[stage] = { requiredFields: fields };
    }
    update.stageRules = out;
  }

  const CrmSettings = require("../models/CrmSettings");
  await CrmSettings.findOneAndUpdate({ key: "default" }, { $set: update }, { upsert: true, new: true, setDefaultsOnInsert: true });
  settingsService.invalidate();
  require("./crmController").invalidateMeta();
  const fresh = await settingsService.get(true);
  ok(res, { settings: fresh });
});

/* ═══════════════════════════ FORMS ═══════════════════════════ */
const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "form";
const FORM_FIELDS = ["name", "description", "status", "fields", "settings"];

const cleanFormBody = (b) => {
  const out = {};
  if (b.name !== undefined) out.name = b.name;
  if (b.description !== undefined) out.description = b.description;
  if (b.status) out.status = b.status;
  if (b.fields) {
    const seen = new Set();
    out.fields = b.fields.map((f) => {
      const key = String(f.key || slugify(f.label)).replace(/-/g, "_").replace(/^[^a-z]/, "f_$&").slice(0, 30);
      let k = key;
      let i = 2;
      while (seen.has(k)) k = `${key.slice(0, 27)}_${i++}`;
      seen.add(k);
      return { key: k, label: f.label, type: f.type || "text", required: !!f.required, placeholder: f.placeholder, options: f.options || [], mapTo: f.mapTo || "notes" };
    });
  }
  if (b.settings) {
    const s = b.settings;
    out.settings = { ...s, tags: (s.tags || []).map((t) => String(t).toLowerCase()), notifyEmails: (s.notifyEmails || []).filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)), owner: s.owner || undefined };
  }
  return out;
};

exports.getForms = catchAsync(async (req, res) => {
  const forms = await Form.find().sort("-createdAt").lean();
  const counts = await Lead.aggregate([{ $match: { "utm.source": "form" } }, { $group: { _id: "$sourceDetail", leads: { $sum: 1 }, won: { $sum: { $cond: [{ $eq: ["$stage", "won"] }, 1, 0] } } } }]);
  const map = Object.fromEntries(counts.map((c) => [c._id, c]));
  ok(res, { forms: forms.map((f) => ({ ...f, url: `${mailer.clientUrl()}/f/${f.slug}`, leads: map[`form:${f.slug}`]?.leads || 0, won: map[`form:${f.slug}`]?.won || 0 })) });
});

exports.createForm = catchAsync(async (req, res, next) => {
  if (!req.body.name) return next(new AppError("Name your form", 400));
  let slug = slugify(req.body.slug || req.body.name);
  while (await Form.exists({ slug })) slug = `${slug.slice(0, 44)}-${uid().slice(0, 4)}`;
  const body = cleanFormBody(req.body);
  if (!body.fields?.length) body.fields = [{ key: "name", label: "Full name", type: "text", required: true, mapTo: "name" }, { key: "email", label: "Email", type: "email", required: true, mapTo: "email" }, { key: "phone", label: "Phone", type: "phone", required: false, mapTo: "phone" }, { key: "destination", label: "Where do you want to go?", type: "text", required: false, mapTo: "destinationInterest" }, { key: "message", label: "Tell us about your dream trip", type: "textarea", required: false, mapTo: "notes" }];
  const form = await Form.create({ ...body, slug, createdBy: req.user._id });
  ok(res, { form: { ...form.toObject(), url: `${mailer.clientUrl()}/f/${slug}` } }, 201);
});

exports.getForm = catchAsync(async (req, res, next) => {
  const form = await Form.findById(req.params.id).lean();
  if (!form) return next(new AppError("Form not found", 404));
  const recent = await LeadActivity.find({ "meta.formId": String(form._id) }).sort("-createdAt").limit(15).populate("lead", "name email stage").lean();
  ok(res, { form: { ...form, url: `${mailer.clientUrl()}/f/${form.slug}` }, recent });
});

exports.updateForm = catchAsync(async (req, res, next) => {
  const form = await Form.findById(req.params.id);
  if (!form) return next(new AppError("Form not found", 404));
  const body = cleanFormBody(req.body);
  if (req.body.slug && req.body.slug !== form.slug) {
    const slug = slugify(req.body.slug);
    if (await Form.exists({ slug, _id: { $ne: form._id } })) return next(new AppError("That URL is already taken", 409));
    form.slug = slug;
  }
  Object.assign(form, body);
  if (body.settings) form.markModified("settings");
  await form.save();
  ok(res, { form: { ...form.toObject(), url: `${mailer.clientUrl()}/f/${form.slug}` } });
});

exports.deleteForm = catchAsync(async (req, res, next) => {
  const form = await Form.findByIdAndDelete(req.params.id);
  if (!form) return next(new AppError("Form not found", 404));
  res.status(204).json({ status: "success", data: null });
});

/* Public: render config */
exports.publicGetForm = catchAsync(async (req, res, next) => {
  const form = await Form.findOne({ slug: String(req.params.slug).toLowerCase(), status: "active" }).lean();
  if (!form) return next(new AppError("This form is not available", 404));
  Form.updateOne({ _id: form._id }, { $inc: { "stats.views": 1 } }).exec();
  const { settings: s } = form;
  ok(res, {
    form: {
      name: form.name, slug: form.slug, fields: form.fields,
      settings: { title: s.title || form.name, subtitle: s.subtitle, submitLabel: s.submitLabel, successMessage: s.successMessage, redirectUrl: s.redirectUrl, requireConsent: s.requireConsent, consentText: s.consentText, accent: s.accent },
    },
  });
});

/* Public: submission */
exports.publicSubmitForm = catchAsync(async (req, res, next) => {
  const form = await Form.findOne({ slug: String(req.params.slug).toLowerCase(), status: "active" });
  if (!form) return next(new AppError("This form is not available", 404));
  if (req.body.website) return ok(res, { submitted: true }); // honeypot
  const values = req.body.values || {};
  const defs = await settingsService.fieldDefs();

  const lead = { custom: {}, source: form.settings.source || "website", sourceDetail: `form:${form.slug}`, tags: [...(form.settings.tags || [])], owner: form.settings.owner };
  const notes = [];
  for (const f of form.fields) {
    let v = values[f.key];
    const empty = v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length);
    if (f.required && (empty || (f.type === "checkbox" && v !== true))) return next(new AppError(`${f.label} is required`, 400));
    if (empty) continue;
    if (f.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v))) return next(new AppError("Please enter a valid email address", 400));
    if (Array.isArray(v)) v = v.map((x) => strip(x, 100)).filter(Boolean);
    else if (typeof v === "boolean") v = v;
    else v = strip(v, f.type === "textarea" ? 2000 : 300);
    if (["select", "multiselect"].includes(f.type) && f.options?.length) {
      const list = Array.isArray(v) ? v : [v];
      if (list.some((x) => !f.options.includes(x))) return next(new AppError(`Invalid choice for ${f.label}`, 400));
    }
    if (f.mapTo?.startsWith("custom:")) lead.custom[f.mapTo.slice(7)] = v;
    else if (["travelers", "budget"].includes(f.mapTo)) lead[f.mapTo] = Number(v) || undefined;
    else if (f.mapTo === "notes") notes.push(`${f.label}: ${Array.isArray(v) ? v.join(", ") : v}`);
    else if (["name", "email", "phone", "destinationInterest", "travelDates", "country", "city"].includes(f.mapTo)) lead[f.mapTo] = String(v);
  }
  if (!lead.email && !lead.phone) return next(new AppError("Please provide an email or phone number", 400));
  if (form.settings.requireConsent && req.body.consent !== true) return next(new AppError("Please accept the consent checkbox to continue", 400));
  lead.notes = notes.join("\n") || undefined;
  lead.subscribed = form.settings.requireConsent ? req.body.consent === true : true;
  lead.utm = req.body.utm && typeof req.body.utm === "object" ? { ...Object.fromEntries(["source", "medium", "campaign", "content", "term"].map((k) => [k, strip(req.body.utm[k], 120)])), source: "form" } : { source: "form" };
  lead.referrer = strip(req.body.referrer, 300);
  lead.landingPage = strip(req.body.landingPage, 300);
  lead.name = lead.name || (lead.email ? lead.email.split("@")[0] : "Website visitor");
  void defs;

  const result = await leadService.captureLead(lead, { activitySubject: `Submitted form “${form.name}”` });
  await leadService.logActivity(result.lead._id, { type: "system", direction: "inbound", subject: `Form submission: ${form.name}`, body: notes.join("\n") || undefined, meta: { formId: String(form._id) } });
  await Form.updateOne({ _id: form._id }, { $inc: { "stats.submissions": 1 } });
  engine.fireTrigger("form_submitted", result.lead, { formId: String(form._id), formName: form.name, formSlug: form.slug });

  if (form.settings.notifyEmails?.length) {
    mailer
      .sendEmail({
        to: form.settings.notifyEmails.join(","),
        subject: `New lead from “${form.name}”: ${result.lead.name}`,
        html: mailer.wrap(`<p><strong>${mailer.escapeHtml(result.lead.name)}</strong><br/>${mailer.escapeHtml(result.lead.email || "")} ${mailer.escapeHtml(result.lead.phone || "")}</p><pre style="white-space:pre-wrap;font-family:inherit">${mailer.escapeHtml(notes.join("\n"))}</pre><p><a href="${mailer.clientUrl()}/admin/crm/leads/${result.lead._id}">Open in CRM</a></p>`),
      })
      .catch(() => {});
  }
  ok(res, { submitted: true, message: form.settings.successMessage, redirectUrl: form.settings.redirectUrl });
});

/* ═══════════════════════ INBOUND WEBHOOK TRIGGER ═══════════════════════ */
exports.inboundWebhook = catchAsync(async (req, res, next) => {
  const token = String(req.params.token || "");
  const automation = await Automation.findOne({ isActive: true, "trigger.type": "webhook", "trigger.config.token": token }).lean();
  if (!automation) return next(new AppError("Unknown or inactive webhook", 404));
  const b = req.body || {};
  const email = strip(b.email, 200);
  const phone = strip(b.phone, 40);
  if (!email && !phone) return next(new AppError("Send at least an email or phone", 400));
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return next(new AppError("Invalid email", 400));
  const cfg = automation.trigger.config || {};
  const name = strip(b.name || [b.firstName, b.lastName].filter(Boolean).join(" "), 120);
  const { lead } = await leadService.captureLead(
    {
      name: name || (email ? email.split("@")[0] : phone), email, phone,
      destinationInterest: strip(b.destination || b.destinationInterest, 120), country: strip(b.country, 80), city: strip(b.city, 80),
      budget: b.budget ? Number(b.budget) : undefined, travelers: b.travelers ? Number(b.travelers) : undefined, travelDates: strip(b.travelDates, 120),
      notes: strip(b.notes || b.message, 2000), custom: typeof b.custom === "object" ? b.custom : undefined,
      tags: [...(cfg.tags || []), ...(Array.isArray(b.tags) ? b.tags.map((t) => strip(t, 40)).filter(Boolean) : [])],
      source: ["social", "ads", "referral", "other", "website"].includes(b.source) ? b.source : cfg.source || "other",
      sourceDetail: `webhook:${automation.name}`.slice(0, 100),
    },
    { activitySubject: `Received via webhook “${automation.name}”` }
  );
  // fire only this workflow (not every webhook workflow)
  const payload = { token, body: b };
  const full = await Automation.findById(automation._id);
  const run = await engine.enroll(full, lead, payload);
  if (run) engine.processRun(run._id).catch(() => {});
  ok(res, { received: true, leadId: String(lead._id), enrolled: !!run });
});

/* ═══════════════════════════ REPORTS ═══════════════════════════ */
exports.getReports = catchAsync(async (req, res) => {
  const to = req.query.to ? new Date(req.query.to) : new Date();
  const from = req.query.from ? new Date(req.query.from) : new Date(to.getTime() - 30 * 86400000);
  to.setHours(23, 59, 59, 999);
  const range = { $gte: from, $lte: to };
  const live = { isArchived: { $ne: true } };
  const created = { ...live, createdAt: range };
  const days = Math.max(1, Math.round((to - from) / 86400000));

  const [sources, stageEntries, leadsInRange, owners, aging, scoreDist, lostReasons, firstContact, series, campaigns, automations, forms, calls, totals] = await Promise.all([
    Lead.aggregate([
      { $match: created },
      { $group: { _id: "$source", leads: { $sum: 1 }, qualified: { $sum: { $cond: [{ $in: ["$stage", ["qualified", "proposal", "negotiation", "won"]] }, 1, 0] } }, won: { $sum: { $cond: [{ $eq: ["$stage", "won"] }, 1, 0] } }, revenue: { $sum: { $cond: [{ $eq: ["$stage", "won"] }, "$dealValue", 0] } }, avgScore: { $avg: "$score" } } },
      { $sort: { leads: -1 } },
    ]),
    LeadActivity.aggregate([
      { $match: { type: "stage_change", createdAt: range } },
      { $group: { _id: { stage: "$meta.to", lead: "$lead" } } },
      { $group: { _id: "$_id.stage", leads: { $sum: 1 } } },
    ]),
    Lead.countDocuments(created),
    Lead.aggregate([
      { $match: { ...live, owner: { $exists: true }, createdAt: range } },
      { $group: { _id: "$owner", leads: { $sum: 1 }, contacted: { $sum: { $cond: [{ $ifNull: ["$lastContactedAt", false] }, 1, 0] } }, won: { $sum: { $cond: [{ $eq: ["$stage", "won"] }, 1, 0] } }, revenue: { $sum: { $cond: [{ $eq: ["$stage", "won"] }, "$dealValue", 0] } }, open: { $sum: { $cond: [{ $in: ["$stage", ["won", "lost"]] }, 0, 1] } } } },
      { $sort: { leads: -1 } },
    ]),
    Lead.aggregate([
      { $match: { ...live, stage: { $nin: ["won", "lost"] } } },
      { $project: { age: { $divide: [{ $subtract: [new Date(), "$createdAt"] }, 86400000] }, stage: 1 } },
      { $bucket: { groupBy: "$age", boundaries: [0, 2, 8, 31, 91, 100000], default: "other", output: { count: { $sum: 1 } } } },
    ]),
    Lead.aggregate([{ $match: live }, { $bucket: { groupBy: "$score", boundaries: [0, 20, 40, 60, 80, 101], default: "other", output: { count: { $sum: 1 } } } }]),
    Lead.aggregate([{ $match: { ...live, stage: "lost", lostAt: range } }, { $group: { _id: { $ifNull: ["$lostReason", "No reason given"] }, count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 8 }]),
    LeadActivity.aggregate([
      { $match: { type: { $in: ["call", "email", "whatsapp", "sms", "meeting"] }, direction: "outbound", createdBy: { $exists: true } } },
      { $group: { _id: "$lead", first: { $min: "$createdAt" } } },
      { $lookup: { from: "leads", localField: "_id", foreignField: "_id", as: "l" } },
      { $unwind: "$l" },
      { $match: { "l.createdAt": range } },
      { $project: { hours: { $divide: [{ $subtract: ["$first", "$l.createdAt"] }, 3600000] } } },
      { $group: { _id: null, avg: { $avg: "$hours" }, within1h: { $sum: { $cond: [{ $lte: ["$hours", 1] }, 1, 0] } }, within24h: { $sum: { $cond: [{ $lte: ["$hours", 24] }, 1, 0] } }, n: { $sum: 1 } } },
    ]),
    Lead.aggregate([
      { $match: created },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, leads: { $sum: 1 }, won: { $sum: { $cond: [{ $eq: ["$stage", "won"] }, 1, 0] } } } },
      { $sort: { _id: 1 } },
    ]),
    Campaign.find({ status: "sent", sentAt: range }).sort("-sentAt").limit(10).select("name stats sentAt").lean(),
    Automation.find().select("name isActive stats trigger").lean(),
    Form.find().select("name slug status stats").lean(),
    LeadActivity.aggregate([{ $match: { type: "call", createdAt: range } }, { $group: { _id: "$outcome", count: { $sum: 1 } } }]),
    Lead.aggregate([{ $match: created }, { $group: { _id: null, won: { $sum: { $cond: [{ $eq: ["$stage", "won"] }, 1, 0] } }, lost: { $sum: { $cond: [{ $eq: ["$stage", "lost"] }, 1, 0] } }, revenue: { $sum: { $cond: [{ $eq: ["$stage", "won"] }, "$dealValue", 0] } }, pipeline: { $sum: { $cond: [{ $in: ["$stage", ["won", "lost"]] }, 0, "$dealValue"] } } } }]),
  ]);

  const ownerUsers = await User.find({ _id: { $in: owners.map((o) => o._id) } }).select("name").lean();
  const nameOf = Object.fromEntries(ownerUsers.map((u) => [String(u._id), u.name]));
  const entered = Object.fromEntries(stageEntries.map((s) => [s._id, s.leads]));
  const funnel = [{ stage: "new", leads: leadsInRange }, ...["contacted", "qualified", "proposal", "negotiation", "won"].map((s) => ({ stage: s, leads: entered[s] || 0 }))];
  const labelAge = ["0–1 days", "2–7 days", "8–30 days", "31–90 days", "90+ days"];
  const labelScore = ["0–19", "20–39", "40–59", "60–79", "80–100"];
  const ageBuckets = [0, 2, 8, 31, 91];
  const scoreBuckets = [0, 20, 40, 60, 80];
  const t = totals[0] || { won: 0, lost: 0, revenue: 0, pipeline: 0 };

  ok(res, {
    range: { from, to, days },
    summary: { leads: leadsInRange, won: t.won, lost: t.lost, revenue: t.revenue, openPipeline: t.pipeline, winRate: t.won + t.lost ? Math.round((t.won / (t.won + t.lost)) * 100) : 0, conversion: leadsInRange ? Math.round((t.won / leadsInRange) * 1000) / 10 : 0, avgDealValue: t.won ? Math.round(t.revenue / t.won) : 0 },
    sources: sources.map((s) => ({ source: s._id, leads: s.leads, qualified: s.qualified, won: s.won, revenue: s.revenue, conversion: s.leads ? Math.round((s.won / s.leads) * 1000) / 10 : 0, avgScore: Math.round(s.avgScore || 0) })),
    funnel: funnel.map((f, i) => ({ ...f, fromTop: funnel[0].leads ? Math.round((f.leads / funnel[0].leads) * 100) : 0, fromPrev: i && funnel[i - 1].leads ? Math.round((f.leads / funnel[i - 1].leads) * 100) : 100 })),
    owners: owners.map((o) => ({ owner: nameOf[String(o._id)] || "Unknown", leads: o.leads, contacted: o.contacted, contactRate: o.leads ? Math.round((o.contacted / o.leads) * 100) : 0, won: o.won, revenue: o.revenue, open: o.open })),
    aging: ageBuckets.map((b, i) => ({ bucket: labelAge[i], count: aging.find((a) => a._id === b)?.count || 0 })),
    scoreDistribution: scoreBuckets.map((b, i) => ({ bucket: labelScore[i], count: scoreDist.find((a) => a._id === b)?.count || 0 })),
    lostReasons: lostReasons.map((l) => ({ reason: l._id, count: l.count })),
    responseTime: firstContact[0] ? { avgHours: Math.round(firstContact[0].avg * 10) / 10, within1h: firstContact[0].n ? Math.round((firstContact[0].within1h / firstContact[0].n) * 100) : 0, within24h: firstContact[0].n ? Math.round((firstContact[0].within24h / firstContact[0].n) * 100) : 0, contacted: firstContact[0].n } : { avgHours: null, within1h: 0, within24h: 0, contacted: 0 },
    series: (() => {
      const m = Object.fromEntries(series.map((x) => [x._id, x]));
      const out = [];
      const stepDays = Math.max(1, Math.ceil(days / 60));
      for (let i = 0; i <= days; i += 1) {
        const d = new Date(from.getTime() + i * 86400000).toISOString().slice(0, 10);
        out.push({ date: d, leads: m[d]?.leads || 0, won: m[d]?.won || 0 });
      }
      return stepDays > 1 ? out.filter((_, i) => i % stepDays === 0) : out;
    })(),
    campaigns: campaigns.map((c) => ({ name: c.name, sent: c.stats.sent, openRate: c.stats.sent ? Math.round((c.stats.opened / c.stats.sent) * 1000) / 10 : 0, clickRate: c.stats.sent ? Math.round((c.stats.clicked / c.stats.sent) * 1000) / 10 : 0, unsubscribes: c.stats.unsubscribed, sentAt: c.sentAt })),
    automations: automations.map((a) => ({ name: a.name, active: a.isActive, trigger: a.trigger?.type, enrolled: a.stats?.enrolled || 0, completed: a.stats?.completed || 0, failed: a.stats?.failed || 0 })),
    forms: forms.map((f) => ({ name: f.name, status: f.status, views: f.stats.views, submissions: f.stats.submissions, conversion: f.stats.views ? Math.round((f.stats.submissions / f.stats.views) * 1000) / 10 : 0 })),
    calls: calls.map((c) => ({ outcome: c._id || "unknown", count: c.count })),
  });
});

/* ═══════════════════════════ DUPLICATES ═══════════════════════════ */
exports.findDuplicates = catchAsync(async (req, res) => {
  const select = "name email phone stage score source createdAt lastActivityAt bookingsCount owner";
  const [byPhone, byName] = await Promise.all([
    Lead.aggregate([
      { $match: { isArchived: { $ne: true }, phone: { $exists: true, $ne: "" } } },
      { $project: { key: { $substrCP: [{ $reduce: { input: { $regexFindAll: { input: "$phone", regex: "[0-9]" } }, initialValue: "", in: { $concat: ["$$value", "$$this.match"] } } }, 0, 15] } } },
      { $addFields: { key: { $cond: [{ $gte: [{ $strLenCP: "$key" }, 7] }, { $substrCP: ["$key", { $max: [0, { $subtract: [{ $strLenCP: "$key" }, 9] }] }, 9] }, null] } } },
      { $match: { key: { $ne: null } } },
      { $group: { _id: "$key", ids: { $push: "$_id" }, n: { $sum: 1 } } },
      { $match: { n: { $gt: 1 } } },
      { $limit: 50 },
    ]),
    Lead.aggregate([
      { $match: { isArchived: { $ne: true }, name: { $exists: true, $ne: "" } } },
      { $group: { _id: { $toLower: { $trim: { input: "$name" } } }, ids: { $push: "$_id" }, n: { $sum: 1 } } },
      { $match: { n: { $gt: 1 } } },
      { $limit: 50 },
    ]),
  ]);
  const groups = [];
  const used = new Set();
  for (const g of [...byPhone.map((x) => ({ ...x, reason: "Same phone number" })), ...byName.map((x) => ({ ...x, reason: "Same name" }))]) {
    const ids = g.ids.map(String).filter((i) => !used.has(i));
    if (ids.length < 2) continue;
    ids.forEach((i) => used.add(i));
    groups.push({ reason: g.reason, ids });
  }
  const all = await Lead.find({ _id: { $in: [...used] } }).select(select).populate("owner", "name").lean();
  const byId = Object.fromEntries(all.map((l) => [String(l._id), l]));
  ok(res, { groups: groups.map((g) => ({ reason: g.reason, leads: g.ids.map((i) => byId[i]).filter(Boolean) })) });
});

exports.mergeLeads = catchAsync(async (req, res, next) => {
  const { primaryId, duplicateIds } = req.body;
  if (!primaryId || !Array.isArray(duplicateIds) || !duplicateIds.length) return next(new AppError("Choose a lead to keep and at least one duplicate", 400));
  if (duplicateIds.includes(primaryId)) return next(new AppError("The kept lead can't also be a duplicate", 400));
  const [primary, dups] = await Promise.all([Lead.findById(primaryId), Lead.find({ _id: { $in: duplicateIds } })]);
  if (!primary || dups.length !== duplicateIds.length) return next(new AppError("Lead not found", 404));

  for (const d of dups) {
    for (const f of ["phone", "country", "city", "destinationInterest", "tourInterest", "budget", "travelers", "travelDates", "owner", "user", "notes"]) {
      if ((primary[f] === undefined || primary[f] === null || primary[f] === "") && d[f]) primary[f] = d[f];
    }
    primary.tags = [...new Set([...primary.tags, ...d.tags])];
    primary.custom = { ...(d.custom || {}), ...(primary.custom || {}) };
    if (d.email && d.email !== primary.email) primary.alternateEmails = [...new Set([...(primary.alternateEmails || []), d.email])];
    primary.bookingsCount = (primary.bookingsCount || 0) + (d.bookingsCount || 0);
    primary.lifetimeValue = (primary.lifetimeValue || 0) + (d.lifetimeValue || 0);
    primary.dealValue = Math.max(primary.dealValue || 0, d.dealValue || 0);
    primary.callAttempts = (primary.callAttempts || 0) + (d.callAttempts || 0);
    primary.subscribed = primary.subscribed && d.subscribed;
    for (const k of ["emailsSent", "emailsOpened", "emailsClicked"]) primary.engagement[k] = (primary.engagement[k] || 0) + (d.engagement?.[k] || 0);
    const order = Lead.STAGES;
    if (order.indexOf(d.stage) > order.indexOf(primary.stage) && d.stage !== "lost") primary.stage = d.stage;
  }
  primary.markModified("custom");
  const ids = dups.map((d) => d._id);
  await Promise.all([
    LeadActivity.updateMany({ lead: { $in: ids } }, { lead: primary._id }),
    CrmTask.updateMany({ lead: { $in: ids } }, { lead: primary._id }),
    AutomationRun.updateMany({ lead: { $in: ids }, status: "active" }, { status: "cancelled" }),
  ]);
  for (const r of await CampaignRecipient.find({ lead: { $in: ids } })) {
    try { r.lead = primary._id; await r.save(); } catch (_) { await r.deleteOne(); }
  }
  await Lead.deleteMany({ _id: { $in: ids } });
  await primary.save();
  await leadService.logActivity(primary._id, { type: "system", subject: `Merged ${dups.length} duplicate lead${dups.length > 1 ? "s" : ""}`, body: dups.map((d) => `${d.name} <${d.email || d.phone || "no contact"}>`).join("\n"), createdBy: req.user._id });
  ok(res, { lead: primary });
});
