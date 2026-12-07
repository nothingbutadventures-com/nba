"use client";

import React from "react";
import Link from "next/link";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import InputBase from "@mui/material/InputBase";
import Tooltip from "@mui/material/Tooltip";
import Divider from "@mui/material/Divider";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import UndoRoundedIcon from "@mui/icons-material/UndoRounded";
import RedoRoundedIcon from "@mui/icons-material/RedoRounded";
import AutoFixHighRoundedIcon from "@mui/icons-material/AutoFixHighRounded";
import CenterFocusStrongRoundedIcon from "@mui/icons-material/CenterFocusStrongRounded";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import PauseRoundedIcon from "@mui/icons-material/PauseRounded";
import AddCircleOutlineRoundedIcon from "@mui/icons-material/AddCircleOutlineRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";

export interface ToolbarProps {
  name: string;
  onName: (v: string) => void;
  isActive: boolean;
  isNew: boolean;
  dirty: boolean;
  saving: boolean;
  toggling: boolean;
  canUndo: boolean;
  canRedo: boolean;
  tab: "editor" | "executions";
  onTab: (t: "editor" | "executions") => void;
  onSave: () => void;
  onToggle: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onLayout: () => void;
  onFit: () => void;
  onTest: () => void;
  onOpenPalette: () => void;
  onOpenPanel: () => void;
  testing: boolean;
  hasTest: boolean;
  onClearTest: () => void;
  isMobile: boolean;
}

const icon = (label: string, el: React.ReactNode, onClick: () => void, disabled?: boolean) => (
  <Tooltip title={label}>
    <span>
      <IconButton size="small" aria-label={label} onClick={onClick} disabled={disabled} sx={{ color: "#475569", borderRadius: "6px" }}>
        {el}
      </IconButton>
    </span>
  </Tooltip>
);

export default function WorkflowToolbar(p: ToolbarProps) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: { xs: 1, md: 2 }, minHeight: 52, bgcolor: "#fff", borderBottom: "1px solid #e2e8f0", flexWrap: "wrap" }}>
      <Tooltip title="Back to workflows">
        <IconButton component={Link} href="/admin/crm/automations" size="small" aria-label="Back to workflows" sx={{ color: "#475569" }}>
          <ArrowBackRoundedIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      <InputBase
        value={p.name}
        onChange={(e) => p.onName(e.target.value)}
        inputProps={{ "aria-label": "Workflow name", maxLength: 120 }}
        placeholder="Untitled workflow"
        sx={{ fontWeight: 700, fontSize: "0.95rem", color: "#0f172a", px: 1, borderRadius: "6px", minWidth: { xs: 120, md: 220 }, maxWidth: 360, flex: { xs: 1, md: "0 1 320px" }, "&:hover, &.Mui-focused": { bgcolor: "#f1f5f9" } }}
      />
      <Chip size="small" label={p.isNew ? "Draft" : p.isActive ? "Active" : "Paused"} sx={{ bgcolor: p.isActive ? "#d1fae5" : "#f1f5f9", color: p.isActive ? "#047857" : "#64748b", fontWeight: 700 }} />
      {p.dirty && <Chip size="small" variant="outlined" label="Unsaved changes" sx={{ borderColor: "#fcd34d", color: "#b45309", bgcolor: "#fffbeb" }} />}

      <Box sx={{ flex: 1 }} />

      {p.tab === "editor" && (
        <>
          {p.isMobile && (
            <>
              {icon("Add step", <AddCircleOutlineRoundedIcon fontSize="small" />, p.onOpenPalette)}
              {icon("Step settings", <TuneRoundedIcon fontSize="small" />, p.onOpenPanel)}
            </>
          )}
          {icon("Undo (Ctrl/Cmd+Z)", <UndoRoundedIcon fontSize="small" />, p.onUndo, !p.canUndo)}
          {icon("Redo (Shift+Ctrl/Cmd+Z)", <RedoRoundedIcon fontSize="small" />, p.onRedo, !p.canRedo)}
          {icon("Tidy up layout", <AutoFixHighRoundedIcon fontSize="small" />, p.onLayout)}
          {icon("Fit to screen", <CenterFocusStrongRoundedIcon fontSize="small" />, p.onFit)}
          <Divider orientation="vertical" flexItem sx={{ mx: 0.5, my: 1 }} />
          {p.hasTest && (
            <Button size="small" variant="text" onClick={p.onClearTest} sx={{ color: "#64748b" }}>
              Clear test
            </Button>
          )}
          <Button size="small" variant="outlined" startIcon={<PlayArrowRoundedIcon />} onClick={p.onTest} disabled={p.testing}>
            {p.testing ? "Testing…" : "Test run"}
          </Button>
        </>
      )}
      <Button size="small" variant="outlined" startIcon={<SaveRoundedIcon />} onClick={p.onSave} disabled={p.saving || (!p.dirty && !p.isNew)}>
        {p.saving ? "Saving…" : p.isNew ? "Create" : "Save"}
      </Button>
      <Button
        size="small"
        variant="contained"
        color={p.isActive ? "inherit" : "primary"}
        startIcon={p.isActive ? <PauseRoundedIcon /> : <PlayArrowRoundedIcon />}
        onClick={p.onToggle}
        disabled={p.toggling || p.saving}
        sx={p.isActive ? { bgcolor: "#f1f5f9", color: "#0f172a", "&:hover": { bgcolor: "#e2e8f0" } } : undefined}
      >
        {p.isActive ? "Pause" : "Activate"}
      </Button>

      {!p.isNew && (
        <Box sx={{ width: "100%", order: 10, borderTop: "1px solid #f1f5f9", ml: { md: 0 } }}>
          <Tabs value={p.tab} onChange={(_, v) => p.onTab(v)} sx={{ minHeight: 36, "& .MuiTab-root": { minHeight: 36, py: 0, textTransform: "none", fontWeight: 600, fontSize: "0.8125rem" }, "& .MuiTabs-indicator": { bgcolor: "#0f172a" } }}>
            <Tab value="editor" label="Editor" />
            <Tab value="executions" label="Executions" />
          </Tabs>
        </Box>
      )}
    </Box>
  );
}
