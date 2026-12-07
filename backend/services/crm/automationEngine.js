const dns = require("dns").promises;
const net = require("net");
const Automation = require("../../models/Automation");
const AutomationRun = require("../../models/AutomationRun");
const Lead = require("../../models/Lead");
const User = require("../../models/User");
const CrmTask = require("../../models/CrmTask");
const leadService = require("./leadService");
const settingsService = require("./settingsService");
const mailer = require("./mailer");
const expr = require("./expr");
const { TRIGGERS, NODE_TYPES } = Automation;
const { STAGES } = Lead;

const UNIT_MS = { minutes: 60000, hours: 3600000, days: 86400000 };
const LEASE_MS = 5 * 60 * 1000;
const MAX_NODES = 100;
const handleOf = (h) => (!h || h === "out" ? "out" : h);

/* ───────────── active-workflow cache (fast trigger lookups) ───────────── */
let activeCache = new Map();
let activeAt = 0;
const invalidateCache = () => {
  activeCache = new Map();
  activeAt = 0;
};
const getActive = async (type) => {
  if (Date.now() - activeAt > 15000) {
    activeCache = new Map();
    activeAt = Date.now();
  }
  if (!activeCache.has(type)) {
    activeCache.set(type, await Automation.find({ isActive: true, "trigger.type": type }).lean());
  }
  return activeCache.get(type);
};

/* ───────────── graph helpers ───────────── */
const nodeMap = (graph) => Object.fromEntries((graph?.nodes || []).map((n) => [n.id, n]));
const triggerNode = (graph) => (graph?.nodes || []).find((n) => n.type === "trigger");
const outgoing = (graph, id, handle = "out") => (graph.edges || []).filter((e) => e.source === id && handleOf(e.sourceHandle) === handle).map((e) => e.target);

/** Validate a workflow graph. Returns { errors:[], warnings:[] } */
const validateGraph = (graph) => {
  const errors = [];
  const warnings = [];
  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];
  if (nodes.length > MAX_NODES) errors.push(`A workflow can have at most ${MAX_NODES} nodes`);
  const ids = new Set();
  for (const n of nodes) {
    if (!n.id || ids.has(n.id)) errors.push("Every node needs a unique id");
    ids.add(n.id);
    if (!NODE_TYPES.includes(n.type)) errors.push(`Unknown node type "${n.type}"`);
  }
  const triggers = nodes.filter((n) => n.type === "trigger");
  if (triggers.length !== 1) errors.push("A workflow needs exactly one trigger");
  const t = triggers[0];
  if (t) {
    const c = t.data?.config || {};
    if (!TRIGGERS.includes(c.triggerType)) errors.push("Choose what starts this workflow");
    if (c.triggerType === "score_reached" && !(Number(c.score) > 0)) errors.push("Trigger: set the score threshold");
    if (c.triggerType === "schedule" && !(Number(c.every?.amount) > 0)) errors.push("Trigger: set how often the schedule runs");
    if (c.triggerType === "lead_inactive" && !(Number(c.days) > 0)) errors.push("Trigger: set the number of inactive days");
  }
  for (const e of edges) {
    if (!ids.has(e.source) || !ids.has(e.target)) errors.push("A connection points to a node that no longer exists");
    if (t && e.target === t.id) errors.push("Nothing can connect into the trigger");
  }
  // cycles → infinite loops
  const adj = {};
  edges.forEach((e) => (adj[e.source] = [...(adj[e.source] || []), e.target]));
  const state = {};
  const hasCycle = (id) => {
    if (state[id] === 1) return true;
    if (state[id] === 2) return false;
    state[id] = 1;
    for (const nx of adj[id] || []) if (hasCycle(nx)) return true;
    state[id] = 2;
    return false;
  };
  if (nodes.some((n) => hasCycle(n.id))) errors.push("Workflows can't loop back on themselves");

  nodes.forEach((n, i) => {
    const c = n.data?.config || {};
    const where = `"${n.data?.label || n.type}"`;
    switch (n.type) {
      case "send_email": if (!c.subject || !c.html) errors.push(`${where}: email needs a subject and a body`); break;
      case "wait": if (!(Number(c.amount) > 0)) errors.push(`${where}: set how long to wait`); break;
      case "add_tag": case "remove_tag": if (!c.tag) errors.push(`${where}: choose a tag`); break;
      case "change_stage": if (!STAGES.includes(c.stage)) errors.push(`${where}: choose a stage`); break;
      case "create_task": if (!c.title) errors.push(`${where}: the task needs a title`); break;
      case "set_field": if (!c.field) errors.push(`${where}: choose a field to update`); break;
      case "add_note": if (!c.text) errors.push(`${where}: write the note`); break;
      case "notify_team": if (!c.message) errors.push(`${where}: write the alert message`); break;
      case "http_request": if (!/^https?:\/\//i.test(c.url || "")) errors.push(`${where}: enter a full http(s) URL`); break;
      case "condition": if (!c.rules?.length || c.rules.some((r) => !r.field || !r.operator)) errors.push(`${where}: add at least one complete rule`); break;
      case "switch": if (!c.field || !c.cases?.length) errors.push(`${where}: choose a field and add at least one case`); break;
      case "split": {
        const sum = (c.branches || []).reduce((s, b) => s + (Number(b) || 0), 0);
        if ((c.branches || []).length < 2 || sum !== 100) errors.push(`${where}: split needs 2+ branches that add up to 100%`);
        break;
      }
      default: break;
    }
    if (n.type !== "trigger" && n.type !== "end" && !edges.some((e) => e.target === n.id)) warnings.push(`${where} isn't connected to anything`);
    void i;
  });
  return { errors: [...new Set(errors)], warnings };
};

