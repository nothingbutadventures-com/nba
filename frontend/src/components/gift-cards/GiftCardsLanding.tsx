"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import GiftCardBuilder from "./GiftCardBuilder";
import GiftCardVisual from "./GiftCardVisual";
import { DEFAULT_GIFT_CONFIG, GIFT_DESIGN_ORDER, GIFT_THEMES, GiftCardConfig, GiftDesign, giftFetch, giftMoney } from "@/lib/giftCards";

const HERO_IMG = "https://images.unsplash.com/photo-1501555088652-021faa106b9b?q=80&w=2400&auto=format&fit=crop";

const ArrowBtn = ({ href, label, onClick, dark = true }: { href?: string; label: string; onClick?: () => void; dark?: boolean }) => {
  const cls = `relative inline-flex items-center justify-center h-[48px] px-7 rounded-full text-[15px] font-light transition overflow-hidden ${dark ? "bg-[#1A1A1A] group-hover:bg-black text-white" : "bg-white group-hover:bg-[#f4ecd9] text-[#1A1A1A]"}`;
  const circ = `relative w-[48px] h-[48px] rounded-full inline-flex items-center justify-center transition shrink-0 ${dark ? "bg-[#1A1A1A] group-hover:bg-black text-white" : "bg-white group-hover:bg-[#f4ecd9] text-[#1A1A1A]"}`;
  const inner = (
    <>
      <span className="relative z-10">{label}</span>
      <span className={`absolute inset-[2px] rounded-full border pointer-events-none ${dark ? "border-white/20" : "border-black/10"}`} />
    </>
  );
  const arrow = <svg className="w-3 h-3 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" viewBox="0 0 14 14" fill="none"><path d="M1 13L13 1M13 1H3M13 1V11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
  return (
    <div className="flex items-center gap-[3px] group w-fit">
      {href ? <Link href={href} className={cls}>{inner}</Link> : <button type="button" onClick={onClick} className={cls}>{inner}</button>}
      {href ? <Link href={href} aria-label={label} className={circ}>{arrow}</Link> : <button type="button" onClick={onClick} aria-label={label} className={circ}>{arrow}</button>}
    </div>
  );
};

const FAQS = (months: number) => [
  { q: "How long is a gift card valid?", a: `Every gift card is valid for ${months} months from the date of purchase. We email a reminder to the card holder 30 days before it expires if there's still a balance.` },
  { q: "How does the recipient redeem it?", a: "They'll receive an email with their unique code. At checkout for any eligible adventure, they enter the code on the payment page and the value is applied instantly. They can also check their balance any time on our redeem page." },
  { q: "What's the difference between an amount card and an adventure card?", a: "An amount card is worth a fixed value and can be used on any adventure. An adventure card is tied to one specific trip: its value matches the listed price for the travellers you choose, and it can only be used on that adventure (any departure date)." },
  { q: "What if the trip costs more than the card?", a: "No problem. The card covers part of the total and the rest is paid with PayPal at checkout. You can also apply more than one gift card to the same booking." },
  { q: "What if the trip costs less than the card?", a: "Whatever isn't used stays on the card as balance, ready for the next adventure, until the card expires." },
  { q: "Can I use a gift card with other discounts?", a: "Gift cards are a form of payment, not a discount, so they work alongside offers and discounts that are already applied to a trip's price." },
  { q: "Can I schedule delivery for a birthday or anniversary?", a: "Yes. Choose a date up to a year ahead and we'll email the card on the morning of that day. Prefer to hand it over in person? Choose 'Give in person' and we'll send the card to you to print or forward." },
  { q: "Can I get a refund?", a: "Once any part of a gift card has been redeemed it is non-refundable. If a card hasn't been used, contact our support team and we'll refund the original payment." },
  { q: "The recipient lost their code. What now?", a: "Open your gift cards page while signed in and re-send the email, or contact us with the buyer's details and we'll help." },
];

interface TourLite { _id: string; name: string; price?: { amount?: number }; country?: { name?: string }; duration?: { days?: number }; images?: any[]; descriptionImage?: string }
const tourImage = (t: TourLite) => {
  const p: any = t.images?.find((i: any) => i?.isPrimary) || t.images?.[0];
  return t.descriptionImage || (typeof p === "string" ? p : p?.url) || "/mountain_hikers.png";
};

