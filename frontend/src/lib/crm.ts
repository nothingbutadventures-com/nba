import { api } from "@/lib/api";

/** Authenticated fetch against the API. Throws Error(message) on non-2xx. */
export async function apiFetch<T = any>(
  path: string,
  options: { method?: string; body?: any; query?: Record<string, any>; raw?: boolean } = {},
): Promise<T> {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  let url = `${api.baseURL}${path}`;
  if (options.query) {
    const qs = new URLSearchParams();
    Object.entries(options.query).forEach(([k, v]) => {
      if (v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length)) return;
      qs.set(k, Array.isArray(v) ? v.join(",") : String(v));
    });
    const s = qs.toString();
    if (s) url += (url.includes("?") ? "&" : "?") + s;
  }
  const res = await fetch(url, {
    method: options.method || "GET",
    headers: {
      ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  if (options.raw) {
    if (!res.ok) throw new Error("Request failed");
    return res as unknown as T;
  }
  if (res.status === 204) return undefined as T;
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.message || "Something went wrong");
  return json as T;
}

/** CRM convenience wrappers — responses are { status, data, total?, page?, pages? } */
export const crm = {
  get: <T = any>(path: string, query?: Record<string, any>) => apiFetch<T>(`/crm${path}`, { query }),
  post: <T = any>(path: string, body?: any) => apiFetch<T>(`/crm${path}`, { method: "POST", body: body ?? {} }),
  patch: <T = any>(path: string, body?: any) => apiFetch<T>(`/crm${path}`, { method: "PATCH", body: body ?? {} }),
  del: <T = any>(path: string) => apiFetch<T>(`/crm${path}`, { method: "DELETE" }),
  /** Download a CSV (export) with auth */
  download: async (path: string, query: Record<string, any>, filename: string) => {
    const res = await apiFetch<Response>(`/crm${path}`, { query, raw: true });
    const blob = await (res as unknown as Response).blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  },
};

export type Stage = "new" | "contacted" | "qualified" | "proposal" | "negotiation" | "won" | "lost";

export const STAGES: Stage[] = ["new", "contacted", "qualified", "proposal", "negotiation", "won", "lost"];

export const STAGE_META: Record<Stage, { label: string; color: string; bg: string }> = {
  new: { label: "New", color: "#475569", bg: "#f1f5f9" },
  contacted: { label: "Contacted", color: "#0369a1", bg: "#e0f2fe" },
  qualified: { label: "Qualified", color: "#6d28d9", bg: "#ede9fe" },
  proposal: { label: "Proposal", color: "#b45309", bg: "#fef3c7" },
  negotiation: { label: "Negotiation", color: "#c2410c", bg: "#ffedd5" },
  won: { label: "Won", color: "#047857", bg: "#d1fae5" },
  lost: { label: "Lost", color: "#b91c1c", bg: "#fee2e2" },
};

export const SOURCE_LABELS: Record<string, string> = {
  website: "Website",
  query: "Trip enquiry",
  newsletter: "Newsletter",
  abandoned_checkout: "Abandoned checkout",
  booking: "Booking",
  user_signup: "Sign-up",
  gift_card: "Gift card buyer",
  gift_recipient: "Gift recipient",
  referral: "Referral",
  affiliate: "Affiliate",
  social: "Social",
  ads: "Paid ads",
  phone: "Phone",
  whatsapp: "WhatsApp",
  import: "Import",
  manual: "Manual",
  other: "Other",
};

export const TEMPERATURE_META = {
  hot: { label: "Hot", color: "#b91c1c", bg: "#fee2e2" },
  warm: { label: "Warm", color: "#b45309", bg: "#fef3c7" },
  cold: { label: "Cold", color: "#0369a1", bg: "#e0f2fe" },
} as const;

export const temperatureOf = (score: number) => (score >= 70 ? "hot" : score >= 40 ? "warm" : "cold");

export interface TeamMember {
  _id: string;
  name: string;
  email: string;
}

export interface Lead {
  _id: string;
  name: string;
  email?: string;
  phone?: string;
  country?: string;
  city?: string;
  source: string;
  sourceDetail?: string;
  stage: Stage;
  score: number;
  scoreAdjust?: number;
  temperature?: "hot" | "warm" | "cold";
  probability?: number;
  tags: string[];
  owner?: { _id: string; name: string; email?: string } | null;
  destinationInterest?: string;
  tourInterest?: { _id: string; name: string; slug: string } | null;
  budget?: number;
  travelers?: number;
  travelDates?: string;
  dealValue?: number;
  notes?: string;
  subscribed: boolean;
  doNotCall?: boolean;
  callAttempts?: number;
  lastCallOutcome?: string;
  lastActivityAt?: string;
  lastContactedAt?: string;
  nextFollowUpAt?: string;
  bookingsCount?: number;
  lifetimeValue?: number;
  engagement?: { emailsSent: number; emailsOpened: number; emailsClicked: number };
  lostReason?: string;
  createdAt: string;
  updatedAt?: string;
}

export const fmtMoney = (n?: number, currency = "USD") =>
  new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(n || 0);

export const fmtNumber = (n?: number) => new Intl.NumberFormat("en-US").format(n || 0);

export const fmtDate = (d?: string | Date, withTime = false) =>
  d
    ? new Date(d).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
      })
    : "—";

export const timeAgo = (d?: string | Date) => {
  if (!d) return "—";
  const diff = Date.now() - new Date(d).getTime();
  const future = diff < 0;
  const s = Math.abs(diff) / 1000;
  const units: [number, string][] = [
    [60, "s"],
    [3600, "m"],
    [86400, "h"],
    [86400 * 30, "d"],
    [86400 * 365, "mo"],
  ];
  let label = "";
  if (s < 45) label = "just now";
  else if (s < 3600) label = `${Math.round(s / 60)}m`;
  else if (s < 86400) label = `${Math.round(s / 3600)}h`;
  else if (s < 86400 * 30) label = `${Math.round(s / 86400)}d`;
  else if (s < 86400 * 365) label = `${Math.round(s / (86400 * 30))}mo`;
  else label = `${Math.round(s / (86400 * 365))}y`;
  void units;
  if (label === "just now") return label;
  return future ? `in ${label}` : `${label} ago`;
};

export const initials = (name = "") =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("") || "?";
