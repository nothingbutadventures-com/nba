"use client";

import React, { useRef, useState } from "react";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Grid from "@mui/material/Grid";
import HtmlPreview from "./HtmlPreview";

const DEFAULT_TAGS = ["firstName", "name", "email", "destination", "toursUrl", "giftCardsUrl", "siteUrl"];

const BLOCKS: { label: string; html: string }[] = [
  { label: "Heading", html: '<h2 style="margin:0 0 12px;color:#1A1A1A">Your heading</h2>' },
  { label: "Paragraph", html: "<p>Write your message here.</p>" },
  { label: "Button", html: '<p><a href="{{toursUrl}}" style="display:inline-block;background:#1A1A1A;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none">Call to action</a></p>' },
  { label: "Divider", html: '<hr style="border:none;border-top:1px solid #e5e7eb;margin:20px 0" />' },
  { label: "Image", html: '<p><img src="https://images.unsplash.com/photo-1501555088652-021faa106b9b?q=80&w=1200&auto=format&fit=crop" alt="" style="width:100%;border-radius:10px" /></p>' },
];

/** Insert text into a controlled textarea at the caret */
export function useInsertAtCursor(value: string, onChange: (v: string) => void) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const insert = (text: string) => {
    const el = ref.current;
    if (!el) return onChange(value + text);
    const s = el.selectionStart ?? value.length;
    const e = el.selectionEnd ?? value.length;
    onChange(value.slice(0, s) + text + value.slice(e));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + text.length, s + text.length);
    });
  };
  return { ref, insert };
}

export function MergeTagChips({ tags, onPick }: { tags?: string[]; onPick: (tag: string) => void }) {
  return (
    <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap", alignItems: "center" }}>
      <Typography variant="caption" sx={{ color: "#64748b", mr: 0.5 }}>
        Merge tags:
      </Typography>
      {(tags?.length ? tags.filter((t) => t !== "unsubscribeUrl" && t !== "phone") : DEFAULT_TAGS).map((t) => (
        <Chip key={t} size="small" variant="outlined" label={`{{${t}}}`} onClick={() => onPick(`{{${t}}}`)} sx={{ fontFamily: "monospace", fontSize: "0.7rem", cursor: "pointer" }} />
      ))}
    </Box>
  );
}

/** HTML editor with block toolbar, merge tags and live preview. */
export default function CampaignBodyEditor({
  value,
  onChange,
  mergeTags,
  rows = 16,
  preheader,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  mergeTags?: string[];
  rows?: number;
  preheader?: string;
  disabled?: boolean;
}) {
  const { ref, insert } = useInsertAtCursor(value, onChange);
  const [view, setView] = useState<"split" | "code" | "preview">("split");
  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, flexWrap: "wrap", mb: 1 }}>
        <Box sx={{ display: "flex", gap: 0.75, flexWrap: "wrap" }}>
          {BLOCKS.map((b) => (
            <Button key={b.label} size="small" variant="outlined" disabled={disabled} onClick={() => insert(b.html)} sx={{ py: 0.25, fontSize: "0.75rem" }}>
              + {b.label}
            </Button>
          ))}
        </Box>
        <ToggleButtonGroup size="small" exclusive value={view} onChange={(_, v) => v && setView(v)} sx={{ "& .MuiToggleButton-root": { py: 0.25, px: 1.25, textTransform: "none", fontSize: "0.75rem" } }}>
          <ToggleButton value="split">Split</ToggleButton>
          <ToggleButton value="code">HTML</ToggleButton>
          <ToggleButton value="preview">Preview</ToggleButton>
        </ToggleButtonGroup>
      </Box>
      <Box sx={{ mb: 1 }}>
        <MergeTagChips tags={mergeTags} onPick={insert} />
      </Box>
      <Grid container spacing={1.5}>
        {view !== "preview" && (
          <Grid size={{ xs: 12, md: view === "split" ? 6 : 12 }}>
            <TextField
              multiline
              fullWidth
              minRows={rows}
              maxRows={rows + 10}
              value={value}
              disabled={disabled}
              onChange={(e) => onChange(e.target.value)}
              inputRef={ref}
              placeholder="<p>Write your email in HTML…</p>"
              slotProps={{ input: { sx: { fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: "0.78rem", alignItems: "flex-start", "& textarea": { p: 0 } } } }}
            />
          </Grid>
        )}
        {view !== "code" && (
          <Grid size={{ xs: 12, md: view === "split" ? 6 : 12 }}>
            <HtmlPreview html={value} preheader={preheader} height={Math.max(360, rows * 22)} />
          </Grid>
        )}
      </Grid>
    </Box>
  );
}
