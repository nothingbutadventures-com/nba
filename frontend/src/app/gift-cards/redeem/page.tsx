"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import GiftCardVisual from "@/components/gift-cards/GiftCardVisual";
import { giftFetch, giftMoney, PublicGiftCard, STATUS_LABEL } from "@/lib/giftCards";

export default function RedeemGiftCardPage() {
  const [code, setCode] = useState("");
  const [card, setCard] = useState<PublicGiftCard | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const lookup = async (value: string) => {
    const c = value.trim();
    if (!c) return;
    setLoading(true);
    setError(null);
    setCard(null);
    try {
      const res = await giftFetch(api.endpoints.giftCards.check(c), { auth: false });
      setCard(res.data.giftCard);
      if (res.data.giftCard.status === "active") {
        try { sessionStorage.setItem("giftCardCode", res.data.giftCard.code); } catch {}
      }
    } catch (e: any) {
      setError(e.message || "We couldn't find a gift card with that code.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("code");
    if (q) {
      setCode(q);
      lookup(q);
    }
  }, []);

  const copy = async () => {
    if (!card?.code) return;
    try { await navigator.clipboard.writeText(card.code); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {}
  };

  const usable = card?.status === "active";
  const tourHref = card?.tour?.slug && card.tour.tourCode ? `/trips/${card.tour.slug}/${card.tour.tourCode}` : "/trips";

  return (
    <main className="w-full font-outfit text-[#1A1A1A] pt-[110px] md:pt-[150px] pb-20">
      <div className="max-w-[1100px] mx-auto px-5 sm:px-8">
        <div className="max-w-[620px]">
          <div className="inline-flex bg-[rgba(26,26,26,0.05)] text-[rgba(26,26,26,0.55)] rounded-full px-4 py-1 text-[13px] font-medium mb-4">Gift card</div>
          <h1 className="text-[38px] md:text-[56px] leading-[1.05] font-normal">Redeem your <span className="font-gochi text-[#254B02]">gift</span></h1>
          <p className="mt-4 text-[16.5px] font-light text-[#3F3F42]">Enter the code from your email to check your balance and start planning your adventure.</p>
        </div>

        <form onSubmit={(e) => { e.preventDefault(); lookup(code); }} className="mt-8 flex flex-col sm:flex-row gap-3 max-w-[620px]">
          <label htmlFor="code" className="sr-only">Gift card code</label>
          <input id="code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="NBA-XXXX-XXXX-XXXX" autoComplete="off" className="flex-1 h-[52px] px-5 rounded-[12px] bg-white border border-[#E5E7EB] font-mono tracking-[0.12em] text-[16px] focus:outline-none focus:border-[#254B02] focus:ring-2 focus:ring-[#254B02]/15" />
          <button type="submit" disabled={loading || !code.trim()} className="h-[52px] px-8 rounded-full bg-[#1A1A1A] hover:bg-black text-white text-[15px] disabled:opacity-50 transition">{loading ? "Checking..." : "Check balance"}</button>
        </form>
        {error && <p className="mt-4 text-[14px] text-[#b91c1c]" role="alert">{error}</p>}

        {card && (
          <div className="mt-12 grid lg:grid-cols-2 gap-10 lg:gap-14 items-start">
            <GiftCardVisual design={card.design} amount={card.amount} code={card.code} recipientName={card.recipientName} senderName={card.senderName} tourName={card.tour?.name} travelers={card.travelers} expiresAt={card.expiresAt} />
            <div>
              <div className="flex items-center gap-3">
                <span className={`inline-flex rounded-full px-3 py-1 text-[12.5px] font-medium ${usable ? "bg-[#254B02]/10 text-[#254B02]" : "bg-[#b91c1c]/10 text-[#b91c1c]"}`}>{STATUS_LABEL[card.status] || card.status}</span>
                {card.expiresAt && <span className="text-[13.5px] text-[#3F3F42]/80">{card.status === "expired" ? "Expired" : "Valid until"} {new Date(card.expiresAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</span>}
              </div>
              <div className="mt-5">
                <div className="text-[13px] text-[#3F3F42]/70">Remaining balance</div>
                <div className="text-[48px] font-light leading-none text-[#1A1A1A]">{giftMoney(card.balance, card.currency, 2)}</div>
                <div className="text-[13.5px] text-[#3F3F42]/70 mt-1">of {giftMoney(card.amount, card.currency)}</div>
              </div>

              {card.message && (
                <blockquote className="mt-6 rounded-[14px] bg-[rgba(244,236,217,0.5)] px-5 py-4">
                  <p className="text-[16px] italic text-[#3F3F42] leading-relaxed">"{card.message}"</p>
                  {card.senderName && <footer className="mt-2 text-[13px] text-[#3F3F42]/75">From {card.senderName}</footer>}
                </blockquote>
              )}

              {card.tour && (
                <p className="mt-5 text-[14.5px] text-[#3F3F42] font-light">This card is for <strong className="font-normal text-[#1A1A1A]">{card.tour.name}</strong> and can only be used on that adventure.</p>
              )}

              {usable ? (
                <>
                  <ol className="mt-6 space-y-2 text-[14.5px] font-light text-[#3F3F42] list-decimal list-inside">
                    <li>{card.tour ? "Choose a departure date for your adventure." : "Choose any adventure and a departure date."}</li>
                    <li>Continue to payment and enter this code under "Have a gift card?".</li>
                    <li>Anything left on the card stays for next time.</li>
                  </ol>
                  <div className="mt-7 flex flex-wrap gap-3 items-center">
                    <div className="flex items-center gap-[3px] group">
                      <Link href={tourHref} className="relative h-[48px] px-7 rounded-full bg-[#1A1A1A] group-hover:bg-black text-white text-[15px] font-light inline-flex items-center transition">{card.tour ? "Book this adventure" : "Choose your adventure"}</Link>
                      <Link href={tourHref} aria-label="Choose your adventure" className="w-[48px] h-[48px] rounded-full bg-[#1A1A1A] group-hover:bg-black text-white inline-flex items-center justify-center transition">
                        <svg className="w-3 h-3" viewBox="0 0 14 14" fill="none"><path d="M1 13L13 1M13 1H3M13 1V11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                      </Link>
                    </div>
                    <button onClick={copy} className="h-[48px] px-6 rounded-full border border-[#1A1A1A]/20 text-[14.5px] hover:bg-[#1A1A1A]/5 transition">{copied ? "Code copied" : "Copy code"}</button>
                  </div>
                </>
              ) : (
                <p className="mt-6 text-[14.5px] text-[#3F3F42]">
                  This gift card can no longer be used. Questions? <Link href="/gift-cards" className="underline underline-offset-4 text-[#254B02]">Learn more about gift cards</Link> or contact our team.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
