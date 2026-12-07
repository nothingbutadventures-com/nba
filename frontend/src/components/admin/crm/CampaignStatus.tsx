import React from "react";
import Chip from "@mui/material/Chip";

const M: Record<string, { label: string; color: string; bg: string }> = {
  draft: { label: "Draft", color: "#475569", bg: "#f1f5f9" },
  scheduled: { label: "Scheduled", color: "#0369a1", bg: "#e0f2fe" },
  sending: { label: "Sending", color: "#b45309", bg: "#fef3c7" },
  sent: { label: "Sent", color: "#047857", bg: "#d1fae5" },
  failed: { label: "Failed", color: "#b91c1c", bg: "#fee2e2" },
  cancelled: { label: "Cancelled", color: "#475569", bg: "#f1f5f9" },
};

export default function CampaignStatus({ status }: { status: string }) {
  const m = M[status] || M.draft;
  return <Chip size="small" label={m.label} sx={{ bgcolor: m.bg, color: m.color, fontWeight: 600, height: 22 }} />;
}

export const audienceLabel = (a?: any) => {
  if (!a || a.type === "all") return "All subscribed leads";
  if (a.type === "segment") return a.segment?.name ? `Segment: ${a.segment.name}` : "Saved segment";
  return "Custom filters";
};
