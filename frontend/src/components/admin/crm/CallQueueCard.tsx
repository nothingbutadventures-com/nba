"use client";

import React, { useEffect, useState } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Skeleton from "@mui/material/Skeleton";
import Link from "next/link";
import PhoneRoundedIcon from "@mui/icons-material/PhoneRounded";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import EmailOutlinedIcon from "@mui/icons-material/EmailOutlined";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import { crm, Lead, fmtMoney, fmtDate, timeAgo, SOURCE_LABELS } from "@/lib/crm";
import { ScoreBadge, StageChip } from "./common";

export const CALL_OUTCOMES: { value: string; label: string; color: string }[] = [
  { value: "answered", label: "Answered", color: "#047857" },
  { value: "interested", label: "Interested", color: "#6d28d9" },
  { value: "callback", label: "Callback", color: "#0369a1" },
  { value: "no_answer", label: "No answer", color: "#64748b" },
  { value: "voicemail", label: "Voicemail", color: "#64748b" },
  { value: "busy", label: "Busy", color: "#b45309" },
  { value: "wrong_number", label: "Wrong number", color: "#b91c1c" },
  { value: "not_interested", label: "Not interested", color: "#b91c1c" },
];

export const outcomeLabel = (o?: string) => CALL_OUTCOMES.find((x) => x.value === o)?.label || (o ? o.replace(/_/g, " ") : "");

function talkingPoints(l: Lead): string[] {
  const pts: string[] = [];
  const first = l.name.split(" ")[0];
  const opener: Record<string, string> = {
    query: `Open with: "Hi ${first}, thanks for sending us your trip enquiry — is now a good time to talk through it?"`,
    abandoned_checkout: `Open with: "Hi ${first}, I saw you were close to booking — can I help with any questions?"`,
    gift_card: `Open with: "Hi ${first}, thank you for buying a gift card — how can I help with the recipient's trip?"`,
    newsletter: `Open with: "Hi ${first}, thanks for joining our community — what kind of adventure are you dreaming of?"`,
    user_signup: `Open with: "Hi ${first}, thanks for creating an account — are you planning a trip soon?"`,
  };
  pts.push(opener[l.source] || `Open with: "Hi ${first}, this is a trip specialist from Nothing But Adventures — do you have a minute?"`);
  if (l.destinationInterest) pts.push(`Explore why ${l.destinationInterest} — what draws them there?`);
  else pts.push("Find out which destinations or travel styles they are considering.");
  if (l.travelDates) pts.push(`Confirm travel window: ${l.travelDates}.`);
  else pts.push("Ask about preferred travel dates and flexibility.");
  if (l.travelers) pts.push(`Group of ${l.travelers}: check ages, room needs and fitness level.`);
  if (l.budget) pts.push(`Budget noted at ${fmtMoney(l.budget)} — confirm whether per person or total.`);
  else pts.push("Gently qualify the budget range.");
  if (l.callAttempts && l.lastCallOutcome) pts.push(`Attempt #${l.callAttempts + 1} — last time: ${outcomeLabel(l.lastCallOutcome)}. Mention you tried before.`);
  if (l.tags?.includes("abandoned-checkout")) pts.push("They abandoned checkout: ask if price, dates or payment was the blocker.");
  pts.push("Close by agreeing a next step (proposal, callback time, or booking).");
  return pts;
}

