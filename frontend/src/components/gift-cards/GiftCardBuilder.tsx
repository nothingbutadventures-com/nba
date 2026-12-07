"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { PayPalScriptProvider, PayPalButtons } from "@paypal/react-paypal-js";
import { api } from "@/lib/api";
import GiftCardVisual from "./GiftCardVisual";
import {
  DEFAULT_GIFT_CONFIG,
  GIFT_DESIGN_ORDER,
  GIFT_THEMES,
  GiftCardConfig,
  GiftDesign,
  giftFetch,
  giftMoney,
} from "@/lib/giftCards";

const PAYPAL_CLIENT_ID = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID || "sb";
const emailRx = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface TourLite {
  _id: string;
  name: string;
  slug?: string;
  price?: { amount?: number; currency?: string };
  duration?: { days?: number };
  country?: { name?: string };
  images?: any[];
  descriptionImage?: string;
}

const tourImage = (t: TourLite) => {
  const p: any = t.images?.find((i: any) => i?.isPrimary) || t.images?.[0];
  return t.descriptionImage || (typeof p === "string" ? p : p?.url) || "/mountain_hikers.png";
};

const toDateInput = (d: Date) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};

type Mode = "amount" | "tour";
type Delivery = "now" | "scheduled" | "self";

interface Purchased {
  code: string;
  amount: number;
  design: GiftDesign;
  recipientName?: string;
  senderName?: string;
  expiresAt?: string;
  tourName?: string;
  travelers?: number;
  deliveryMode: Delivery;
  deliveryDate?: string;
  recipientEmail?: string;
  senderEmail?: string;
  message?: string;
}

const inputCls =
  "w-full h-[48px] px-4 rounded-[10px] bg-white border border-[#E5E7EB] text-[15px] text-[#1A1A1A] placeholder:text-[#B5B9B1] focus:outline-none focus:border-[#254B02] focus:ring-2 focus:ring-[#254B02]/15 transition";
const labelCls = "block text-[13px] font-medium text-[#1A1A1A] mb-1.5";
const errCls = "mt-1.5 text-[12.5px] text-[#b91c1c]";

