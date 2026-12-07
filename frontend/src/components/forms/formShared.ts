import type { PublicFormField } from "./PublicLeadForm";

export interface AdminFormSettings {
  title?: string;
  subtitle?: string;
  submitLabel?: string;
  successMessage?: string;
  redirectUrl?: string;
  source?: string;
  sourceDetail?: string;
  tags?: string[];
  owner?: string | null;
  requireConsent?: boolean;
  consentText?: string;
  notifyEmails?: string[];
  accent?: string;
}

export interface AdminForm {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  status: "active" | "paused";
  fields: PublicFormField[];
  settings: AdminFormSettings;
  stats?: { views: number; submissions: number };
  url?: string;
  leads?: number;
  won?: number;
  updatedAt?: string;
}

export const embedSnippet = (url: string) => `<iframe src="${url}" style="width:100%;border:0;min-height:640px" loading="lazy" title="Contact form"></iframe>`;

export const conversion = (f: Pick<AdminForm, "stats">) => {
  const v = f.stats?.views || 0;
  const s = f.stats?.submissions || 0;
  return v ? Math.round((s / v) * 1000) / 10 : 0;
};

export const FIELD_TYPE_LABEL: Record<string, string> = {
  text: "Short text", email: "Email", phone: "Phone", textarea: "Long text", number: "Number", date: "Date", select: "Dropdown", multiselect: "Multi-select", checkbox: "Checkbox",
};

export const MAP_TO_OPTIONS: { value: string; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone" },
  { value: "destinationInterest", label: "Destination interest" },
  { value: "travelers", label: "Number of travellers" },
  { value: "budget", label: "Budget" },
  { value: "travelDates", label: "Travel dates" },
  { value: "country", label: "Country" },
  { value: "city", label: "City" },
  { value: "notes", label: "Lead notes" },
];

const f = (key: string, label: string, type: PublicFormField["type"], mapTo: string, extra: Partial<PublicFormField> = {}): PublicFormField => ({ key, label, type, mapTo, required: false, ...extra });

export interface FormTemplate {
  id: string;
  title: string;
  blurb: string;
  body: { name: string; fields: PublicFormField[]; settings: AdminFormSettings };
}

export const FORM_TEMPLATES: FormTemplate[] = [
  {
    id: "trip_enquiry",
    title: "Trip enquiry",
    blurb: "Destination, dates and group size",
    body: {
      name: "Trip enquiry",
      fields: [
        f("name", "Full name", "text", "name", { required: true }),
        f("email", "Email", "email", "email", { required: true }),
        f("phone", "Phone", "phone", "phone"),
        f("destination", "Where do you want to go?", "text", "destinationInterest", { placeholder: "e.g. Patagonia, Japan" }),
        f("travel_dates", "When are you thinking of travelling?", "text", "travelDates", { placeholder: "e.g. October 2027" }),
        f("travellers", "Number of travellers", "number", "travelers"),
        f("message", "Tell us about your dream trip", "textarea", "notes"),
      ],
      settings: { title: "Plan your adventure", subtitle: "Tell us a little about your dream trip and a trip specialist will be in touch within one working day.", submitLabel: "Send enquiry", successMessage: "Thanks! A trip specialist will contact you within one working day.", source: "website", tags: ["trip-enquiry"], requireConsent: true },
    },
  },
  {
    id: "newsletter",
    title: "Newsletter signup",
    blurb: "Name and email only",
    body: {
      name: "Newsletter signup",
      fields: [f("name", "First name", "text", "name", { required: true }), f("email", "Email", "email", "email", { required: true })],
      settings: { title: "Get adventure inspiration", subtitle: "Trips, travel stories and early-bird offers, straight to your inbox.", submitLabel: "Subscribe", successMessage: "You're in! Watch your inbox for our next adventure.", source: "newsletter", tags: ["newsletter"], requireConsent: true, consentText: "I agree to receive emails with travel inspiration and offers." },
    },
  },
  {
    id: "brochure",
    title: "Brochure request",
    blurb: "Capture interest in a destination",
    body: {
      name: "Brochure request",
      fields: [
        f("name", "Full name", "text", "name", { required: true }),
        f("email", "Email", "email", "email", { required: true }),
        f("country", "Country", "text", "country"),
        f("interest", "Which destination interests you most?", "text", "destinationInterest"),
      ],
      settings: { title: "Download our brochure", subtitle: "We'll email you our latest adventure brochure.", submitLabel: "Send me the brochure", successMessage: "On its way! Check your inbox in the next few minutes.", source: "website", tags: ["brochure"], requireConsent: true },
    },
  },
  {
    id: "callback",
    title: "Callback request",
    blurb: "Phone-first, for your call center",
    body: {
      name: "Callback request",
      fields: [
        f("name", "Your name", "text", "name", { required: true }),
        f("phone", "Phone number", "phone", "phone", { required: true }),
        f("email", "Email (optional)", "email", "email"),
        f("best_time", "Best time to call", "select", "notes", { options: ["Morning", "Afternoon", "Evening"] }),
        f("topic", "What would you like to talk about?", "textarea", "notes"),
      ],
      settings: { title: "Request a call back", subtitle: "Leave your number and one of our trip specialists will call you.", submitLabel: "Call me back", successMessage: "Thanks! We'll call you at the time that suits you best.", source: "phone", tags: ["callback-request"], requireConsent: true, consentText: "I agree to be contacted by phone or email about my enquiry." },
    },
  },
];