/* ───────────── HTTP node (SSRF-safe) ───────────── */
const isPrivateIp = (ip) => {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const v = ip.toLowerCase();
  if (v === "::1" || v === "::") return true;
  if (v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb")) return true;
  if (v.startsWith("::ffff:")) return isPrivateIp(v.slice(7));
  return false;
};

const assertPublicUrl = async (urlStr) => {
  const u = new URL(urlStr);
  if (!["http:", "https:"].includes(u.protocol)) throw new Error("Only http(s) URLs are allowed");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) throw new Error("Requests to internal hosts are blocked");
  const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) throw new Error("Requests to private or internal addresses are blocked");
  return u;
};

const parseHeaders = (raw, ctx) => {
  const out = {};
  if (!raw) return out;
  const text = expr.renderTemplate(raw, ctx, { html: false });
  try {
    const j = JSON.parse(text);
    Object.entries(j).forEach(([k, v]) => (out[k] = String(v)));
  } catch {
    text.split("\n").forEach((line) => {
      const i = line.indexOf(":");
      if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    });
  }
  return out;
};

const doHttp = async (cfg, ctx) => {
  const url = expr.renderTemplate(cfg.url, ctx, { html: false });
  await assertPublicUrl(url);
  const method = (cfg.method || "POST").toUpperCase();
  const headers = parseHeaders(cfg.headers, ctx);
  let body;
  if (cfg.body && !["GET", "HEAD"].includes(method)) {
    body = expr.renderTemplate(cfg.body, ctx, { html: false });
    if (!Object.keys(headers).some((h) => h.toLowerCase() === "content-type")) headers["Content-Type"] = "application/json";
  }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 10000);
  try {
    const res = await fetch(url, { method, headers, body, signal: ctl.signal, redirect: "manual" });
    const text = (await res.text()).slice(0, 20000);
    let parsed = text;
    try { parsed = JSON.parse(text); } catch (_) { /* keep text */ }
    return { status: res.status, ok: res.status < 400, body: parsed };
  } finally {
    clearTimeout(timer);
  }
};

