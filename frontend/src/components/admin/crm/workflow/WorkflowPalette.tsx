"use client";

import React, { useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import InputAdornment from "@mui/material/InputAdornment";
import TextField from "@mui/material/TextField";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { NODE_CATALOG, PALETTE_GROUPS, WfNodeType } from "./catalog";

export const DND_MIME = "application/x-wf-node";

export default function WorkflowPalette({ onAdd, selectedLabel }: { onAdd: (type: WfNodeType) => void; selectedLabel?: string }) {
  const [q, setQ] = useState("");
  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return PALETTE_GROUPS.map((g) => ({
      ...g,
      types: g.types.filter((t) => {
        const d = NODE_CATALOG[t];
        return !needle || d.label.toLowerCase().includes(needle) || d.description.toLowerCase().includes(needle);
      }),
    })).filter((g) => g.types.length);
  }, [q]);

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%", bgcolor: "#fff" }}>
      <Box sx={{ p: 1.5, borderBottom: "1px solid #f1f5f9" }}>
        <Typography variant="subtitle2" sx={{ mb: 1 }}>
          Add a step
        </Typography>
        <TextField
          size="small"
          fullWidth
          placeholder="Search steps"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon sx={{ fontSize: 18, color: "#94a3b8" }} /></InputAdornment> }, htmlInput: { "aria-label": "Search workflow steps" } }}
        />
        <Typography variant="caption" sx={{ display: "block", mt: 1, color: "#94a3b8", lineHeight: 1.4 }}>
          Click to add{selectedLabel ? ` after “${selectedLabel}”` : ""}, or drag onto the canvas.
        </Typography>
      </Box>
      <Box sx={{ flex: 1, overflowY: "auto", p: 1.5, display: "flex", flexDirection: "column", gap: 2 }}>
        {groups.length === 0 && (
          <Typography variant="body2" sx={{ color: "#94a3b8", textAlign: "center", mt: 3 }}>
            No steps match “{q}”.
          </Typography>
        )}
        {groups.map((g) => (
          <Box key={g.title}>
            <Typography sx={{ fontSize: "0.68rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.06em", mb: 0.75 }}>{g.title}</Typography>
            <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
              {g.types.map((t) => {
                const d = NODE_CATALOG[t];
                return (
                  <Box
                    key={t}
                    component="button"
                    type="button"
                    draggable
                    onDragStart={(e: React.DragEvent) => {
                      e.dataTransfer.setData(DND_MIME, t);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onClick={() => onAdd(t)}
                    aria-label={`Add ${d.label} step`}
                    sx={{ display: "flex", alignItems: "center", gap: 1.25, p: 1, textAlign: "left", border: "1px solid #e2e8f0", borderRadius: "8px", bgcolor: "#fff", cursor: "grab", font: "inherit", "&:hover": { borderColor: "#cbd5e1", bgcolor: "#f8fafc" }, "&:active": { cursor: "grabbing" } }}
                  >
                    <Box sx={{ width: 30, height: 30, borderRadius: "7px", bgcolor: d.bg, color: d.color, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{d.icon}</Box>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontSize: "0.8125rem", fontWeight: 600, color: "#0f172a", lineHeight: 1.25 }}>{d.label}</Typography>
                      <Typography sx={{ fontSize: "0.7rem", color: "#64748b", lineHeight: 1.3 }}>{d.description}</Typography>
                    </Box>
                  </Box>
                );
              })}
            </Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
