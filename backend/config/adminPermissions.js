/**
 * Single source of truth for the admin-panel permission catalogue.
 * - `key`     : stable identifier stored in Role.permissions as "<key>:view" / "<key>:manage"
 * - `paths`   : /admin route prefixes the module owns (the frontend uses these to guard pages + build the sidebar)
 * - `viewOnly`: module has no write actions (e.g. dashboard)
 *
 * "manage" implies "view". On the API a GET/HEAD needs "view", everything else needs "manage".
 */
const GROUPS = ["Overview", "Marketing", "Catalogue", "Customers & Sales", "Company"];

const MODULES = [
  { key: "dashboard", label: "Dashboard", group: "Overview", paths: ["/admin"], exact: true, viewOnly: true, description: "Operations overview, counters and recent activity" },

  { key: "crm_leads", label: "CRM · Leads & Sales", group: "Marketing", paths: ["/admin/crm/leads", "/admin/crm/pipeline", "/admin/crm/calls", "/admin/crm/tasks"], description: "Overview, leads, pipeline, call centre, tasks, import/export, duplicates" },
  { key: "crm_campaigns", label: "CRM · Campaigns & Templates", group: "Marketing", paths: ["/admin/crm/campaigns", "/admin/crm/templates"], description: "Email campaigns, audiences and email templates" },
  { key: "crm_workflows", label: "CRM · Workflows & Forms", group: "Marketing", paths: ["/admin/crm/automations", "/admin/crm/forms"], description: "Automation workflow builder and lead-capture forms" },
  { key: "crm_reports", label: "CRM · Reports", group: "Marketing", paths: ["/admin/crm/reports"], viewOnly: true, description: "Marketing analytics and funnel reports" },
  { key: "crm_settings", label: "CRM · Settings", group: "Marketing", paths: ["/admin/crm/settings"], description: "Custom fields, lead scoring, assignment rules and stage rules" },
  { key: "gift_cards", label: "Gift Cards", group: "Marketing", paths: ["/admin/gift-cards"], description: "Issue, adjust, extend, cancel and export gift cards" },
  { key: "discounts", label: "Discounts", group: "Marketing", paths: ["/admin/discounts"], description: "Tour discounts and deals" },
  { key: "promo_codes", label: "Promo Codes", group: "Marketing", paths: ["/admin/promo-codes"], description: "Promo code management" },
  { key: "affiliates", label: "Affiliates", group: "Marketing", paths: ["/admin/affiliates"], description: "Affiliate approvals, commissions and payouts" },

  { key: "tours", label: "Tours", group: "Catalogue", paths: ["/admin/tours-management", "/admin/tours"], description: "Create and edit tours, departures and leaders" },
  { key: "destinations", label: "Destinations", group: "Catalogue", paths: ["/admin/location"], description: "Continents and countries" },
  { key: "hotels", label: "Hotels", group: "Catalogue", paths: ["/admin/hotels"], description: "Hotel directory" },
  { key: "planting_locations", label: "Planting Locations", group: "Catalogue", paths: ["/admin/planting-locations"], description: "Tree planting locations" },
  { key: "travel_styles", label: "Travel Styles", group: "Catalogue", paths: ["/admin/travel-styles"], description: "Travel style categories" },
  { key: "interests", label: "Interests", group: "Catalogue", paths: ["/admin/interests"], description: "Interest categories" },
  { key: "physical_ratings", label: "Physical Ratings", group: "Catalogue", paths: ["/admin/physical-ratings", "/admin/physical-rating"], description: "Physical difficulty ratings" },
  { key: "trip_types", label: "Trip Types", group: "Catalogue", paths: ["/admin/trip-types"], description: "Trip type categories" },
  { key: "activities", label: "Activities", group: "Catalogue", paths: ["/admin/activities"], description: "Activity library" },

  { key: "bookings", label: "Bookings", group: "Customers & Sales", paths: ["/admin/bookings"], description: "View, confirm and edit bookings and traveller documents" },
  { key: "cancellations", label: "Cancellations", group: "Customers & Sales", paths: ["/admin/cancellations"], description: "Cancelled bookings and refund handling" },
  { key: "users", label: "Users", group: "Customers & Sales", paths: ["/admin/users"], description: "User directory, status and verification" },
  { key: "reviews", label: "Reviews", group: "Customers & Sales", paths: ["/admin/reviews"], description: "Review moderation and responses" },
  { key: "queries", label: "Queries", group: "Customers & Sales", paths: ["/admin/queries"], description: "Customer enquiries inbox" },

  { key: "careers", label: "Careers", group: "Company", paths: ["/admin/careers"], description: "Job posts and applications" },
  { key: "settings", label: "Settings", group: "Company", paths: ["/admin/settings"], viewOnly: true, description: "General settings" },
];

