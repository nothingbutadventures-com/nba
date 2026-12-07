const CrmSettings = require("../../models/CrmSettings");
const User = require("../../models/User");
const AppError = require("../../utils/AppError");
const { evalRule, leadContext } = require("./expr");

const TTL = 60 * 1000;
const DEFAULT = { customFields: [], scoring: { useDefaultModel: true, rules: [] }, assignment: { enabled: false, pool: [], rules: [], cursor: 0 }, stageRules: {} };
let cache = null;
let loadedAt = 0;

const get = async (force = false) => {
  if (!force && cache && Date.now() - loadedAt < TTL) return cache;
  let doc = await CrmSettings.findOne({ key: "default" }).lean();
  if (!doc) doc = (await CrmSettings.create({ key: "default" })).toObject();
  cache = doc;
  loadedAt = Date.now();
  return cache;
};

/** Synchronous read for hot paths (scoring in pre-save). Falls back to defaults before first load. */
const peek = () => cache || DEFAULT;
const invalidate = () => {
  cache = null;
  loadedAt = 0;
};

const fieldDefs = async () => (await get()).customFields || [];

/** Coerce incoming custom field values according to definitions; unknown keys are dropped. */
const coerceCustom = (values = {}, defs = []) => {
  const out = {};
  for (const d of defs) {
    if (!(d.key in values)) continue;
    let v = values[d.key];
    if (v === "" || v === null || v === undefined) {
      out[d.key] = undefined;
      continue;
    }
    switch (d.type) {
      case "number":
      case "currency": {
        const n = Number(v);
        if (!Number.isNaN(n)) out[d.key] = n;
        break;
      }
      case "checkbox":
        out[d.key] = v === true || v === "true" || v === "yes" || v === 1;
        break;
      case "date": {
        const dt = new Date(v);
        if (!isNaN(dt)) out[d.key] = dt.toISOString().slice(0, 10);
        break;
      }
      case "select":
        if (!d.options?.length || d.options.includes(String(v))) out[d.key] = String(v).slice(0, 200);
        break;
      case "multiselect": {
        const arr = (Array.isArray(v) ? v : String(v).split(/[|,]/)).map((x) => String(x).trim()).filter(Boolean);
        out[d.key] = d.options?.length ? arr.filter((x) => d.options.includes(x)) : arr.slice(0, 30);
        break;
      }
      default:
        out[d.key] = String(v).slice(0, d.type === "textarea" ? 2000 : 500);
    }
  }
  return out;
};

const applyCustom = (lead, incoming, defs) => {
  const coerced = coerceCustom(incoming, defs);
  const merged = { ...(lead.custom || {}) };
  for (const [k, v] of Object.entries(coerced)) {
    if (v === undefined) delete merged[k];
    else merged[k] = v;
  }
  lead.custom = merged;
  lead.markModified("custom");
};

/** Points contributed by admin-defined scoring rules */
const scoringPoints = (lead) => {
  const s = peek().scoring;
  if (!s?.rules?.length) return 0;
  const root = leadContext(lead);
  let pts = 0;
  for (const r of s.rules) if (r.active !== false && evalRule(root, r)) pts += Number(r.points) || 0;
  return pts;
};

const ruleMatches = (m = {}, lead) => {
  if (m.sources?.length && !m.sources.includes(lead.source)) return false;
  if (m.tags?.length && !m.tags.some((t) => (lead.tags || []).includes(String(t).toLowerCase()))) return false;
  if (m.destination && !String(lead.destinationInterest || "").toLowerCase().includes(String(m.destination).toLowerCase())) return false;
  if (m.country && !String(lead.country || "").toLowerCase().includes(String(m.country).toLowerCase())) return false;
  if (m.minScore && (lead.score || 0) < m.minScore) return false;
  return true;
};

const nextRoundRobin = async (pool) => {
  const ids = pool?.length ? pool : (await User.find({ role: "admin" }).select("_id").sort("_id")).map((u) => u._id);
  if (!ids.length) return null;
  const doc = await CrmSettings.findOneAndUpdate({ key: "default" }, { $inc: { "assignment.cursor": 1 } }, { new: true });
  return ids[(doc.assignment.cursor - 1) % ids.length];
};

/** Decide an owner for a brand-new lead according to assignment settings (null = leave unassigned) */
const pickOwner = async (lead) => {
  const a = (await get()).assignment;
  if (!a?.enabled) return null;
  for (const r of a.rules || []) {
    if (r.active === false || !ruleMatches(r.match, lead)) continue;
    return r.assignTo === "round_robin" ? nextRoundRobin(a.pool) : r.assignTo;
  }
  return nextRoundRobin(a.pool);
};

/** Blueprint-style gate. Throws a 400 when required fields are missing. */
const assertStageAllowed = async (lead, stage) => {
  const rule = (await get()).stageRules?.[stage];
  if (!rule?.requiredFields?.length) return;
  const defs = await fieldDefs();
  const labels = { dealValue: "deal value", budget: "budget", phone: "phone", email: "email", destinationInterest: "destination", travelers: "number of travellers", travelDates: "travel dates", owner: "owner", notes: "notes" };
  const missing = [];
  for (const f of rule.requiredFields) {
    let v;
    let label;
    if (f.startsWith("custom.")) {
      const k = f.slice(7);
      v = lead.custom?.[k];
      label = defs.find((d) => d.key === k)?.label || k;
    } else {
      v = lead[f];
      label = labels[f] || f;
    }
    if (v === undefined || v === null || v === "" || (typeof v === "number" && f === "dealValue" && v <= 0)) missing.push(label);
  }
  if (missing.length) throw new AppError(`Before moving to "${stage}", please fill in: ${missing.join(", ")}`, 400);
};

module.exports = { get, peek, invalidate, fieldDefs, coerceCustom, applyCustom, scoringPoints, pickOwner, assertStageAllowed, DEFAULT };
