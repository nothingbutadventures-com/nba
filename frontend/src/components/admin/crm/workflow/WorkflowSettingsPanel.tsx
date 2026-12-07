"use client";

import React from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import Divider from "@mui/material/Divider";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import AudienceFilters, { AudienceFilterValue } from "@/components/admin/crm/AudienceFilters";
import { WfIssue } from "./workflowUtils";

function IssueList({ title, items, tone, onPick }: { title: string; items: WfIssue[]; tone: "error" | "warn"; onPick: (id?: string) => void }) {
  if (!items.length) return null;
  const color = tone === "error" ? "#b91c1c" : "#b45309";
  const bg = tone === "error" ? "#fef2f2" : "#fffbeb";
  const Icon = tone === "error" ? ErrorOutlineRoundedIcon : WarningAmberRoundedIcon;
  return (
    <Box sx={{ mb: 1.5 }}>
      <Typography sx={{ fontSize: "0.72rem", fontWeight: 700, color, textTransform: "uppercase", letterSpacing: "0.05em", mb: 0.75 }}>
        {title} ({items.length})
      </Typography>
      <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
        {items.map((i, idx) => (
          <Box
            key={idx}
            component="button"
            type="button"
            onClick={() => onPick(i.nodeId)}
            sx={{ display: "flex", alignItems: "flex-start", gap: 0.75, p: 0.9, textAlign: "left", border: "1px solid transparent", borderRadius: "6px", bgcolor: bg, color, font: "inherit", cursor: i.nodeId ? "pointer" : "default", "&:hover": i.nodeId ? { borderColor: color } : undefined }}
          >
            <Icon sx={{ fontSize: 16, mt: "1px", flexShrink: 0 }} />
            <Typography sx={{ fontSize: "0.78rem", lineHeight: 1.4, color: "inherit" }}>{i.message}</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

export default function WorkflowSettingsPanel({
  name, description, filters, allowReEntry, errors, warnings, onChange, onPickIssue,
}: {
  name: string;
  description: string;
  filters: AudienceFilterValue;
  allowReEntry: boolean;
  errors: WfIssue[];
  warnings: WfIssue[];
  onChange: (patch: { name?: string; description?: string; filters?: AudienceFilterValue; allowReEntry?: boolean }) => void;
  onPickIssue: (nodeId?: string) => void;
}) {
  return (
    <Box sx={{ p: 2, overflowY: "auto", height: "100%" }}>
      <Typography variant="subtitle2" sx={{ mb: 1.5 }}>
        Workflow settings
      </Typography>
      <TextField size="small" fullWidth label="Name" value={name} onChange={(e) => onChange({ name: e.target.value })} sx={{ mb: 1.5 }} />
      <TextField size="small" fullWidth multiline minRows={2} label="Description" value={description} onChange={(e) => onChange({ description: e.target.value })} sx={{ mb: 1.5 }} />
      <FormControlLabel
        control={<Switch size="small" checked={allowReEntry} onChange={(e) => onChange({ allowReEntry: e.target.checked })} />}
        label={<Typography variant="body2">Allow leads to re-enter</Typography>}
      />
      <Typography variant="caption" sx={{ display: "block", color: "#64748b", mb: 2, mt: -0.25 }}>
        When off, each lead runs through this workflow only once.
      </Typography>

      <Divider sx={{ mb: 2 }} />
      <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
        Entry filters
      </Typography>
      <Typography variant="caption" sx={{ display: "block", color: "#64748b", mb: 1.5 }}>
        Only leads matching these filters can enter. Leave empty to allow everyone.
      </Typography>
      <AudienceFilters value={filters} onChange={(v) => onChange({ filters: v })} compact showCount />

      <Divider sx={{ my: 2 }} />
      <Typography variant="subtitle2" sx={{ mb: 1 }}>
        Checks
      </Typography>
      {!errors.length && !warnings.length && (
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, color: "#047857" }}>
          <CheckCircleOutlineRoundedIcon sx={{ fontSize: 18 }} />
          <Typography variant="body2" sx={{ color: "inherit" }}>
            Everything looks good — ready to activate.
          </Typography>
        </Box>
      )}
      <IssueList title="Must fix" items={errors} tone="error" onPick={onPickIssue} />
      <IssueList title="Heads up" items={warnings} tone="warn" onPick={onPickIssue} />
    </Box>
  );
}
