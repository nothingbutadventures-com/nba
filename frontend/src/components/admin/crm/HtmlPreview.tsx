"use client";

import React, { useMemo } from "react";
import Box from "@mui/material/Box";

export const SAMPLE_VARS: Record<string, string> = {
  name: "Alex Morgan",
  firstName: "Alex",
  email: "alex@example.com",
  phone: "+1 555 0100",
  destination: "Patagonia",
  siteUrl: "#",
  toursUrl: "#",
  giftCardsUrl: "#",
  unsubscribeUrl: "#",
};

export const renderSample = (html: string) =>
  String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, k) => SAMPLE_VARS[k] ?? "");

export const htmlToText = (html: string) =>
  String(html || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Sandboxed live preview of an email body, wrapped in a shell similar to the one the server applies. */
export default function HtmlPreview({ html, height = 480, preheader }: { html: string; height?: number | string; preheader?: string }) {
  const doc = useMemo(
    () => `<!doctype html><html><head><meta charset="utf-8"><base target="_blank"></head>
<body style="margin:0;background:#f4f4f4;font-family:'Segoe UI',Arial,sans-serif;">
<div style="padding:20px 10px">
${preheader ? `<span style="display:none">${preheader.replace(/</g, "&lt;")}</span>` : ""}
<div style="max-width:600px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
<div style="background:#1A1A1A;padding:18px 26px;color:#fff;font-size:17px;font-weight:600">Nothing But Adventures</div>
<div style="padding:26px;color:#3F3F42;font-size:15px;line-height:1.65">${renderSample(html) || '<p style="color:#9ca3af">Nothing to preview yet.</p>'}</div>
<div style="background:#fafafa;padding:14px 26px;border-top:1px solid #eee;color:#9ca3af;font-size:12px;text-align:center">Unsubscribe</div>
</div></div></body></html>`,
    [html, preheader],
  );
  return (
    <Box sx={{ border: "1px solid #e2e8f0", borderRadius: "6px", overflow: "hidden", bgcolor: "#f4f4f4", height }}>
      <iframe title="Email preview" sandbox="" srcDoc={doc} style={{ width: "100%", height: "100%", border: 0, display: "block" }} />
    </Box>
  );
}
