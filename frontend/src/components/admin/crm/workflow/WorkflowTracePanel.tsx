"use client";

import React from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Alert from "@mui/material/Alert";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import CancelRoundedIcon from "@mui/icons-material/CancelRounded";
import { NODE_CATALOG, WfNodeType, WfTraceStep } from "./catalog";

export default function WorkflowTracePanel({
  trace, truncated, leadName, onPick,
}: {
  trace: WfTraceStep[];
  truncated?: boolean;
  leadName?: string;
  onPick: (nodeId: string) => void;
}) {
  const failed = trace.filter((t) => !t.ok).length;
  return (
    <Box sx={{ p: 2, overflowY: "auto", height: "100%" }}>
      <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
        Test results
      </Typography>
      <Typography variant="caption" sx={{ display: "block", color: "#64748b", mb: 1.5 }}>
        {leadName ? `Walked through with ${leadName}. ` : ""}Nothing was sent or changed.
      </Typography>
      {failed > 0 ? (
        <Alert severity="error" sx={{ mb: 1.5, fontSize: "0.8125rem" }}>
          {failed} step{failed > 1 ? "s" : ""} would fail.
        </Alert>
      ) : (
        <Alert severity="success" sx={{ mb: 1.5, fontSize: "0.8125rem" }}>
          The workflow ran cleanly from start to finish.
        </Alert>
      )}
      {truncated && (
        <Alert severity="warning" sx={{ mb: 1.5, fontSize: "0.8125rem" }}>
          The trace was cut off after 80 steps.
        </Alert>
      )}
      <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
        {trace.map((t, i) => {
          const def = NODE_CATALOG[t.type as WfNodeType];
          const showBranch = !!t.branch && t.branch !== trace[i - 1]?.branch;
          return (
            <React.Fragment key={i}>
              {showBranch && (
                <Typography sx={{ fontSize: "0.68rem", fontWeight: 700, color: "#9333ea", textTransform: "uppercase", letterSpacing: "0.05em", mt: 1 }}>
                  {t.branch}
                </Typography>
              )}
              <Box
                component="button"
                type="button"
                onClick={() => onPick(t.nodeId)}
                sx={{ display: "flex", gap: 1, p: 1, textAlign: "left", font: "inherit", cursor: "pointer", border: "1px solid #f1f5f9", borderRadius: "8px", bgcolor: "#fff", "&:hover": { borderColor: "#cbd5e1", bgcolor: "#f8fafc" } }}
              >
                <Box sx={{ width: 22, height: 22, borderRadius: "50%", bgcolor: "#f1f5f9", color: "#475569", fontSize: "0.68rem", fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{i + 1}</Box>
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography sx={{ fontSize: "0.78rem", fontWeight: 700, color: "#0f172a" }}>{t.label || def?.label}</Typography>
                  <Typography sx={{ fontSize: "0.75rem", color: t.ok ? "#475569" : "#b91c1c", wordBreak: "break-word" }}>{t.message}</Typography>
                </Box>
                {t.ok ? <CheckCircleRoundedIcon sx={{ fontSize: 18, color: "#10b981", flexShrink: 0 }} /> : <CancelRoundedIcon sx={{ fontSize: 18, color: "#ef4444", flexShrink: 0 }} />}
              </Box>
            </React.Fragment>
          );
        })}
      </Box>
    </Box>
  );
}