/* ───────────── node execution ───────────── */
const ruleRoot = (ctx) => ctx;
const withLeadPrefix = (rule) => (/^(lead|trigger|http)\./.test(rule.field) ? rule : { ...rule, field: `lead.${rule.field}` });
const evalNodeRules = (cfg, ctx) => expr.evalRules(ruleRoot(ctx), { match: cfg.match || "all", rules: (cfg.rules || []).map(withLeadPrefix) });

const SETTABLE = ["name", "phone", "country", "city", "destinationInterest", "budget", "travelers", "travelDates", "dealValue", "notes"];
const NUMERIC = ["budget", "travelers", "dealValue"];

/**
 * Execute one node. `dry` simulates (no DB writes, no emails, no HTTP) and mutates only ctx.lead.
 * Returns { message, handle?, waitMs?, ok? }
 */
const executeNode = async (node, { ctx, run, dry }) => {
  const cfg = node.data?.config || {};
  const leadId = ctx.lead.id;
  const render = (s, html = false) => expr.renderTemplate(s, ctx, { html });

  switch (node.type) {
    case "trigger":
      return { message: `Triggered: ${(cfg.triggerType || "").replace(/_/g, " ")}` };

    case "send_email": {
      if (!ctx.lead.email) return { message: "Skipped: lead has no email" };
      if (ctx.lead.subscribed === false) return { message: "Skipped: lead is unsubscribed" };
      const subject = render(cfg.subject);
      if (dry) return { message: `Would email ${ctx.lead.email}: “${subject}”` };
      const leadDoc = await Lead.findById(leadId);
      const body = mailer.render(cfg.html || "", leadDoc, { trigger: ctx.trigger, http: ctx.http });
      const html = mailer.wrap(body, {
        preheader: cfg.preheader,
        footer: `You received this because you're in our adventure community. <a href="${mailer.unsubscribeUrl(leadId)}" style="color:#9ca3af">Unsubscribe</a>`,
      });
      const res = await mailer.sendEmail({ to: ctx.lead.email, subject, html });
      if (!res.ok) throw new Error(res.error);
      await Lead.updateOne({ _id: leadId }, { $inc: { "engagement.emailsSent": 1 } });
      await leadService.logActivity(leadId, { type: "automation", direction: "outbound", subject: `Automated email: ${subject}`, meta: { automation: run?.automation } });
      return { message: `Email sent: ${subject}` };
    }

    case "wait": {
      const ms = (Number(cfg.amount) || 1) * (UNIT_MS[cfg.unit] || UNIT_MS.days);
      return { message: `Waiting ${cfg.amount || 1} ${cfg.unit || "days"}`, waitMs: ms };
    }

    case "set_field": {
      const value = render(cfg.value);
      const f = cfg.field;
      if (f.startsWith("custom.")) {
        const key = f.slice(7);
        if (dry) { ctx.lead.custom = { ...ctx.lead.custom, [key]: value }; return { message: `Would set ${f} = “${value}”` }; }
        const lead = await Lead.findById(leadId);
        settingsService.applyCustom(lead, { [key]: value }, await settingsService.fieldDefs());
        await lead.save();
        ctx.lead.custom = lead.custom;
        return { message: `Set ${f} = “${value}”` };
      }
      if (!SETTABLE.includes(f)) throw new Error(`Field "${f}" can't be set by a workflow`);
      const v = NUMERIC.includes(f) ? Number(value) : value;
      if (NUMERIC.includes(f) && Number.isNaN(v)) throw new Error(`"${value}" is not a number`);
      if (dry) { ctx.lead[f] = v; return { message: `Would set ${f} = “${value}”` }; }
      const lead = await Lead.findById(leadId);
      lead[f] = v;
      await lead.save();
      ctx.lead[f] = v;
      return { message: `Set ${f} = “${value}”` };
    }

    case "add_tag": {
      const tag = String(render(cfg.tag)).toLowerCase();
      if (dry) { ctx.lead.tags = [...new Set([...(ctx.lead.tags || []), tag])]; return { message: `Would add tag “${tag}”` }; }
      const lead = await Lead.findById(leadId);
      await leadService.addTags(lead, tag);
      ctx.lead.tags = lead.tags;
      return { message: `Tag added: ${tag}` };
    }
    case "remove_tag": {
      const tag = String(render(cfg.tag)).toLowerCase();
      if (dry) { ctx.lead.tags = (ctx.lead.tags || []).filter((x) => x !== tag); return { message: `Would remove tag “${tag}”` }; }
      const lead = await Lead.findById(leadId);
      lead.tags = lead.tags.filter((x) => x !== tag);
      await lead.save();
      ctx.lead.tags = lead.tags;
      return { message: `Tag removed: ${tag}` };
    }

    case "change_stage":
      if (dry) { ctx.lead.stage = cfg.stage; return { message: `Would move lead to “${cfg.stage}”` }; }
      await leadService.changeStage(await Lead.findById(leadId), cfg.stage, { reason: "Workflow", force: true });
      ctx.lead.stage = cfg.stage;
      return { message: `Stage → ${cfg.stage}` };

    case "create_task": {
      const title = render(cfg.title);
      if (dry) return { message: `Would create task “${title}” due in ${Number(cfg.dueInDays) || 1}d` };
      const lead = await Lead.findById(leadId);
      const due = new Date(Date.now() + (Number(cfg.dueInDays) || 1) * 86400000);
      await CrmTask.create({ lead: leadId, title, type: cfg.taskType || "follow_up", priority: cfg.priority || "medium", dueAt: due, assignedTo: cfg.assignTo || lead.owner, origin: "automation" });
      if (!lead.nextFollowUpAt || lead.nextFollowUpAt > due) { lead.nextFollowUpAt = due; await lead.save(); }
      return { message: `Task created: ${title}` };
    }

    case "assign_owner": {
      if (dry) return { message: `Would assign owner (${cfg.userId && cfg.userId !== "round_robin" ? "specific user" : "round robin"})` };
      let ownerId = cfg.userId;
      if (!ownerId || ownerId === "round_robin") {
        const admins = await User.find({ role: "admin" }).select("_id").sort("_id");
        if (!admins.length) return { message: "Skipped: no team members" };
        const assigned = await Lead.countDocuments({ owner: { $exists: true } });
        ownerId = admins[assigned % admins.length]._id;
      }
      const lead = await Lead.findById(leadId);
      lead.owner = ownerId;
      await lead.save();
      return { message: "Owner assigned" };
    }

    case "adjust_score": {
      const d = Number(cfg.delta) || 0;
      if (dry) { ctx.lead.score = Math.max(0, Math.min(100, (ctx.lead.score || 0) + d)); return { message: `Would adjust score by ${d}` }; }
      const lead = await Lead.findById(leadId);
      lead.scoreAdjust = (lead.scoreAdjust || 0) + d;
      await lead.save();
      ctx.lead.score = lead.score;
      return { message: `Score adjusted by ${d} (now ${lead.score})` };
    }

    case "add_note": {
      const text = render(cfg.text);
      if (dry) return { message: `Would add note: “${text.slice(0, 80)}”` };
      await leadService.logActivity(leadId, { type: "note", direction: "internal", subject: "Workflow note", body: text });
      return { message: "Note added" };
    }

    case "notify_team": {
      const message = render(cfg.message);
      if (dry) return { message: `Would alert the team: “${message.slice(0, 80)}”` };
      let to = cfg.to;
      if (!to) to = (await User.find({ role: "admin" }).select("email")).map((a) => a.email).join(",");
      if (!to) return { message: "Skipped: no recipients" };
      const body = `<p>${mailer.escapeHtml(message)}</p>
        <p><strong>${mailer.escapeHtml(ctx.lead.name)}</strong><br/>${mailer.escapeHtml(ctx.lead.email || "")} ${mailer.escapeHtml(ctx.lead.phone || "")}<br/>
        Stage: ${ctx.lead.stage} · Score: ${ctx.lead.score}</p>
        <p><a href="${mailer.clientUrl()}/admin/crm/leads/${leadId}">Open lead in CRM</a></p>`;
      const res = await mailer.sendEmail({ to, subject: render(cfg.subject || `CRM alert: ${ctx.lead.name}`), html: mailer.wrap(body) });
      if (!res.ok) throw new Error(res.error);
      return { message: "Team notified" };
    }

    case "http_request": {
      if (dry) {
        ctx.http = { ...(ctx.http || {}), [node.id]: { status: 200, ok: true, body: {} } };
        return { message: `Would ${(cfg.method || "POST").toUpperCase()} ${render(cfg.url, false)}` };
      }
      const r = await doHttp(cfg, ctx);
      ctx.http = { ...(ctx.http || {}), [node.id]: r };
      if (!r.ok && !cfg.continueOnError) throw new Error(`HTTP ${r.status}`);
      return { message: `HTTP ${(cfg.method || "POST").toUpperCase()} → ${r.status}`, ok: r.ok };
    }

    case "condition": {
      const result = evalNodeRules(cfg, ctx);
      return { message: `Condition → ${result ? "yes" : "no"}`, handle: result ? "true" : "false" };
    }

    case "switch": {
      const raw = expr.get(ctx, /^(lead|trigger|http)\./.test(cfg.field) ? cfg.field : `lead.${cfg.field}`);
      const val = String(raw ?? "").toLowerCase();
      const idx = (cfg.cases || []).findIndex((c) => String(c.value ?? "").toLowerCase() === val);
      return idx >= 0 ? { message: `Switch → case ${idx + 1} (“${cfg.cases[idx].value}”)`, handle: `case_${idx}` } : { message: `Switch → default (“${val}”)`, handle: "default" };
    }

    case "split": {
      const branches = cfg.branches || [50, 50];
      let roll = Math.random() * 100;
      let idx = 0;
      for (let i = 0; i < branches.length; i++) {
        if (roll < Number(branches[i])) { idx = i; break; }
        roll -= Number(branches[i]);
        idx = i;
      }
      return { message: `Split → branch ${String.fromCharCode(65 + idx)}`, handle: `branch_${idx}` };
    }

    case "end":
      return { message: "Workflow ended", end: true };

    default:
      throw new Error(`Unknown node type ${node.type}`);
  }
};