const MODULE_KEYS = new Set(MODULES.map((m) => m.key));
const byKey = Object.fromEntries(MODULES.map((m) => [m.key, m]));
const ACTIONS = ["view", "manage"];

/** Ready-made starting points shown in the "New role" dialog. */
const TEMPLATES = [
  {
    name: "Marketing Manager",
    description: "Runs CRM, campaigns, workflows, gift cards and promotions.",
    modules: {
      dashboard: "view", crm_leads: "manage", crm_campaigns: "manage", crm_workflows: "manage", crm_reports: "view",
      crm_settings: "view", gift_cards: "manage", discounts: "manage", promo_codes: "manage", queries: "manage", affiliates: "view",
    },
  },
  {
    name: "Sales Executive",
    description: "Works leads, calls and tasks; can see bookings and enquiries.",
    modules: { dashboard: "view", crm_leads: "manage", crm_reports: "view", queries: "manage", bookings: "view" },
  },
  {
    name: "Operations Manager",
    description: "Manages tours, hotels, bookings and cancellations.",
    modules: {
      dashboard: "view", tours: "manage", destinations: "manage", hotels: "manage", planting_locations: "manage", activities: "manage",
      bookings: "manage", cancellations: "manage", travel_styles: "view", interests: "view", physical_ratings: "view", trip_types: "view",
    },
  },
  {
    name: "Customer Support",
    description: "Handles enquiries, reviews, bookings and cancellations.",
    modules: { dashboard: "view", queries: "manage", reviews: "manage", bookings: "manage", cancellations: "manage", users: "view" },
  },
  {
    name: "Content Editor",
    description: "Maintains the destination and tour catalogue content.",
    modules: {
      dashboard: "view", tours: "manage", destinations: "manage", activities: "manage", travel_styles: "manage", interests: "manage",
      physical_ratings: "manage", trip_types: "manage", hotels: "manage", planting_locations: "manage",
    },
  },
  {
    name: "Finance Viewer",
    description: "Read-only access to bookings, cancellations, gift cards and reports.",
    modules: { dashboard: "view", bookings: "view", cancellations: "view", gift_cards: "view", crm_reports: "view", affiliates: "view" },
  },
  {
    name: "HR / Recruiter",
    description: "Manages job posts and applications.",
    modules: { dashboard: "view", careers: "manage" },
  },
];

const keyOf = (module, action) => `${module}:${action}`;

/** Convert {module: "view"|"manage"} to the stored string list. */
const modulesToPermissions = (modules = {}) => {
  const out = [];
  for (const [k, level] of Object.entries(modules)) {
    if (!MODULE_KEYS.has(k)) continue;
    if (level === "manage" && !byKey[k].viewOnly) out.push(keyOf(k, "manage"), keyOf(k, "view"));
    else if (level === "view" || level === "manage") out.push(keyOf(k, "view"));
  }
  return [...new Set(out)];
};

/** Validate + normalise a raw permission array (drops unknown keys, adds implied view, strips manage on view-only modules). */
const normalizePermissions = (list = []) => {
  const set = new Set();
  for (const p of Array.isArray(list) ? list : []) {
    const [m, a] = String(p).split(":");
    if (!MODULE_KEYS.has(m) || !ACTIONS.includes(a)) continue;
    if (a === "manage" && byKey[m].viewOnly) {
      set.add(keyOf(m, "view")); // view-only module: "manage" degrades to view
      continue;
    }
    set.add(keyOf(m, a));
    if (a === "manage") set.add(keyOf(m, "view"));
  }
  return [...set].sort();
};

module.exports = { GROUPS, MODULES, MODULE_KEYS, ACTIONS, TEMPLATES, byKey, keyOf, modulesToPermissions, normalizePermissions };