export default function GiftCardBuilder({ preselect }: { preselect?: { tourId?: string; amount?: number; design?: GiftDesign; nonce: number } }) {
  const [config, setConfig] = useState<GiftCardConfig>(DEFAULT_GIFT_CONFIG);
  const [tours, setTours] = useState<TourLite[]>([]);
  const [toursLoading, setToursLoading] = useState(true);
  const [tourSearch, setTourSearch] = useState("");

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [mode, setMode] = useState<Mode>("amount");
  const [preset, setPreset] = useState<number | null>(250);
  const [custom, setCustom] = useState("");
  const [tourId, setTourId] = useState<string | null>(null);
  const [travelers, setTravelers] = useState(1);
  const [design, setDesign] = useState<GiftDesign>("adventure");
  const [recipientName, setRecipientName] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [senderName, setSenderName] = useState("");
  const [senderEmail, setSenderEmail] = useState("");
  const [message, setMessage] = useState("");
  const [delivery, setDelivery] = useState<Delivery>("now");
  const [deliveryDate, setDeliveryDate] = useState("");

  const [touched, setTouched] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [purchased, setPurchased] = useState<Purchased | null>(null);
  const [copied, setCopied] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  // ── bootstrap: config, tours, signed-in user prefill ──
  useEffect(() => {
    giftFetch(api.endpoints.giftCards.config, { auth: false })
      .then((r) => r?.data && setConfig({ ...DEFAULT_GIFT_CONFIG, ...r.data }))
      .catch(() => {});
    fetch(`${api.baseURL}/tours?limit=50`)
      .then((r) => r.json())
      .then((d) => {
        const list = d?.data?.tours || d?.data || [];
        setTours(Array.isArray(list) ? list.filter((t: TourLite) => t?.price?.amount) : []);
      })
      .catch(() => {})
      .finally(() => setToursLoading(false));
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (token) {
      fetch(`${api.baseURL}/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          const u = d?.data?.user;
          if (u) {
            setSenderName((v) => v || u.name || "");
            setSenderEmail((v) => v || u.email || "");
          }
        })
        .catch(() => {});
    }
  }, []);

  // deep links (?tour=&amount=&design=) and "gift this" buttons from the page
  useEffect(() => {
    if (!preselect) return;
    if (preselect.design && GIFT_THEMES[preselect.design]) setDesign(preselect.design);
    if (preselect.tourId) {
      setMode("tour");
      setTourId(preselect.tourId);
      setStep(1);
    } else if (preselect.amount) {
      setMode("amount");
      if (config.presets.includes(preselect.amount)) {
        setPreset(preselect.amount);
        setCustom("");
      } else {
        setPreset(null);
        setCustom(String(preselect.amount));
      }
    }
  }, [preselect?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const tour = useMemo(() => tours.find((t) => t._id === tourId) || null, [tours, tourId]);

  const amount = useMemo(() => {
    if (mode === "tour") return tour?.price?.amount ? Math.round(tour.price.amount * travelers * 100) / 100 : 0;
    if (custom.trim() !== "") return Math.round(Number(custom) * 100) / 100 || 0;
    return preset || 0;
  }, [mode, tour, travelers, custom, preset]);

  const filteredTours = useMemo(() => {
    const q = tourSearch.trim().toLowerCase();
    return q ? tours.filter((t) => t.name?.toLowerCase().includes(q) || t.country?.name?.toLowerCase().includes(q)) : tours;
  }, [tours, tourSearch]);

  // ── validation ──
  const step1Error = useMemo(() => {
    if (mode === "tour") return tour ? null : "Choose the adventure you'd like to gift.";
    if (!amount) return "Choose or enter an amount.";
    if (amount < config.min) return `The minimum gift card is ${giftMoney(config.min)}.`;
    if (amount > config.max) return `The maximum gift card is ${giftMoney(config.max)}.`;
    return null;
  }, [mode, tour, amount, config]);

  const errors = useMemo(() => {
    const e: Record<string, string> = {};
    if (delivery !== "self") {
      if (!recipientName.trim()) e.recipientName = "Tell us who it's for.";
      if (!emailRx.test(recipientEmail.trim())) e.recipientEmail = "Enter a valid email address.";
    }
    if (!senderName.trim()) e.senderName = "Enter your name.";
    if (!emailRx.test(senderEmail.trim())) e.senderEmail = "Enter a valid email for your receipt.";
    if (delivery === "scheduled") {
      const min = toDateInput(new Date(Date.now() + 86400000));
      const max = toDateInput(new Date(Date.now() + 365 * 86400000));
      if (!deliveryDate) e.deliveryDate = "Pick a delivery date.";
      else if (deliveryDate < min || deliveryDate > max) e.deliveryDate = "Choose a date from tomorrow up to one year ahead.";
    }
    return e;
  }, [delivery, recipientName, recipientEmail, senderName, senderEmail, deliveryDate]);

  const scrollTop = () => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  const next = () => {
    setTouched(true);
    if (step === 1 && step1Error) return;
    if (step === 2 && Object.keys(errors).length) return;
    setTouched(false);
    setStep((s) => (Math.min(3, s + 1) as 1 | 2 | 3));
    scrollTop();
  };
  const back = () => {
    setStep((s) => (Math.max(1, s - 1) as 1 | 2 | 3));
    setPayError(null);
    scrollTop();
  };

  // ── payment ──
  const payloadRef = useRef<any>(null);
  payloadRef.current = {
    kind: mode === "tour" ? "tour" : "value",
    amount,
    tourId: tour?._id,
    travelers,
    design,
    message: message.trim(),
    sender: { name: senderName.trim(), email: senderEmail.trim() },
    recipient: { name: recipientName.trim(), email: recipientEmail.trim() },
    deliveryMode: delivery,
    deliveryDate: delivery === "scheduled" ? deliveryDate : undefined,
  };
  const orderRef = useRef<{ _id: string; accessToken: string; amount: number } | null>(null);

  const createOrder = useCallback(async (_data: any, actions: any) => {
    setPayError(null);
    const res = await giftFetch(api.endpoints.giftCards.checkout, { method: "POST", body: payloadRef.current });
    const g = res.data.giftCard;
    orderRef.current = { _id: g._id, accessToken: g.accessToken, amount: g.amount };
    return actions.order.create({
      intent: "CAPTURE",
      purchase_units: [{ description: "Nothing but Adventures gift card", amount: { currency_code: "USD", value: Number(g.amount).toFixed(2) } }],
    });
  }, []);

  const onApprove = useCallback(async (data: any) => {
    if (!data.orderID || !orderRef.current) return;
    setProcessing(true);
    try {
      const res = await giftFetch(api.endpoints.giftCards.capture(orderRef.current._id), {
        method: "POST",
        body: { orderId: data.orderID, token: orderRef.current.accessToken },
      });
      const g = res.data.giftCard;
      setPurchased({
        code: g.code,
        amount: g.amount,
        design: g.design,
        recipientName: g.recipientName,
        senderName: g.senderName,
        expiresAt: g.expiresAt,
        tourName: g.tour?.name,
        travelers: g.travelers,
        deliveryMode: g.deliveryMode,
        deliveryDate: g.deliveryDate,
        recipientEmail: g.recipientEmail,
        senderEmail: g.senderEmail,
        message: g.message,
      });
      scrollTop();
    } catch (err: any) {
      setPayError(err.message || "We couldn't complete your purchase. If you were charged, please contact support with your PayPal receipt.");
    } finally {
      setProcessing(false);
    }
  }, []);

  const reset = () => {
    setPurchased(null);
    setStep(1);
    setRecipientName("");
    setRecipientEmail("");
    setMessage("");
    setDelivery("now");
    setDeliveryDate("");
    orderRef.current = null;
    scrollTop();
  };

  const copyCode = async () => {
    if (!purchased) return;
    try {
      await navigator.clipboard.writeText(purchased.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  // ── success screen ──
  if (purchased) {
    const scheduled = purchased.deliveryMode === "scheduled" && purchased.deliveryDate && new Date(purchased.deliveryDate) > new Date();
    return (
      <div ref={topRef} className="scroll-mt-28">
        <style>{`@media print{body *{visibility:hidden}#gc-print,#gc-print *{visibility:visible}#gc-print{position:absolute;left:0;top:0;width:520px}}`}</style>
        <div className="grid lg:grid-cols-2 gap-8 lg:gap-14 items-center">
          <div id="gc-print">
            <GiftCardVisual design={purchased.design} amount={purchased.amount} code={purchased.code} recipientName={purchased.recipientName} senderName={purchased.senderName} tourName={purchased.tourName} travelers={purchased.travelers} expiresAt={purchased.expiresAt} />
          </div>
          <div>
            <div className="inline-flex items-center gap-2 bg-[#254B02]/10 text-[#254B02] rounded-full px-3.5 py-1.5 text-[13px] font-medium mb-4">
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 13l4 4L19 7" /></svg>
              Payment confirmed
            </div>
            <h3 className="text-[32px] md:text-[40px] leading-[1.1] font-normal text-[#1A1A1A]">
              Your gift is <span className="font-gochi text-[#254B02]">on its way</span>
            </h3>
            <p className="mt-4 text-[16px] font-light text-[#3F3F42] leading-relaxed">
              {purchased.deliveryMode === "self"
                ? `We've emailed the gift card to ${purchased.senderEmail}. Print it or forward it whenever you're ready.`
                : scheduled
                ? `We'll email it to ${purchased.recipientName} (${purchased.recipientEmail}) on ${new Date(purchased.deliveryDate!).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}. A receipt is on its way to ${purchased.senderEmail}.`
                : `We've emailed it to ${purchased.recipientName} (${purchased.recipientEmail}) and sent a receipt to ${purchased.senderEmail}. You'll hear from us when it's redeemed.`}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button onClick={copyCode} className="h-[44px] px-5 rounded-full bg-[#1A1A1A] hover:bg-black text-white text-[14px] transition">
                {copied ? "Code copied" : "Copy code"}
              </button>
              <button onClick={() => window.print()} className="h-[44px] px-5 rounded-full border border-[#1A1A1A]/20 text-[#1A1A1A] text-[14px] hover:bg-[#1A1A1A]/5 transition">
                Print card
              </button>
              <button onClick={reset} className="h-[44px] px-5 rounded-full border border-[#1A1A1A]/20 text-[#1A1A1A] text-[14px] hover:bg-[#1A1A1A]/5 transition">
                Send another
              </button>
            </div>
            <Link href="/gift-cards/my" className="inline-block mt-6 text-[14px] text-[#254B02] underline underline-offset-4">
              View all my gift cards
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const steps = ["Choose", "Personalise", "Review & pay"];
  const showErr = touched;

  return (
    <div ref={topRef} className="scroll-mt-28">
      {/* stepper */}
      <ol className="flex items-center gap-2 sm:gap-3 mb-8 md:mb-10" aria-label="Progress">
        {steps.map((label, i) => {
          const n = i + 1;
          const active = step === n;
          const done = step > n;
          return (
            <li key={label} className="flex items-center gap-2 sm:gap-3 flex-1 last:flex-none">
              <span className={`w-7 h-7 rounded-full flex items-center justify-center text-[13px] shrink-0 transition ${done || active ? "bg-[#1A1A1A] text-white" : "bg-[#1A1A1A]/8 text-[#1A1A1A]/50"}`} style={{ backgroundColor: done || active ? undefined : "rgba(26,26,26,0.08)" }} aria-current={active ? "step" : undefined}>
                {done ? (
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 13l4 4L19 7" /></svg>
                ) : (
                  n
                )}
              </span>
              <span className={`text-[13.5px] sm:text-[15px] whitespace-nowrap ${active ? "text-[#1A1A1A] font-medium" : "text-[#1A1A1A]/50 font-light"}`}>{label}</span>
              {n < 3 && <span className="h-px flex-1 bg-[#1A1A1A]/12 hidden sm:block" />}
            </li>
          );
        })}
      </ol>

      <div className="grid lg:grid-cols-[1fr_440px] gap-8 lg:gap-12 items-start">
        {/* LEFT: form */}
        <div className="order-2 lg:order-1">
          {step === 1 && (
            <div>
              <div role="tablist" className="inline-flex p-1 rounded-full bg-[rgba(244,236,217,0.5)] mb-7">
                {(["amount", "tour"] as Mode[]).map((m) => (
                  <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={`px-5 h-[40px] rounded-full text-[14px] transition ${mode === m ? "bg-[#1A1A1A] text-white" : "text-[#1A1A1A]/70 hover:text-[#1A1A1A]"}`}>
                    {m === "amount" ? "Choose an amount" : "Gift a specific adventure"}
                  </button>
                ))}
              </div>

              {mode === "amount" ? (
                <div>
                  <p className="text-[15px] font-light text-[#3F3F42] mb-4">Pick a value. They can spend it on any adventure, and whatever's left stays on the card.</p>
                  <div className="flex flex-wrap gap-2.5">
                    {config.presets.map((p) => {
                      const on = preset === p && custom.trim() === "";
                      return (
                        <button key={p} onClick={() => { setPreset(p); setCustom(""); }} aria-pressed={on} className={`h-[52px] min-w-[96px] px-5 rounded-[12px] border text-[17px] transition ${on ? "bg-[#1A1A1A] text-white border-[#1A1A1A]" : "bg-white border-[#E5E7EB] text-[#1A1A1A] hover:border-[#1A1A1A]/40"}`}>
                          {giftMoney(p)}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-5 max-w-[260px]">
                    <label htmlFor="gc-custom" className={labelCls}>Or enter your own amount</label>
                    <div className="relative">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[#3F3F42]">$</span>
                      <input id="gc-custom" inputMode="decimal" type="number" min={config.min} max={config.max} step="1" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder={`${config.min} – ${config.max}`} className={`${inputCls} pl-8`} />
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <p className="text-[15px] font-light text-[#3F3F42] mb-4">They'll be able to book this adventure on any departure. The card covers the listed price per traveller.</p>
                  <label htmlFor="gc-tour-search" className="sr-only">Search adventures</label>
                  <input id="gc-tour-search" value={tourSearch} onChange={(e) => setTourSearch(e.target.value)} placeholder="Search by adventure or country" className={`${inputCls} mb-4`} />
                  {toursLoading ? (
                    <div className="grid sm:grid-cols-2 gap-3">
                      {[0, 1, 2, 3].map((i) => <div key={i} className="h-[92px] rounded-[12px] bg-[#1A1A1A]/5 animate-pulse" />)}
                    </div>
                  ) : filteredTours.length === 0 ? (
                    <p className="text-[14px] text-[#3F3F42] py-6">No adventures found. Try a different search.</p>
                  ) : (
                    <div className="grid sm:grid-cols-2 gap-3 max-h-[460px] overflow-y-auto pr-1">
                      {filteredTours.map((t) => {
                        const on = t._id === tourId;
                        return (
                          <button key={t._id} onClick={() => setTourId(t._id)} aria-pressed={on} className={`flex gap-3 text-left p-2.5 rounded-[12px] border transition ${on ? "border-[#254B02] bg-[#254B02]/5 ring-1 ring-[#254B02]" : "border-[#E5E7EB] bg-white hover:border-[#1A1A1A]/30"}`}>
                            <img src={tourImage(t)} alt="" className="w-[72px] h-[72px] rounded-[8px] object-cover shrink-0" />
                            <span className="min-w-0 flex flex-col justify-center">
                              <span className="text-[14.5px] text-[#1A1A1A] leading-snug line-clamp-2">{t.name}</span>
                              <span className="text-[12.5px] text-[#3F3F42]/80 mt-0.5">
                                {[t.country?.name, t.duration?.days ? `${t.duration.days} days` : null].filter(Boolean).join(" · ")}
                              </span>
                              <span className="text-[13.5px] text-[#254B02] mt-0.5">{giftMoney(t.price?.amount || 0)} <span className="text-[#3F3F42]/60">per traveller</span></span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {tour && (
                    <div className="mt-5 flex items-center gap-4">
                      <span className="text-[14px] text-[#1A1A1A]">Travellers</span>
                      <div className="inline-flex items-center rounded-full border border-[#E5E7EB] bg-white">
                        <button aria-label="Fewer travellers" onClick={() => setTravelers((n) => Math.max(1, n - 1))} className="w-10 h-10 text-[18px] text-[#1A1A1A] disabled:opacity-30" disabled={travelers <= 1}>−</button>
                        <span className="w-8 text-center text-[15px]" aria-live="polite">{travelers}</span>
                        <button aria-label="More travellers" onClick={() => setTravelers((n) => Math.min(config.maxTravelers, n + 1))} className="w-10 h-10 text-[18px] text-[#1A1A1A] disabled:opacity-30" disabled={travelers >= config.maxTravelers}>+</button>
                      </div>
                      <span className="text-[14px] text-[#3F3F42]">= {giftMoney(amount)}</span>
                    </div>
                  )}
                </div>
              )}
              {showErr && step1Error && <p className={errCls} role="alert">{step1Error}</p>}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-8">
              <div>
                <div className={labelCls}>Choose a design</div>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2.5" role="radiogroup" aria-label="Card design">
                  {GIFT_DESIGN_ORDER.map((d) => {
                    const t = GIFT_THEMES[d];
                    const on = d === design;
                    return (
                      <button key={d} role="radio" aria-checked={on} onClick={() => setDesign(d)} title={t.blurb} className="group text-center">
                        <span className={`block aspect-[1.3/1] rounded-[10px] transition ${on ? "ring-2 ring-offset-2 ring-[#1A1A1A]" : "group-hover:scale-[1.04]"}`} style={{ background: `linear-gradient(135deg, ${t.from}, ${t.to})`, boxShadow: d === "wedding" ? "inset 0 0 0 1px rgba(0,0,0,0.08)" : undefined }} />
                        <span className={`block mt-1.5 text-[11.5px] ${on ? "text-[#1A1A1A] font-medium" : "text-[#3F3F42]/80"}`}>{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className={labelCls}>How should we deliver it?</div>
                <div className="grid sm:grid-cols-3 gap-2.5" role="radiogroup" aria-label="Delivery method">
                  {([
                    ["now", "Send now", "Emailed to them instantly"],
                    ["scheduled", "Schedule", "Delivered on a date you choose"],
                    ["self", "Give in person", "Sent to you to print or forward"],
                  ] as [Delivery, string, string][]).map(([k, t, s]) => (
                    <button key={k} role="radio" aria-checked={delivery === k} onClick={() => setDelivery(k)} className={`text-left p-3.5 rounded-[12px] border transition ${delivery === k ? "border-[#254B02] bg-[#254B02]/5 ring-1 ring-[#254B02]" : "border-[#E5E7EB] bg-white hover:border-[#1A1A1A]/30"}`}>
                      <span className="block text-[14.5px] text-[#1A1A1A]">{t}</span>
                      <span className="block text-[12.5px] text-[#3F3F42]/75 mt-0.5">{s}</span>
                    </button>
                  ))}
                </div>
                {delivery === "scheduled" && (
                  <div className="mt-4 max-w-[260px]">
                    <label htmlFor="gc-date" className={labelCls}>Delivery date</label>
                    <input id="gc-date" type="date" value={deliveryDate} min={toDateInput(new Date(Date.now() + 86400000))} max={toDateInput(new Date(Date.now() + 365 * 86400000))} onChange={(e) => setDeliveryDate(e.target.value)} className={inputCls} />
                    {showErr && errors.deliveryDate && <p className={errCls} role="alert">{errors.deliveryDate}</p>}
                    <p className="mt-1.5 text-[12px] text-[#3F3F42]/70">It lands in their inbox on the morning of that day.</p>
                  </div>
                )}
              </div>

              {delivery !== "self" && (
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="gc-rname" className={labelCls}>Recipient's name</label>
                    <input id="gc-rname" value={recipientName} onChange={(e) => setRecipientName(e.target.value)} className={inputCls} autoComplete="off" />
                    {showErr && errors.recipientName && <p className={errCls} role="alert">{errors.recipientName}</p>}
                  </div>
                  <div>
                    <label htmlFor="gc-remail" className={labelCls}>Recipient's email</label>
                    <input id="gc-remail" type="email" value={recipientEmail} onChange={(e) => setRecipientEmail(e.target.value)} className={inputCls} autoComplete="off" />
                    {showErr && errors.recipientEmail && <p className={errCls} role="alert">{errors.recipientEmail}</p>}
                  </div>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="gc-sname" className={labelCls}>Your name</label>
                  <input id="gc-sname" value={senderName} onChange={(e) => setSenderName(e.target.value)} className={inputCls} autoComplete="name" />
                  {showErr && errors.senderName && <p className={errCls} role="alert">{errors.senderName}</p>}
                </div>
                <div>
                  <label htmlFor="gc-semail" className={labelCls}>Your email (for the receipt)</label>
                  <input id="gc-semail" type="email" value={senderEmail} onChange={(e) => setSenderEmail(e.target.value)} className={inputCls} autoComplete="email" />
                  {showErr && errors.senderEmail && <p className={errCls} role="alert">{errors.senderEmail}</p>}
                </div>
              </div>

              {delivery !== "self" && (
                <div>
                  <div className="flex items-baseline justify-between">
                    <label htmlFor="gc-msg" className={labelCls}>Your message <span className="font-light text-[#3F3F42]/60">(optional)</span></label>
                    <span className="text-[12px] text-[#3F3F42]/60">{message.length}/600</span>
                  </div>
                  <textarea id="gc-msg" rows={4} maxLength={600} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Happy birthday! Can't wait to hear about where you go." className="w-full px-4 py-3 rounded-[10px] bg-white border border-[#E5E7EB] text-[15px] text-[#1A1A1A] placeholder:text-[#B5B9B1] focus:outline-none focus:border-[#254B02] focus:ring-2 focus:ring-[#254B02]/15 transition resize-none" />
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div>
              <h3 className="text-[22px] font-normal text-[#1A1A1A] mb-4">Review your gift</h3>
              <dl className="rounded-[14px] bg-[rgba(244,236,217,0.35)] divide-y divide-[#1A1A1A]/8 text-[14.5px]">
                {[
                  ["Gift", mode === "tour" ? `${tour?.name} · ${travelers} traveller${travelers > 1 ? "s" : ""}` : "Gift card, any adventure"],
                  ["Value", giftMoney(amount)],
                  delivery === "self" ? ["Delivery", `Sent to you (${senderEmail})`] : ["For", `${recipientName} (${recipientEmail})`],
                  ...(delivery !== "self" ? [["Delivery", delivery === "scheduled" ? `Scheduled for ${new Date(deliveryDate + "T12:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}` : "Instantly by email"]] : []),
                  ["From", `${senderName} (${senderEmail})`],
                  ["Valid for", `${config.validityMonths} months from purchase`],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-6 px-4 py-3">
                    <dt className="text-[#3F3F42]/75">{k}</dt>
                    <dd className="text-right text-[#1A1A1A]">{v}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-6 px-4 py-4">
                  <dt className="text-[16px] text-[#1A1A1A]">Total</dt>
                  <dd className="text-[24px] text-[#254B02]">{giftMoney(amount, "USD", 2)}</dd>
                </div>
              </dl>

              {message.trim() && delivery !== "self" && (
                <blockquote className="mt-4 rounded-[12px] border-l-4 border-[#254B02] bg-white px-4 py-3 text-[14px] italic text-[#3F3F42]">"{message.trim()}"</blockquote>
              )}

              {payError && (
                <div className="mt-5 rounded-[10px] bg-red-50 border border-red-200 text-red-700 text-[13.5px] px-4 py-3" role="alert">{payError}</div>
              )}

              <div className="mt-6">
                {processing ? (
                  <div className="flex items-center gap-3 py-6 text-[#1A1A1A]">
                    <span className="w-5 h-5 border-2 border-[#1A1A1A] border-t-transparent rounded-full animate-spin" />
                    Confirming your payment, please don't close this window...
                  </div>
                ) : (
                  <PayPalScriptProvider options={{ clientId: PAYPAL_CLIENT_ID, currency: "USD", intent: "capture" }}>
                    <PayPalButtons
                      style={{ layout: "vertical", shape: "pill", color: "gold" }}
                      forceReRender={[amount, delivery]}
                      createOrder={createOrder}
                      onApprove={onApprove}
                      onCancel={() => setPayError("Payment was cancelled. You haven't been charged.")}
                      onError={(err: any) => setPayError(err?.message && !/Detected popup close/i.test(err.message) ? err.message : "Payment could not be started. Please try again.")}
                    />
                  </PayPalScriptProvider>
                )}
                <p className="mt-3 text-[12.5px] text-[#3F3F42]/70">Secure payment with PayPal. Gift cards are non-refundable once redeemed; unused cards can be refunded by our support team.</p>
              </div>
            </div>
          )}

          {/* nav */}
          <div className="mt-9 flex items-center gap-3">
            {step > 1 && !processing && (
              <button onClick={back} className="h-[48px] px-6 rounded-full border border-[#1A1A1A]/20 text-[#1A1A1A] text-[15px] hover:bg-[#1A1A1A]/5 transition">Back</button>
            )}
            {step < 3 && (
              <div className="flex items-center gap-[3px] group">
                <button onClick={next} className="relative h-[48px] px-7 rounded-full bg-[#1A1A1A] group-hover:bg-black text-white text-[15px] font-light transition overflow-hidden">
                  {step === 1 ? "Continue" : "Review order"}
                  <span className="absolute inset-[2px] rounded-full border border-white/20 pointer-events-none" />
                </button>
                <button onClick={next} aria-label="Continue" className="relative w-[48px] h-[48px] rounded-full bg-[#1A1A1A] group-hover:bg-black text-white flex items-center justify-center transition">
                  <svg className="w-3 h-3 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" viewBox="0 0 14 14" fill="none"><path d="M1 13L13 1M13 1H3M13 1V11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: live preview */}
        <div className="order-1 lg:order-2 lg:sticky lg:top-28">
          <GiftCardVisual design={design} amount={amount || undefined} recipientName={delivery !== "self" ? recipientName.trim() || undefined : undefined} senderName={senderName.trim() || undefined} tourName={mode === "tour" ? tour?.name : undefined} travelers={mode === "tour" ? travelers : undefined} masked />
          <p className="mt-3 text-[12.5px] text-center text-[#3F3F42]/70">{GIFT_THEMES[design].blurb}. Preview only; your code is created after payment.</p>
        </div>
      </div>
    </div>
  );
}