const buildCtx = (leadDoc, payload, extra = {}) => ({ lead: expr.leadContext(leadDoc), trigger: payload || {}, http: {}, ...extra });
const nodeLabel = (n) => n.data?.label || n.type.replace(/_/g, " ");

/* ───────────── run lifecycle ───────────── */
const finishRun = async (run, status) => {
  run.status = status;
  run.completedAt = new Date();
  await run.save();
  if (!run.parent) {
    await Automation.updateOne({ _id: run.automation }, { $inc: { [status === "completed" ? "stats.completed" : "stats.failed"]: 1 } });
  }
};

const spawnChildren = async (run, targets, nextRunAt) => {
  for (const t of targets) {
    const child = await AutomationRun.create({
      automation: run.automation, lead: run.lead, parent: run.parent || run._id, nodeId: t, nextRunAt, payload: run.payload, context: run.context,
    });
    if (nextRunAt <= new Date()) processRun(child._id).catch((e) => console.error("[CRM] child run:", e.message));
  }
};

const processRun = async (runId) => {
  const run = await AutomationRun.findById(runId);
  if (!run || run.status !== "active") return;
  const automation = await Automation.findById(run.automation).lean();
  const lead = await Lead.findById(run.lead);
  if (!automation || !lead) {
    run.status = "cancelled";
    run.log.push({ nodeId: run.nodeId, type: "system", ok: false, message: "Workflow or lead no longer exists" });
    await run.save();
    return;
  }
  if (!automation.isActive) {
    run.nextRunAt = new Date(Date.now() + 3600000);
    await run.save();
    return;
  }
  const graph = automation.graph;
  const nodes = nodeMap(graph);
  const ctx = buildCtx(lead, run.payload, { http: run.context?.http || {} });

  for (let i = 0; i < 40; i++) {
    const node = nodes[run.nodeId];
    if (!node) return finishRun(run, "completed");
    let result;
    try {
      result = await executeNode(node, { ctx, run, dry: false });
      run.log.push({ nodeId: node.id, label: nodeLabel(node), type: node.type, ok: true, handle: result.handle, message: result.message });
    } catch (err) {
      run.log.push({ nodeId: node.id, label: nodeLabel(node), type: node.type, ok: false, message: err.message });
      if (node.data?.config?.continueOnError) {
        result = { message: err.message };
      } else {
        return finishRun(run, "failed");
      }
    }
    if (node.type === "http_request") run.context = { http: ctx.http };

    const targets = result.end ? [] : outgoing(graph, node.id, handleOf(result.handle));
    const nextAt = result.waitMs ? new Date(Date.now() + result.waitMs) : new Date();
    if (!targets.length) return finishRun(run, "completed");
    run.nodeId = targets[0];
    run.nextRunAt = nextAt;
    if (targets.length > 1) await spawnChildren(run, targets.slice(1), nextAt);
    if (result.waitMs) {
      await run.save();
      return;
    }
    // refresh lead-derived context after mutations
    if (i % 4 === 3) await run.save();
  }
  run.nextRunAt = new Date();
  await run.save();
};

