"use client";

import React, { createContext, memo, useContext, useEffect, useMemo } from "react";
import { Handle, NodeProps, Position, useUpdateNodeInternals } from "@xyflow/react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Tooltip from "@mui/material/Tooltip";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import { NODE_CATALOG, WfNodeType, summarizeNode, WfHandle } from "./catalog";
import { Overlay, RFNode } from "./workflowUtils";

export interface WfUi {
  issues: Record<string, string[]>;
  overlay: Overlay | null;
}
export const WfUiContext = createContext<WfUi>({ issues: {}, overlay: null });

const handleStyle = (color: string, active?: boolean) => ({
  width: 10,
  height: 10,
  background: active ? color : "#94a3b8",
  border: "2px solid #fff",
  boxShadow: "0 0 0 1px #cbd5e1",
});

function SourceHandles({ handles, color }: { handles: WfHandle[]; color: string }) {
  if (!handles.length) return null;
  if (handles.length === 1) {
    return <Handle id={handles[0].id === "out" ? undefined : handles[0].id} type="source" position={Position.Bottom} style={{ ...handleStyle(color), bottom: -6 }} />;
  }
  return (
    <Box sx={{ display: "flex", borderTop: "1px solid #f1f5f9" }}>
      {handles.map((h) => (
        <Box key={h.id} sx={{ flex: 1, minWidth: 0, position: "relative", py: 0.5, px: 0.5, textAlign: "center" }}>
          <Typography noWrap sx={{ fontSize: "0.68rem", fontWeight: 600, color: "#64748b", lineHeight: 1.4 }}>
            {h.label}
          </Typography>
          <Handle id={h.id} type="source" position={Position.Bottom} style={{ ...handleStyle(color), left: "50%", bottom: -6 }} />
        </Box>
      ))}
    </Box>
  );
}

function WorkflowNodeImpl({ id, type, data, selected }: NodeProps<RFNode>) {
  const def = NODE_CATALOG[type as WfNodeType] || NODE_CATALOG.add_note;
  const { issues, overlay } = useContext(WfUiContext);
  const updateInternals = useUpdateNodeInternals();
  const handles = useMemo(() => def.handles(data.config || {}), [def, data.config]);
  const sig = handles.map((h) => h.id).join("|");
  useEffect(() => {
    updateInternals(id);
  }, [sig, id, updateInternals]);

  const problems = issues[id];
  const ov = overlay?.nodes[id];
  const dim = !!overlay && !ov;
  let border = selected ? "#0f172a" : "#e2e8f0";
  let ring = selected ? "0 0 0 3px rgba(15,23,42,0.08)" : "0 1px 2px rgba(15,23,42,0.05)";
  if (ov?.current) {
    border = "#2563eb";
    ring = "0 0 0 4px rgba(37,99,235,0.18)";
  } else if (ov) {
    border = ov.ok ? "#10b981" : "#ef4444";
    ring = `0 0 0 3px ${ov.ok ? "rgba(16,185,129,0.15)" : "rgba(239,68,68,0.15)"}`;
  }

  return (
    <Box
      sx={{
        width: 240,
        bgcolor: "#fff",
        border: `1.5px solid ${border}`,
        borderRadius: "10px",
        boxShadow: ring,
        opacity: dim ? 0.4 : 1,
        transition: "opacity .15s, border-color .15s, box-shadow .15s",
        position: "relative",
        "&:hover": { borderColor: selected || ov ? border : "#cbd5e1" },
      }}
    >
      {type !== "trigger" && <Handle type="target" position={Position.Top} style={{ ...handleStyle(def.color), top: -6 }} />}

      {ov && ov.orders.length > 0 && (
        <Box sx={{ position: "absolute", top: -10, left: -10, minWidth: 22, height: 22, px: 0.75, borderRadius: "11px", bgcolor: ov.ok ? "#10b981" : "#ef4444", color: "#fff", fontSize: "0.7rem", fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", border: "2px solid #fff", zIndex: 2 }}>
          {ov.orders.join(",")}
        </Box>
      )}
      {problems?.length ? (
        <Tooltip title={problems.join(" · ")} arrow placement="top">
          <Box sx={{ position: "absolute", top: -9, right: -9, width: 20, height: 20, borderRadius: "50%", bgcolor: "#fffbeb", border: "1.5px solid #f59e0b", color: "#b45309", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2 }}>
            <WarningAmberRoundedIcon sx={{ fontSize: 12 }} />
          </Box>
        </Tooltip>
      ) : null}

      <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, p: 1.25 }}>
        <Box sx={{ width: 32, height: 32, borderRadius: "8px", bgcolor: def.bg, color: def.color, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{def.icon}</Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography noWrap sx={{ fontSize: "0.8125rem", fontWeight: 700, color: "#0f172a", lineHeight: 1.25 }}>
            {data.label || def.label}
          </Typography>
          <Typography
            sx={{ fontSize: "0.72rem", color: "#64748b", lineHeight: 1.3, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", wordBreak: "break-word" }}
          >
            {summarizeNode({ type: type as WfNodeType, data }) || def.description}
          </Typography>
        </Box>
      </Box>
      <SourceHandles handles={handles} color={def.color} />
    </Box>
  );
}

export default memo(WorkflowNodeImpl);