export default function GiftCardsLanding() {
  const [config, setConfig] = useState<GiftCardConfig>(DEFAULT_GIFT_CONFIG);
  const [popular, setPopular] = useState<TourLite[]>([]);
  const [heroDesign, setHeroDesign] = useState<GiftDesign>("adventure");
  const [preselect, setPreselect] = useState<{ tourId?: string; amount?: number; design?: GiftDesign; nonce: number } | undefined>();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const scrollToBuilder = () => document.getElementById("builder")?.scrollIntoView({ behavior: "smooth", block: "start" });

  useEffect(() => {
    giftFetch(api.endpoints.giftCards.config, { auth: false }).then((r) => r?.data && setConfig({ ...DEFAULT_GIFT_CONFIG, ...r.data })).catch(() => {});
    fetch(`${api.baseURL}/tours?limit=4`).then((r) => r.json()).then((d) => {
      const list = d?.data?.tours || d?.data || [];
      setPopular(Array.isArray(list) ? list.filter((t: TourLite) => t?.price?.amount).slice(0, 4) : []);
    }).catch(() => {});

    const q = new URLSearchParams(window.location.search);
    const tour = q.get("tour") || undefined;
    const amt = Number(q.get("amount")) || undefined;
    const design = q.get("design") as GiftDesign | null;
    if (tour || amt || design) {
      setPreselect({ tourId: tour, amount: amt, design: design && GIFT_THEMES[design] ? design : undefined, nonce: 1 });
      setTimeout(scrollToBuilder, 400);
    }
  }, []);

  useEffect(() => {
    const id = setInterval(() => setHeroDesign((d) => GIFT_DESIGN_ORDER[(GIFT_DESIGN_ORDER.indexOf(d) + 1) % 4]), 3800);
    return () => clearInterval(id);
  }, []);

  const pickTour = (id: string) => {
    setPreselect({ tourId: id, nonce: Date.now() });
    setTimeout(scrollToBuilder, 50);
  };
  const pickDesign = (d: GiftDesign) => {
    setPreselect((p) => ({ ...p, design: d, nonce: Date.now() }));
    setTimeout(scrollToBuilder, 50);
  };

  return (
    <main className="w-full font-outfit text-[#1A1A1A]">
      {/* HERO */}
      <section className="relative w-full overflow-hidden bg-[#242239]">
        <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${HERO_IMG})` }} />
        <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/45 to-black/10" />
        <div className="relative max-w-[1280px] mx-auto px-5 sm:px-8 xl:px-[47px] pt-[120px] pb-[72px] md:pt-[170px] md:pb-[110px] grid lg:grid-cols-[1.1fr_0.9fr] gap-12 items-center">
          <div>
            <div className="inline-flex bg-white/15 backdrop-blur-xl text-white rounded-full px-4 py-1.5 text-[13px] mb-6">Gift cards</div>
            <h1 className="text-white text-[44px] md:text-[64px] leading-[1.04] font-normal">
              Give the gift of
              <span className="block font-gochi text-[54px] md:text-[82px] leading-[1.0] mt-1">adventure.</span>
            </h1>
            <p className="mt-6 max-w-[520px] text-white/85 text-[17px] md:text-[19px] font-light leading-relaxed">
              Skip the things they'll never use. Send a gift card for an amount, or gift a specific adventure led by local guides, delivered instantly or on the perfect day.
            </p>
            <div className="mt-9">
              <ArrowBtn label="Create a gift card" onClick={scrollToBuilder} dark={false} />
            </div>
            <div className="mt-10 flex flex-wrap gap-2.5">
              {["Instant delivery", `Valid ${config.validityMonths} months`, "Redeem on any trip"].map((t) => (
                <span key={t} className="inline-flex items-center gap-2 bg-white/[0.12] backdrop-blur-xl px-[18px] py-[8.5px] rounded-full text-white text-[14.5px]">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 13l4 4L19 7" /></svg>
                  {t}
                </span>
              ))}
            </div>
          </div>
          <div className="relative hidden lg:block">
            <div className="absolute -top-4 right-10 w-[78%] opacity-60 rotate-[7deg]"><GiftCardVisual design="birthday" amount={500} masked /></div>
            <div className="relative w-[88%] -rotate-[4deg] transition-all duration-700 ml-auto mt-14"><GiftCardVisual design={heroDesign} amount={250} recipientName="Alex" senderName="Sam" masked /></div>
          </div>
        </div>
      </section>

      <div className="w-full max-w-[1280px] mx-auto px-5 sm:px-6 md:px-8 xl:px-[35px]">
        {/* HOW IT WORKS */}
        <section className="py-16 md:py-24">
          <div className="max-w-[640px]">
            <div className="inline-flex bg-[rgba(26,26,26,0.05)] text-[rgba(26,26,26,0.55)] rounded-full px-4 py-1 text-[13px] font-medium mb-4">How it works</div>
            <h2 className="text-[34px] md:text-[48px] leading-[1.1] font-normal">Three steps to a <span className="font-gochi text-[#254B02]">memorable</span> gift</h2>
          </div>
          <div className="mt-10 grid md:grid-cols-3 gap-4 md:gap-6">
            {[
              ["01", "Choose the gift", "Pick an amount they can spend on any adventure, or gift one specific trip for however many travellers you like."],
              ["02", "Make it personal", "Choose a design, add a heartfelt message, and send it now or schedule it for a birthday, wedding or anniversary."],
              ["03", "They book their adventure", "They enter their code at checkout. Anything left on the card stays there for next time."],
            ].map(([n, t, d]) => (
              <div key={n} className="rounded-[16px] bg-[rgba(244,236,217,0.28)] p-7 md:p-8">
                <div className="font-gochi text-[#254B02] text-[40px] leading-none">{n}</div>
                <h3 className="mt-5 text-[22px] font-normal">{t}</h3>
                <p className="mt-2 text-[15.5px] font-light text-[#3F3F42] leading-relaxed">{d}</p>
              </div>
            ))}
          </div>
        </section>

        {/* BUILDER */}
        <section id="builder" className="scroll-mt-24 rounded-[16px] md:rounded-[20px] bg-[rgba(244,236,217,0.2)] p-5 sm:p-8 md:p-12 mb-16 md:mb-24">
          <div className="mb-8 md:mb-10">
            <h2 className="text-[30px] md:text-[44px] leading-[1.1] font-normal">Create your <span className="font-gochi text-[#254B02]">gift card</span></h2>
          </div>
          <GiftCardBuilder preselect={preselect} />
        </section>

        {/* OCCASIONS */}
        <section className="pb-16 md:pb-24">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8">
            <h2 className="text-[32px] md:text-[44px] leading-[1.1] font-normal max-w-[560px]">A design for <span className="font-gochi text-[#254B02]">every occasion</span></h2>
            <p className="text-[15.5px] font-light text-[#3F3F42] max-w-[360px]">Tap a design to start your card with it.</p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {GIFT_DESIGN_ORDER.slice(0, 7).map((d) => (
              <button key={d} onClick={() => pickDesign(d)} className="group text-left">
                <div className="transition-transform duration-300 group-hover:-translate-y-1"><GiftCardVisual design={d} amount={250} masked /></div>
                <div className="mt-3 text-[15px]">{GIFT_THEMES[d].label}</div>
                <div className="text-[13px] font-light text-[#3F3F42]/80">{GIFT_THEMES[d].blurb}</div>
              </button>
            ))}
          </div>
        </section>

        {/* POPULAR ADVENTURES */}
        {popular.length > 0 && (
          <section className="pb-16 md:pb-24">
            <div className="flex items-end justify-between gap-4 mb-8">
              <h2 className="text-[32px] md:text-[44px] leading-[1.1] font-normal">Popular adventures <span className="font-gochi text-[#254B02]">to gift</span></h2>
              <Link href="/trips" className="hidden sm:block text-[14.5px] underline underline-offset-4 text-[#1A1A1A]">Browse all trips</Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5">
              {popular.map((t) => (
                <div key={t._id} className="rounded-[14px] overflow-hidden bg-white border border-[#E5E7EB] flex flex-col">
                  <div className="aspect-[4/3] overflow-hidden bg-[#F4F4F4]"><img src={tourImage(t)} alt={t.name} className="w-full h-full object-cover transition-transform duration-500 hover:scale-105" /></div>
                  <div className="p-4 flex flex-col flex-1">
                    <div className="text-[12.5px] text-[#3F3F42]/70">{[t.country?.name, t.duration?.days ? `${t.duration.days} days` : null].filter(Boolean).join(" · ")}</div>
                    <h3 className="mt-1 text-[17px] leading-snug font-normal line-clamp-2">{t.name}</h3>
                    <div className="mt-auto pt-4 flex items-center justify-between">
                      <span className="text-[15px] text-[#254B02]">{giftMoney(t.price?.amount || 0)}</span>
                      <button onClick={() => pickTour(t._id)} className="h-[36px] px-4 rounded-full bg-[#1A1A1A] hover:bg-black text-white text-[13px] transition">Gift this</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ALREADY HAVE ONE */}
        <section className="pb-16 md:pb-24">
          <div className="rounded-[16px] bg-[#1A1A1A] text-white px-6 py-9 md:px-12 md:py-12 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div>
              <h2 className="text-[26px] md:text-[34px] leading-[1.15] font-normal">Already have a <span className="font-gochi text-[#cfe3b0]">gift card?</span></h2>
              <p className="mt-2 text-white/75 font-light max-w-[520px]">Check your balance, then choose your adventure. Enter your code on the payment page to apply it.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/gift-cards/redeem" className="h-[46px] px-6 rounded-full bg-white text-[#1A1A1A] hover:bg-[#f4ecd9] text-[14.5px] inline-flex items-center transition">Check balance</Link>
              <Link href="/trips" className="h-[46px] px-6 rounded-full border border-white/30 text-white hover:bg-white/10 text-[14.5px] inline-flex items-center transition">Book an adventure</Link>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="pb-16 md:pb-24 grid lg:grid-cols-[320px_1fr] gap-8 lg:gap-14">
          <div>
            <div className="inline-flex bg-[rgba(26,26,26,0.05)] text-[rgba(26,26,26,0.55)] rounded-full px-4 py-1 text-[13px] font-medium mb-4">FAQ</div>
            <h2 className="text-[32px] md:text-[42px] leading-[1.1] font-normal">Gift card <span className="font-gochi text-[#254B02]">questions</span></h2>
          </div>
          <div className="flex flex-col gap-1.5">
            {FAQS(config.validityMonths).map((f, i) => {
              const open = openFaq === i;
              return (
                <div key={f.q} className="bg-[rgba(181,185,177,0.12)] hover:bg-[rgba(181,185,177,0.18)] transition rounded-[10px]">
                  <button onClick={() => setOpenFaq(open ? null : i)} aria-expanded={open} className="w-full flex items-center justify-between gap-4 text-left px-5 py-4">
                    <span className="text-[16px] text-[#1A1A1A]">{f.q}</span>
                    <svg className={`w-4 h-4 shrink-0 transition-transform duration-300 ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" /></svg>
                  </button>
                  {open && <p className="px-5 pb-4 pt-1 text-[15px] font-light text-[#3F3F42] leading-relaxed border-t border-black/5 mx-5 -mt-px">{f.a}</p>}
                </div>
              );
            })}
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="pb-20 md:pb-28">
          <div className="rounded-[16px] md:rounded-[20px] bg-[rgba(244,236,217,0.4)] px-6 py-12 md:py-20 text-center">
            <h2 className="text-[32px] md:text-[52px] leading-[1.1] font-normal">Someone you love is <span className="font-gochi text-[#254B02]">overdue</span> an adventure</h2>
            <p className="mt-4 text-[16px] md:text-[18px] font-light text-[#3F3F42] max-w-[520px] mx-auto">It takes two minutes. They'll remember it for years.</p>
            <div className="mt-8 flex justify-center"><ArrowBtn label="Send a gift card" onClick={scrollToBuilder} /></div>
          </div>
        </section>
      </div>
    </main>
  );
}