const enroll = async (automation, lead, payload = {}) => {
  const existing = await AutomationRun.findOne({ automation: automation._id, lead: lead._id, parent: null }).sort("-createdAt").select("status");
  if (existing) {
    if (existing.status === "active") return null;
    if (!automation.allowReEntry) return null;
  }
  const t = triggerNode(automation.graph);
  if (!t) return null;
  const run = await AutomationRun.create({ automation: automation._id, lead: lead._id, nodeId: t.id, payload, nextRunAt: new Date() });
  await Automation.updateOne({ _id: automation._id }, { $inc: { "stats.enrolled": 1 } });
  return run;
};

const triggerMatches = (automation, type, payload = {}) => {
  const c = automation.trigger?.config || {};
  if (automation.trigger?.type !== type) return false;
  switch (type) {
    case "stage_changed":
      if (c.stage && c.stage !== payload.to) return false;
      if (c.fromStage && c.fromStage !== payload.from) return false;
      return true;
    case "tag_added":
      return !c.tag || String(c.tag).toLowerCase() === String(payload.tag || "").toLowerCase();
    case "form_submitted":
      return !c.formId || String(c.formId) === String(payload.formId);
    case "email_opened":
    case "email_clicked":
      return !c.campaignId || String(c.campaignId) === String(payload.campaignId);
    case "score_reached":
      return Number(payload.from) < Number(c.score) && Number(c.score) <= Number(payload.score);
    case "webhook":
      return !!c.token && c.token === payload.token;
    default:
      return true;
  }
};

