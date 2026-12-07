"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import GiftCardVisual from "@/components/gift-cards/GiftCardVisual";
import { giftFetch, giftMoney, PublicGiftCard, STATUS_LABEL } from "@/lib/giftCards";

interface MyCard extends PublicGiftCard {
  _id: string;
  recipientEmail?: string;
  deliveryStatus?: string;
  deliveryDate?: string;
  deliveryMode?: string;
  createdAt: string;
}

const statusTone = (s: string) => (s === "active" ? "bg-[#254B02]/10 text-[#254B02]" : s === "redeemed" ? "bg-[#1A1A1A]/8 text-[#1A1A1A]" : "bg-[#b91c1c]/10 text-[#b91c1c]");

export default function MyGiftCardsPage() {
  const router = useRouter();
  const [tab, setTab] = useState<"sent" | "received">("sent");
  const [sent, setSent] = useState<MyCard[]>([]);
  const [received, setReceived] = useState<MyCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!localStorage.getItem("token")) {
      router.push("/auth/login");
      return;
    }
    giftFetch(api.endpoints.giftCards.mine)
      .then((r) => {
        setSent(r.data.sent || []);
        setReceived(r.data.received || []);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [router]);

  const resend = async (id: string) => {
    setBusy(id);
    setNote(null);
    try {
      await giftFetch(api.endpoints.giftCards.resend(id), { method: "POST", body: {} });
      setNote("Email sent again.");
    } catch (e: any) {
      setNote(e.message);
    } finally {
      setBusy(null);
    }
  };

  const list = tab === "sent" ? sent : received;

  return (
    <main className="w-full font-outfit text-[#1A1A1A] pt-[110px] md:pt-[150px] pb-20">
      <div className="max-w-[1180px] mx-auto px-5 sm:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <h1 className="text-[36px] md:text-[52px] leading-[1.05] font-normal">My <span className="font-gochi text-[#254B02]">gift cards</span></h1>
          <Link href="/gift-cards" className="h-[46px] px-6 rounded-full bg-[#1A1A1A] hover:bg-black text-white text-[14.5px] inline-flex items-center w-fit transition">Send a gift card</Link>
        </div>

        <div role="tablist" className="mt-8 inline-flex p-1 rounded-full bg-[rgba(244,236,217,0.5)]">
          {(["sent", "received"] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`px-6 h-[40px] rounded-full text-[14px] capitalize transition ${tab === t ? "bg-[#1A1A1A] text-white" : "text-[#1A1A1A]/70"}`}>
              {t} ({t === "sent" ? sent.length : received.length})
            </button>
          ))}
        </div>
        {note && <p className="mt-4 text-[13.5px] text-[#254B02]" role="status">{note}</p>}
        {error && <p className="mt-4 text-[14px] text-[#b91c1c]" role="alert">{error}</p>}

        {loading ? (
          <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-6">{[0, 1, 2].map((i) => <div key={i} className="aspect-[1.586/1] rounded-[20px] bg-[#1A1A1A]/5 animate-pulse" />)}</div>
        ) : list.length === 0 ? (
          <div className="mt-8 rounded-[16px] bg-[rgba(244,236,217,0.3)] px-6 py-16 text-center">
            <h2 className="text-[22px] font-normal">{tab === "sent" ? "You haven't sent a gift card yet" : "No gift cards received yet"}</h2>
            <p className="mt-2 text-[15px] font-light text-[#3F3F42]">{tab === "sent" ? "Surprise someone with an adventure." : "Gift cards sent to your email address appear here."}</p>
            {tab === "sent" ? <Link href="/gift-cards" className="inline-flex mt-6 h-[46px] px-6 rounded-full bg-[#1A1A1A] text-white text-[14.5px] items-center">Create a gift card</Link> : <Link href="/gift-cards/redeem" className="inline-flex mt-6 h-[46px] px-6 rounded-full bg-[#1A1A1A] text-white text-[14.5px] items-center">Have a code? Redeem it</Link>}
          </div>
        ) : (
          <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10">
            {list.map((c) => (
              <div key={c._id}>
                <GiftCardVisual design={c.design} amount={c.amount} code={c.code} recipientName={c.recipientName} senderName={c.senderName} tourName={c.tour?.name} travelers={c.travelers} expiresAt={c.expiresAt} />
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-medium ${statusTone(c.status)}`}>{STATUS_LABEL[c.status] || c.status}</span>
                  <span className="text-[13.5px] text-[#3F3F42]">{giftMoney(c.balance, c.currency, 2)} left</span>
                </div>
                {tab === "sent" && (
                  <p className="mt-1.5 text-[12.5px] text-[#3F3F42]/75">
                    {c.deliveryMode === "self" ? "Sent to you" : `To ${c.recipientName || c.recipientEmail || "recipient"}`}
                    {" · "}
                    {c.deliveryStatus === "sent" ? "Delivered" : c.deliveryStatus === "scheduled" && c.deliveryDate ? `Scheduled ${new Date(c.deliveryDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : c.deliveryStatus === "failed" ? "Delivery failed" : "Pending"}
                  </p>
                )}
                <div className="mt-3 flex gap-2">
                  {tab === "sent" && c.status === "active" && (
                    <button onClick={() => resend(c._id)} disabled={busy === c._id} className="h-[38px] px-4 rounded-full border border-[#1A1A1A]/20 text-[13px] hover:bg-[#1A1A1A]/5 disabled:opacity-50 transition">{busy === c._id ? "Sending..." : "Resend email"}</button>
                  )}
                  {c.code && c.status === "active" && (
                    <Link href={`/gift-cards/redeem?code=${encodeURIComponent(c.code)}`} className="h-[38px] px-4 rounded-full bg-[#1A1A1A] text-white text-[13px] inline-flex items-center">{tab === "received" ? "Use this card" : "View details"}</Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
