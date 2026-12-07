"use client";

import React, { createContext, memo, useContext } from "react";
import { BaseEdge, EdgeLabelRenderer, EdgeProps, getSmoothStepPath } from "@xyflow/react";
import Box from "@mui/material/Box";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import { RFEdge } from "./workflowUtils";

export const WfEdgeActionsContext = createContext<{ onAdd: (edgeId: string, anchor: HTMLElement) => void }>({ onAdd: () => {} });

function WorkflowEdgeImpl({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd, data, selected }: EdgeProps<RFEdge>) {
  const { onAdd } = useContext(WfEdgeActionsContext);
  const [path, labelX, labelY] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: 14 });
  const state = data?.state || "idle";
  const stroke = state === "visited" ? "#10b981" : selected ? "#0f172a" : "#94a3b8";
  const label = data?.label;
  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        interactionWidth={22}
        style={{ stroke, strokeWidth: state === "visited" || selected ? 2.25 : 1.6, opacity: state === "dim" ? 0.3 : 1, transition: "stroke .15s, opacity .15s" }}
      />
      <EdgeLabelRenderer>
        {label ? (
          <Box
            className="nodrag nopan"
            sx={{ position: "absolute", transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY - (data?.showAdd ? 18 : 0)}px)`, px: 0.9, py: 0.1, borderRadius: "999px", bgcolor: "#fff", border: "1px solid #e2e8f0", fontSize: "0.68rem", fontWeight: 600, color: "#475569", pointerEvents: "none", opacity: state === "dim" ? 0.4 : 1, whiteSpace: "nowrap", maxWidth: 120, overflow: "hidden", textOverflow: "ellipsis" }}
          >
            {label}
          </Box>
        ) : null}
        {data?.showAdd && (
          <Box
            component="button"
            type="button"
            aria-label="Insert a step here"
            className="nodrag nopan"
            onClick={(e: React.MouseEvent<HTMLElement>) => {
              e.stopPropagation();
              onAdd(id, e.currentTarget);
            }}
            sx={{ position: "absolute", transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY + (label ? 4 : 0)}px)`, width: 20, height: 20, p: 0, borderRadius: "50%", border: "1px solid #0f172a", bgcolor: "#0f172a", color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "all", "&:hover": { bgcolor: "#1e293b" } }}
          >
            <AddRoundedIcon sx={{ fontSize: 14 }} />
          </Box>
        )}
      </EdgeLabelRenderer>
    </>
  );
}

export default memo(WorkflowEdgeImpl);