const passesFilters = async (lead, filters) => {
  if (!filters || !Object.keys(filters).length) return true;
  const q = leadService.buildLeadQuery({ ...filters, archived: true });
  delete q.isArchived;
  return !!(await Lead.exists({ _id: lead._id, ...q }));
};

/** Called by hooks across the app. Never throws. */
const fireTrigger = async (type, lead, payload = {}) => {
  try {
    if (!lead) return;
    const automations = await getActive(type);
    for (const a of automations) {
      if (!triggerMatches(a, type, payload)) continue;
      if (!(await passesFilters(lead, a.filters))) continue;
      const run = await enroll(a, lead, payload);
      if (run) processRun(run._id).catch((e) => console.error("[CRM] run failed:", e.message));
    }
  } catch (err) {
    console.error("[CRM] fireTrigger error:", err.message);
  }
};

/** Poll for due runs (lease-based so overlapping ticks/instances don't double-run). */
const tick = async () => {
  for (let i = 0; i < 100; i++) {
    const run = await AutomationRun.findOneAndUpdate(
      { status: "active", nextRunAt: { $lte: new Date() } },
      { $set: { nextRunAt: new Date(Date.now() + LEASE_MS) } },
      { sort: { nextRunAt: 1 } }
    );
    if (!run) break;
    try {
      await processRun(run._id);
    } catch (err) {
      console.error("[CRM] processRun error:", err.message);
    }
  }
};