export default function CallQueueCard({ lead, onOutcome }: { lead: Lead; onOutcome: (outcome: string) => void }) {
  const [calls, setCalls] = useState<any[] | null>(null);

  useEffect(() => {
    let off = false;
    setCalls(null);
    crm
      .get(`/leads/${lead._id}`)
      .then((r) => !off && setCalls((r.data.activities || []).filter((a: any) => a.type === "call")))
      .catch(() => !off && setCalls([]));
    return () => {
      off = true;
    };
  }, [lead._id]);

  const digits = (lead.phone || "").replace(/[^\d+]/g, "");
  const wa = digits.replace(/^\+/, "");

  return (
    <Box>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 1, mb: 1.5 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontSize: "1.25rem", fontWeight: 700, color: "#0f172a", lineHeight: 1.2 }}>{lead.name}</Typography>
          <Box sx={{ display: "flex", gap: 0.75, alignItems: "center", mt: 0.75, flexWrap: "wrap" }}>
            <StageChip stage={lead.stage} />
            <ScoreBadge score={lead.score} />
            <Typography variant="caption" sx={{ color: "#64748b" }}>
              {SOURCE_LABELS[lead.source] || lead.source}
            </Typography>
          </Box>
        </Box>
        <Button component={Link} href={`/admin/crm/leads/${lead._id}`} size="small" variant="outlined" endIcon={<OpenInNewRoundedIcon sx={{ fontSize: 14 }} />}>
          Profile
        </Button>
      </Box>

      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mb: 2 }}>
        <Button component="a" href={`tel:${digits}`} variant="contained" size="large" startIcon={<PhoneRoundedIcon />} sx={{ py: 1.1, px: 2.5, fontSize: "1rem", letterSpacing: "0.02em" }}>
          {lead.phone}
        </Button>
        <Button component="a" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" variant="outlined" startIcon={<WhatsAppIcon />}>
          WhatsApp
        </Button>
        {lead.email && (
          <Button component="a" href={`mailto:${lead.email}`} variant="outlined" startIcon={<EmailOutlinedIcon />}>
            Email
          </Button>
        )}
      </Box>

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(4, 1fr)" }, gap: 1.5, p: 1.5, bgcolor: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "6px", mb: 2 }}>
        {[
          ["Destination", lead.destinationInterest],
          ["Budget", lead.budget ? fmtMoney(lead.budget) : undefined],
          ["Travellers", lead.travelers],
          ["Dates", lead.travelDates],
        ].map(([k, v]) => (
          <Box key={k as string} sx={{ minWidth: 0 }}>
            <Typography variant="caption" sx={{ color: "#94a3b8", textTransform: "uppercase", fontSize: "0.65rem", fontWeight: 700, letterSpacing: "0.04em" }}>
              {k}
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 600, color: "#0f172a" }} noWrap>
              {(v as any) || "—"}
            </Typography>
          </Box>
        ))}
      </Box>

      {lead.notes && (
        <Box sx={{ mb: 2 }}>
          <Typography variant="caption" sx={{ color: "#64748b", fontWeight: 700 }}>
            Notes
          </Typography>
          <Typography variant="body2" sx={{ color: "#334155", whiteSpace: "pre-wrap", mt: 0.25 }}>
            {lead.notes}
          </Typography>
        </Box>
      )}

      <Box sx={{ mb: 2, p: 1.5, border: "1px solid #e2e8f0", borderRadius: "6px" }}>
        <Typography variant="subtitle2" sx={{ mb: 0.75 }}>
          Suggested talking points
        </Typography>
        <Box component="ul" sx={{ m: 0, pl: 2.25, color: "#334155", "& li": { fontSize: "0.8125rem", mb: 0.5 } }}>
          {talkingPoints(lead).map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </Box>
      </Box>

      <Typography variant="subtitle2" sx={{ mb: 1 }}>
        Log the call
      </Typography>
      <Box sx={{ display: "flex", gap: 0.75, flexWrap: "wrap", mb: 2 }}>
        {CALL_OUTCOMES.map((o) => (
          <Button key={o.value} size="small" variant="outlined" onClick={() => onOutcome(o.value)} sx={{ borderColor: "#e2e8f0", color: o.color, "&:hover": { borderColor: o.color, bgcolor: "#f8fafc" } }}>
            {o.label}
          </Button>
        ))}
      </Box>

      <Divider sx={{ mb: 1.5 }} />
      <Typography variant="subtitle2" sx={{ mb: 1 }}>
        Call history {lead.callAttempts ? <Chip size="small" label={`${lead.callAttempts} attempt${lead.callAttempts === 1 ? "" : "s"}`} sx={{ ml: 0.5 }} /> : null}
      </Typography>
      {calls === null ? (
        <Skeleton variant="rounded" height={48} />
      ) : calls.length === 0 ? (
        <Typography variant="body2" sx={{ color: "#94a3b8" }}>
          No calls logged yet.
        </Typography>
      ) : (
        calls.slice(0, 6).map((a) => (
          <Box key={a._id} sx={{ display: "flex", justifyContent: "space-between", gap: 1, py: 0.75, borderBottom: "1px solid #f1f5f9" }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {outcomeLabel(a.outcome) || a.subject}
              </Typography>
              {a.body && (
                <Typography variant="caption" sx={{ color: "#64748b", display: "block" }}>
                  {a.body}
                </Typography>
              )}
            </Box>
            <Typography variant="caption" sx={{ color: "#94a3b8", whiteSpace: "nowrap" }} title={fmtDate(a.createdAt, true)}>
              {a.createdBy?.name ? `${a.createdBy.name} · ` : ""}
              {timeAgo(a.createdAt)}
            </Typography>
          </Box>
        ))
      )}
    </Box>
  );
}
