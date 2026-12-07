import type { CustomFieldDef } from "../useCrmMeta";

export const OPERATOR_LABELS: Record<string, string> = {
  equals: "equals",
  not_equals: "does not equal",
  contains: "contains",
  not_contains: "does not contain",
  starts_with: "starts with",
  gt: "is greater than",
  gte: "is at least",
  lt: "is less than",
  lte: "is at most",
  is_set: "is set",
  is_not_set: "is empty",
  in: "is one of",
  not_in: "is not one of",
  has_tag: "has tag",
  older_than_days: "is older than (days)",
  within_days: "is within last (days)",
};

export const NO_VALUE_OPERATORS = ["is_set", "is_not_set"];
export const NUMERIC_OPERATORS = ["gt", "gte", "lt", "lte", "older_than_days", "within_days"];

export interface FieldOption {
  value: string;
  label: string;
  group: string;
}

export const LEAD_FIELDS: FieldOption[] = [
  ["lead.stage", "Stage"],
  ["lead.source", "Source"],
  ["lead.score", "Score"],
  ["lead.temperature", "Temperature (hot / warm / cold)"],
  ["lead.tags", "Tags"],
  ["lead.destinationInterest", "Destination interest"],
  ["lead.budget", "Budget"],
  ["lead.travelers", "Travellers"],
  ["lead.dealValue", "Deal value"],
  ["lead.country", "Country"],
  ["lead.bookingsCount", "Bookings count"],
  ["lead.lifetimeValue", "Lifetime value"],
  ["lead.subscribed", "Subscribed to email"],
  ["lead.engagement.emailsOpened", "Emails opened"],
  ["lead.engagement.emailsClicked", "Emails clicked"],
  ["lead.callAttempts", "Call attempts"],
  ["lead.createdAt", "Created date"],
  ["lead.lastActivityAt", "Last activity date"],
].map(([value, label]) => ({ value, label, group: "Lead fields" }));

export const TRIGGER_FIELDS: FieldOption[] = [
  ["trigger.to", "Trigger: new stage"],
  ["trigger.from", "Trigger: previous stage / score"],
  ["trigger.tag", "Trigger: tag"],
  ["trigger.score", "Trigger: score"],
  ["trigger.formName", "Trigger: form name"],
  ["trigger.tour", "Trigger: tour name"],
  ["trigger.total", "Trigger: booking total"],
  ["trigger.amount", "Trigger: gift card amount"],
  ["trigger.url", "Trigger: clicked URL"],
].map(([value, label]) => ({ value, label, group: "Trigger values" }));

export const customFieldOptions = (defs: CustomFieldDef[] = []): FieldOption[] =>
  defs.map((d) => ({ value: `lead.custom.${d.key}`, label: d.label, group: "Custom fields" }));

/** Variables offered in the "Insert variable" menu */
export interface VariableOption {
  value: string; // inserted as {{value}}
  label: string;
  group: string;
  emailOnly?: boolean;
}

export const BASE_VARIABLES: VariableOption[] = [
  ["lead.name", "Full name"],
  ["lead.firstName", "First name"],
  ["lead.email", "Email"],
  ["lead.phone", "Phone"],
  ["lead.destinationInterest", "Destination interest"],
  ["lead.stage", "Stage"],
  ["lead.score", "Score"],
  ["lead.source", "Source"],
  ["lead.budget", "Budget"],
  ["lead.travelers", "Travellers"],
].map(([value, label]) => ({ value, label, group: "Lead" }));

export const SITE_VARIABLES: VariableOption[] = [
  { value: "siteUrl", label: "Website URL", group: "Links" },
  { value: "toursUrl", label: "Tours page URL", group: "Links" },
  { value: "giftCardsUrl", label: "Gift cards URL", group: "Links" },
  { value: "unsubscribeUrl", label: "Unsubscribe URL", group: "Links", emailOnly: true },
];

export const TRIGGER_VARIABLES: Record<string, { value: string; label: string }[]> = {
  stage_changed: [{ value: "trigger.from", label: "Previous stage" }, { value: "trigger.to", label: "New stage" }],
  tag_added: [{ value: "trigger.tag", label: "Tag that was added" }],
  score_reached: [{ value: "trigger.score", label: "New score" }, { value: "trigger.from", label: "Previous score" }],
  form_submitted: [{ value: "trigger.formName", label: "Form name" }, { value: "trigger.formSlug", label: "Form URL slug" }],
  booking_confirmed: [{ value: "trigger.tour", label: "Tour name" }, { value: "trigger.total", label: "Booking total" }],
  abandoned_checkout: [{ value: "trigger.tour", label: "Tour name" }, { value: "trigger.checkoutUrl", label: "Checkout link" }],
  gift_card_purchased: [{ value: "trigger.amount", label: "Gift card amount" }],
  email_clicked: [{ value: "trigger.url", label: "Clicked URL" }, { value: "trigger.campaignId", label: "Campaign id" }],
  email_opened: [{ value: "trigger.campaignId", label: "Campaign id" }],
  lead_inactive: [{ value: "trigger.inactiveDays", label: "Days inactive" }],
};

