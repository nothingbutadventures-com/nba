import { api } from "@/lib/api";

export type GiftDesign = "adventure" | "birthday" | "wedding" | "anniversary" | "thankyou" | "graduation" | "holiday";

export const GIFT_THEMES: Record<GiftDesign, { label: string; from: string; to: string; ink: string; accent: string; blurb: string; image: string }> = {
  adventure: { label: "Adventure", from: "#254B02", to: "#1A1A1A", ink: "#f4ecd9", accent: "#cfe3b0", blurb: "For the one who's always planning the next trip", image: "https://images.unsplash.com/photo-1501555088652-021faa106b9b?q=80&w=1200&auto=format&fit=crop" },
  birthday: { label: "Birthday", from: "#FF8F5F", to: "#b4442d", ink: "#ffffff", accent: "#ffe1d3", blurb: "Make this birthday one to remember", image: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&w=1200&auto=format&fit=crop" },
  wedding: { label: "Wedding", from: "#f4ecd9", to: "#d9c9a3", ink: "#1A1A1A", accent: "#254B02", blurb: "A honeymoon they'll treasure forever", image: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?q=80&w=1200&auto=format&fit=crop" },
  anniversary: { label: "Anniversary", from: "#7a2e3a", to: "#3b1219", ink: "#f4ecd9", accent: "#f2c9cf", blurb: "Celebrate years together, somewhere new", image: "https://images.unsplash.com/photo-1501555088652-021faa106b9b?q=80&w=1200&auto=format&fit=crop" },
  thankyou: { label: "Thank you", from: "#2f5d62", to: "#17343a", ink: "#ffffff", accent: "#bfe3e6", blurb: "Say thanks with something unforgettable", image: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&w=1200&auto=format&fit=crop" },
  graduation: { label: "Graduation", from: "#242239", to: "#0f0e1a", ink: "#f4ecd9", accent: "#c9c4ff", blurb: "Their next chapter starts with a journey", image: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?q=80&w=1200&auto=format&fit=crop" },
  holiday: { label: "Holiday", from: "#0f4c3a", to: "#7a1f1f", ink: "#ffffff", accent: "#ffd9d9", blurb: "The gift that's never the wrong size", image: "https://images.unsplash.com/photo-1501555088652-021faa106b9b?q=80&w=1200&auto=format&fit=crop" },
};

export const GIFT_DESIGN_ORDER: GiftDesign[] = ["adventure", "birthday", "wedding", "anniversary", "thankyou", "graduation", "holiday"];

export interface GiftCardConfig {
  currency: string;
  presets: number[];
  min: number;
  max: number;
  maxTravelers: number;
  validityMonths: number;
}

export interface PublicGiftCard {
  code?: string;
  kind: "value" | "tour";
  amount: number;
  balance: number;
  currency: string;
  status: "pending_payment" | "active" | "redeemed" | "expired" | "cancelled";
  design: GiftDesign;
  message?: string;
  senderName?: string;
  recipientName?: string;
  expiresAt?: string;
  travelers?: number;
  tour?: { _id: string; name: string; slug?: string; tourCode?: string };
}

export const DEFAULT_GIFT_CONFIG: GiftCardConfig = {
  currency: "USD",
  presets: [100, 250, 500, 1000, 2500],
  min: 25,
  max: 10000,
  maxTravelers: 10,
  validityMonths: 24,
};

export const giftMoney = (n: number, currency = "USD", decimals = 0) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: decimals, maximumFractionDigits: 2 }).format(n || 0);

/** Public (no auth) or authed JSON request to the gift card API */
export async function giftFetch<T = any>(path: string, opts: { method?: string; body?: any; auth?: boolean } = {}): Promise<T> {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  const res = await fetch(`${api.baseURL}${path}`, {
    method: opts.method || "GET",
    headers: {
      ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token && opts.auth !== false ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.message || "Something went wrong");
  return json as T;
}

export const STATUS_LABEL: Record<string, string> = {
  pending_payment: "Awaiting payment",
  active: "Active",
  redeemed: "Fully redeemed",
  expired: "Expired",
  cancelled: "Cancelled",
};
