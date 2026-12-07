/**
 * Tiny expression + templating layer shared by workflows, campaigns and scoring rules.
 *   {{lead.name}} {{firstName}} {{custom.tier}} {{trigger.tag}} {{http.<nodeId>.body.id}}
 */
const SITE = () => (process.env.CLIENT_URL || "http://localhost:3000").replace(/\/$/, "");

const escapeHtml = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const get = (obj, path) => {
  if (!path) return undefined;
  return String(path)
    .replace(/\[(\w+)\]/g, ".$1")
    .split(".")
    .reduce((o, k) => (o === undefined || o === null ? undefined : o[k]), obj);
};

const RAW_KEYS = new Set(["unsubscribeUrl", "siteUrl", "toursUrl", "giftCardsUrl"]);

/** Plain, template-friendly view of a lead (works for docs and lean objects) */
const leadContext = (lead = {}) => {
  const l = typeof lead.toObject === "function" ? lead.toObject({ virtuals: true }) : lead;
  const name = l.name || "";
  return {
    id: l._id ? String(l._id) : undefined,
    name,
    firstName: String(name).split(" ")[0] || "",
    email: l.email || "",
    phone: l.phone || "",
    country: l.country || "",
    city: l.city || "",
    stage: l.stage,
    score: l.score ?? 0,
    temperature: l.temperature || (l.score >= 70 ? "hot" : l.score >= 40 ? "warm" : "cold"),
    source: l.source,
    destinationInterest: l.destinationInterest || "",
    budget: l.budget,
    travelers: l.travelers,
    travelDates: l.travelDates || "",
    dealValue: l.dealValue ?? 0,
    tags: l.tags || [],
    custom: l.custom || {},
    bookingsCount: l.bookingsCount || 0,
    lifetimeValue: l.lifetimeValue || 0,
    subscribed: l.subscribed !== false,
    owner: l.owner && typeof l.owner === "object" ? l.owner.name : undefined,
    engagement: l.engagement || {},
    callAttempts: l.callAttempts || 0,
    createdAt: l.createdAt,
    lastActivityAt: l.lastActivityAt,
  };
};

const SHORTHAND = (ctx, key) => {
  const lead = ctx.lead || {};
  switch (key) {
    case "name": case "firstName": case "email": case "phone": return lead[key];
    case "destination": return lead.destinationInterest || "your next adventure";
    case "siteUrl": return SITE();
    case "siteName": return process.env.SITE_NAME || "Nothing But Adventures";
    case "toursUrl": return `${SITE()}/trips`;
    case "giftCardsUrl": return `${SITE()}/gift-cards`;
    case "unsubscribeUrl": return ctx.unsubscribeUrl || "#";
    default: return undefined;
  }
};

const stringify = (v) => {
  if (v === undefined || v === null) return "";
  if (Array.isArray(v)) return v.join(", ");
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
};

const renderTemplate = (template = "", ctx = {}, { html = true } = {}) =>
  String(template).replace(/\{\{\s*([\w.\-\[\]]+)\s*\}\}/g, (m, key) => {
    let v = SHORTHAND(ctx, key);
    if (v === undefined) v = key.startsWith("custom.") ? get(ctx.lead, key) : get(ctx, key);
    const s = stringify(v);
    return html && !RAW_KEYS.has(key) ? escapeHtml(s) : s;
  });

const toNum = (v) => (v === "" || v === null || v === undefined ? NaN : Number(v));
const toDate = (v) => (v ? new Date(v) : null);

/** Evaluate one rule { field, operator, value } against a root object */
const evalRule = (root, rule) => {
  const { field, operator } = rule;
  let expected = rule.value;
  const actual = operator === "has_tag" ? get(root, "lead.tags") ?? root.tags : get(root, field);
  const str = (x) => String(x ?? "").toLowerCase();
  const list = (x) => String(x ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  switch (operator) {
    case "equals":
      if (Array.isArray(actual)) return actual.map(str).includes(str(expected));
      if (!isNaN(toNum(actual)) && !isNaN(toNum(expected)) && actual !== "" && expected !== "") return toNum(actual) === toNum(expected);
      return str(actual) === str(expected);
    case "not_equals":
      return !evalRule(root, { ...rule, operator: "equals" });
    case "contains":
      return Array.isArray(actual) ? actual.map(str).some((a) => a.includes(str(expected))) : str(actual).includes(str(expected));
    case "not_contains":
      return !evalRule(root, { ...rule, operator: "contains" });
    case "starts_with":
      return str(actual).startsWith(str(expected));
    case "gt": return toNum(actual) > toNum(expected);
    case "gte": return toNum(actual) >= toNum(expected);
    case "lt": return toNum(actual) < toNum(expected);
    case "lte": return toNum(actual) <= toNum(expected);
    case "is_set": return Array.isArray(actual) ? actual.length > 0 : actual !== undefined && actual !== null && actual !== "";
    case "is_not_set": return !evalRule(root, { ...rule, operator: "is_set" });
    case "in": return list(expected).includes(str(actual));
    case "not_in": return !list(expected).includes(str(actual));
    case "has_tag": return Array.isArray(actual) && actual.map(str).includes(str(expected));
    case "older_than_days": { const d = toDate(actual); return !!d && Date.now() - d.getTime() > toNum(expected) * 86400000; }
    case "within_days": { const d = toDate(actual); return !!d && Date.now() - d.getTime() <= toNum(expected) * 86400000; }
    default: return false;
  }
};

const OPERATORS = ["equals", "not_equals", "contains", "not_contains", "starts_with", "gt", "gte", "lt", "lte", "is_set", "is_not_set", "in", "not_in", "has_tag", "older_than_days", "within_days"];

const evalRules = (root, { match = "all", rules = [] } = {}) => {
  if (!rules.length) return true;
  const results = rules.map((r) => evalRule(root, r));
  return match === "any" ? results.some(Boolean) : results.every(Boolean);
};

module.exports = { escapeHtml, get, leadContext, renderTemplate, evalRule, evalRules, OPERATORS };