const checkInactiveLeads = async () => {
  for (const a of await Automation.find({ isActive: true, "trigger.type": "lead_inactive" })) {
    const days = Number(a.trigger.config?.days) || 14;
    const leads = await Lead.find(leadService.buildLeadQuery({ ...(a.filters || {}), inactiveDays: days })).limit(200);
    for (const lead of leads) {
      const run = await enroll(a, lead, { inactiveDays: days });
      if (run) processRun(run._id).catch(() => {});
    }
  }
};

/** Schedule triggers: enrol every lead matching the entry filters each interval. */
const runSchedules = async () => {
  for (const a of await Automation.find({ isActive: true, "trigger.type": "schedule" })) {
    const every = a.trigger.config?.every || {};
    const interval = (Number(every.amount) || 1) * (UNIT_MS[every.unit] || UNIT_MS.days);
    if (a.lastFiredAt && Date.now() - a.lastFiredAt.getTime() < interval) continue;
    const claimed = await Automation.findOneAndUpdate({ _id: a._id, lastFiredAt: a.lastFiredAt || null }, { $set: { lastFiredAt: new Date() } });
    if (!claimed) continue;
    const leads = await Lead.find(leadService.buildLeadQuery(a.filters || {})).limit(500);
    for (const lead of leads) {
      const run = await enroll(a, lead, { schedule: true });
      if (run) processRun(run._id).catch(() => {});
    }
  }
};

/** Dry-run a workflow for a lead: returns the path it would take. No side effects. */
const simulate = async (automation, leadDoc, triggerPayload = {}) => {
  const graph = automation.graph;
  const nodes = nodeMap(graph);
  const t = triggerNode(graph);
  const trace = [];
  let steps = 0;
  const walk = async (id, ctx, branchLabel) => {
    if (!id || steps >= 80) return;
    const node = nodes[id];
    if (!node) return;
    steps++;
    let result;
    try {
      result = await executeNode(node, { ctx, run: null, dry: true });
      trace.push({ nodeId: node.id, label: nodeLabel(node), type: node.type, ok: true, handle: result.handle, message: result.message, branch: branchLabel });
    } catch (err) {
      trace.push({ nodeId: node.id, label: nodeLabel(node), type: node.type, ok: false, message: err.message, branch: branchLabel });
      if (!node.data?.config?.continueOnError) return;
      result = {};
    }
    if (result.end) return;
    if (node.type === "split") {
      const targets = (node.data.config.branches || []).map((_, i) => ({ i, to: outgoing(graph, node.id, `branch_${i}`) }));
      for (const b of targets) for (const to of b.to) await walk(to, JSON.parse(JSON.stringify(ctx)), `Branch ${String.fromCharCode(65 + b.i)}`);
      return;
    }
    const next = outgoing(graph, node.id, handleOf(result.handle));
    for (const to of next) await walk(to, next.length > 1 ? JSON.parse(JSON.stringify(ctx)) : ctx, branchLabel);
  };
  await walk(t?.id, buildCtx(leadDoc, triggerPayload), undefined);
  return { trace, truncated: steps >= 80 };
};

module.exports = { fireTrigger, enroll, processRun, tick, checkInactiveLeads, runSchedules, simulate, validateGraph, invalidateCache, triggerNode, triggerMatches, assertPublicUrl };