export const TRIGGER_HELP: Record<string, string> = {
  lead_created: "Runs as soon as a new lead is created, from a form, enquiry, sign-up, import with automations on, or manually.",
  form_submitted: "Runs when someone submits one of your web forms. Leave the form empty to react to every form.",
  webhook: "Runs when an outside tool sends a lead to this workflow's unique URL.",
  stage_changed: "Runs when a lead moves between pipeline stages. Leave stages empty to react to every change.",
  tag_added: "Runs when a tag is applied to a lead. Leave the tag empty to react to every new tag.",
  score_reached: "Runs once when a lead's score rises past the threshold.",
  email_opened: "Runs the first time a lead opens a campaign email.",
  email_clicked: "Runs the first time a lead clicks a link in a campaign email.",
  booking_confirmed: "Runs when a customer's booking is paid and confirmed.",
  abandoned_checkout: "Runs when someone leaves checkout without booking (about an hour later).",
  gift_card_purchased: "Runs when a lead buys a gift card.",
  lead_inactive: "Runs for leads with no activity for the chosen number of days (checked hourly).",
  schedule: "Runs repeatedly and enrols every lead matching this workflow's entry filters. Enable re-entry if the same lead should go through each time.",
  manual: "Never starts on its own. Enrol leads from the Leads list (bulk action) or a lead's page.",
};

export const SWITCH_FIELDS = (defs: CustomFieldDef[] = []): FieldOption[] => [
  ...LEAD_FIELDS.filter((f) => !["lead.tags", "lead.createdAt", "lead.lastActivityAt"].includes(f.value)),
  ...customFieldOptions(defs),
  ...TRIGGER_FIELDS,
];

export const STANDARD_SET_FIELDS: { value: string; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "phone", label: "Phone" },
  { value: "country", label: "Country" },
  { value: "city", label: "City" },
  { value: "destinationInterest", label: "Destination interest" },
  { value: "budget", label: "Budget" },
  { value: "travelers", label: "Travellers" },
  { value: "travelDates", label: "Travel dates" },
  { value: "dealValue", label: "Deal value" },
  { value: "notes", label: "Notes" },
];

export const SAMPLE_LEAD: Record<string, string> = {
  name: "Alex Morgan",
  firstName: "Alex",
  email: "alex@example.com",
  phone: "+1 555 0100",
  destinationInterest: "Patagonia",
  stage: "qualified",
  score: "62",
  source: "website",
  budget: "4000",
  travelers: "2",
};

/** Resolve sample values for the preview iframe: {{lead.name}}, {{name}}, {{custom.x}} … */
export const withSampleVariables = (html: string): string =>
  String(html || "").replace(/\{\{\s*([\w.\-]+)\s*\}\}/g, (m, key: string) => {
    const k = key.replace(/^lead\./, "");
    if (k === "destination") return "Patagonia";
    if (SAMPLE_LEAD[k] !== undefined) return SAMPLE_LEAD[k];
    if (["siteUrl", "toursUrl", "giftCardsUrl", "unsubscribeUrl"].includes(key)) return "#";
    if (k.startsWith("custom.")) return "Sample";
    if (key.startsWith("trigger.") || key.startsWith("http.")) return "Sample";
    return m;
  });

export const TASK_TYPES = [
  { value: "call", label: "Call" },
  { value: "email", label: "Email" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "meeting", label: "Meeting" },
  { value: "follow_up", label: "Follow-up" },
  { value: "other", label: "Other" },
];

export const HTTP_PRESETS: { key: string; label: string; config: { method: string; url: string; headers: string; body: string } }[] = [
  {
    key: "slack",
    label: "Slack message",
    config: { method: "POST", url: "https://hooks.slack.com/services/T000/B000/XXXX", headers: "", body: '{"text":"New lead {{lead.name}} ({{lead.email}}) interested in {{lead.destinationInterest}}"}' },
  },
  {
    key: "generic",
    label: "Generic webhook",
    config: {
      method: "POST",
      url: "https://example.com/webhook",
      headers: '{"Content-Type":"application/json"}',
      body: '{"name":"{{lead.name}}","email":"{{lead.email}}","phone":"{{lead.phone}}","stage":"{{lead.stage}}","score":"{{lead.score}}"}',
    },
  },
  {
    key: "zapier",
    label: "Google Sheets via Zapier / Make",
    config: {
      method: "POST",
      url: "https://hooks.zapier.com/hooks/catch/000000/xxxxxx/",
      headers: "",
      body: '{"name":"{{lead.name}}","email":"{{lead.email}}","phone":"{{lead.phone}}","destination":"{{lead.destinationInterest}}","source":"{{lead.source}}"}',
    },
  },
];
