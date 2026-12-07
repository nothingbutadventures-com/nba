"use client";

import React from "react";
import { GIFT_THEMES, GiftDesign, giftMoney } from "@/lib/giftCards";

interface Props {
  design: GiftDesign;
  amount?: number;
  currency?: string;
  code?: string;
  recipientName?: string;
  senderName?: string;
  tourName?: string;
  travelers?: number;
  message?: string;
  expiresAt?: string;
  /** hide the code (preview before purchase) */
  masked?: boolean;
  className?: string;
}

/** The gift card itself — shared by the purchase flow preview, the redeem page, "my gift cards" and admin. */
export default function GiftCardVisual({ design, amount, currency = "USD", code, recipientName, senderName, tourName, travelers, expiresAt, masked, className = "" }: Props) {
  const t = GIFT_THEMES[design] || GIFT_THEMES.adventure;
  const light = design === "wedding";
  const shownCode = masked || !code ? "NBA-••••-••••-••••" : code;

  return (
    <div
      className={`relative w-full aspect-[1.586/1] rounded-[20px] overflow-hidden font-outfit select-none shadow-[0_18px_40px_-18px_rgba(26,26,26,0.45)] ${className}`}
      style={{ background: `linear-gradient(135deg, ${t.from} 0%, ${t.to} 100%)`, color: t.ink }}
    >
      {/* topographic pattern */}
      <svg className="absolute inset-0 w-full h-full opacity-[0.16]" viewBox="0 0 400 252" preserveAspectRatio="xMidYMid slice" aria-hidden>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <path key={i} d={`M-20 ${190 - i * 22} C 60 ${150 - i * 22}, 120 ${230 - i * 22}, 200 ${180 - i * 22} S 340 ${130 - i * 22}, 430 ${170 - i * 22}`} fill="none" stroke={t.ink} strokeWidth="1.2" />
        ))}
      </svg>
      <div className="absolute -right-10 -bottom-10 w-[55%] aspect-square rounded-full opacity-[0.12]" style={{ background: t.ink }} />
      {/* swirl logo watermark */}
      <img src="/nba_logo1.svg" alt="" className={`absolute -right-6 -bottom-8 w-[46%] opacity-[0.14] ${light ? "" : "invert brightness-0"}`} />

      <div className="relative z-10 h-full flex flex-col justify-between p-[6%]">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[10px] sm:text-[11px] uppercase tracking-[0.22em] opacity-80">Gift card · {t.label}</div>
            <div className="text-[15px] sm:text-[18px] font-medium leading-tight mt-1">Nothing but Adventures</div>
          </div>
          <svg className="w-6 h-6 sm:w-7 sm:h-7 opacity-90" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="8" width="18" height="13" rx="2" />
            <path d="M12 8v13M3 12h18M12 8c-2.5 0-4-1-4-2.5S9 3 10.5 3C12 3 12 5.5 12 8zm0 0c2.5 0 4-1 4-2.5S15 3 13.5 3C12 3 12 5.5 12 8z" />
          </svg>
        </div>

        <div>
          <div className="text-[34px] sm:text-[48px] font-light leading-none tracking-tight">{amount !== undefined ? giftMoney(amount, currency) : "—"}</div>
          <div className="text-[11px] sm:text-[13px] mt-1.5 opacity-85">
            {tourName ? `${tourName}${travelers && travelers > 1 ? ` · ${travelers} travellers` : ""}` : "Redeemable on any adventure"}
          </div>
        </div>

        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            {(recipientName || senderName) && (
              <div className="text-[10px] sm:text-[11px] opacity-80 truncate">
                {recipientName ? `For ${recipientName}` : ""}
                {recipientName && senderName ? " · " : ""}
                {senderName ? `From ${senderName}` : ""}
              </div>
            )}
            <div className="mt-1 inline-block rounded-lg px-2.5 py-1 font-mono text-[11px] sm:text-[13px] tracking-[0.14em]" style={{ background: "rgba(255,255,255,0.16)", border: "1px dashed rgba(255,255,255,0.45)" }}>
              {shownCode}
            </div>
          </div>
          {expiresAt && <div className="text-[10px] opacity-75 whitespace-nowrap">Valid until {new Date(expiresAt).toLocaleDateString("en-US", { month: "short", year: "numeric" })}</div>}
        </div>
      </div>
    </div>
  );
}
