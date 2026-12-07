"use client";

import React, { forwardRef } from "react";
import { Background, BackgroundVariant, Controls, MiniMap, ReactFlow, useReactFlow } from "@xyflow/react";
import type { Connection, FinalConnectionState, IsValidConnection, OnEdgesChange, OnNodesChange } from "@xyflow/react";
import Box from "@mui/material/Box";
import WorkflowNode from "./WorkflowNode";
import WorkflowEdge from "./WorkflowEdge";
import { NODE_CATALOG, WfNodeType } from "./catalog";
import { DND_MIME } from "./WorkflowPalette";
import { RFEdge, RFNode } from "./workflowUtils";

// module-level so React Flow never sees a new object per render
const nodeTypes = Object.fromEntries(Object.keys(NODE_CATALOG).map((k) => [k, WorkflowNode]));
const edgeTypes = { wf: WorkflowEdge };

interface Props {
  nodes: RFNode[];
  edges: RFEdge[];
  readOnly: boolean;
  onNodesChange: OnNodesChange<RFNode>;
  onEdgesChange: OnEdgesChange<RFEdge>;
  onConnect: (c: Connection) => void;
  onConnectEnd: (e: MouseEvent | TouchEvent, s: FinalConnectionState) => void;
  isValidConnection: IsValidConnection<RFEdge>;
  onNodeClick: (id: string) => void;
  onPaneClick: () => void;
  onEdgeHover: (id: string | null) => void;
  onNodeDragStart: () => void;
  onNodeDragStop: () => void;
  onBeforeDelete: () => Promise<boolean>;
  onDropNode: (type: WfNodeType, position: { x: number; y: number }) => void;
}

const WorkflowCanvas = forwardRef<HTMLDivElement, Props>(function WorkflowCanvas(p, ref) {
  const rf = useReactFlow();
  return (
    <Box
      ref={ref}
      sx={{ flex: 1, minWidth: 0, height: "100%", bgcolor: "#f8fafc", "& .react-flow__attribution": { fontSize: 9, opacity: 0.6 }, "& .react-flow__controls": { boxShadow: "0 1px 3px rgba(15,23,42,0.1)", border: "1px solid #e2e8f0", borderRadius: "8px", overflow: "hidden" }, "& .react-flow__controls-button": { borderBottom: "1px solid #f1f5f9" } }}
      onDragOver={(e) => {
        if (p.readOnly) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
      }}
      onDrop={(e) => {
        if (p.readOnly) return;
        const type = e.dataTransfer.getData(DND_MIME) as WfNodeType;
        if (!type || !NODE_CATALOG[type]) return;
        e.preventDefault();
        const pos = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
        p.onDropNode(type, { x: pos.x - 120, y: pos.y - 24 });
      }}
    >
      <ReactFlow<RFNode, RFEdge>
        nodes={p.nodes}
        edges={p.edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={p.onNodesChange}
        onEdgesChange={p.onEdgesChange}
        onConnect={p.onConnect}
        onConnectEnd={p.onConnectEnd}
        isValidConnection={p.isValidConnection}
        onNodeClick={(_, n) => p.onNodeClick(n.id)}
        onPaneClick={p.onPaneClick}
        onEdgeMouseEnter={(_, e) => p.onEdgeHover(e.id)}
        onEdgeMouseLeave={() => p.onEdgeHover(null)}
        onNodeDragStart={p.onNodeDragStart}
        onNodeDragStop={p.onNodeDragStop}
        onBeforeDelete={p.onBeforeDelete}
        nodesDraggable={!p.readOnly}
        nodesConnectable={!p.readOnly}
        deleteKeyCode={p.readOnly ? null : ["Backspace", "Delete"]}
        snapToGrid
        snapGrid={[20, 20]}
        onlyRenderVisibleElements
        fitView
        fitViewOptions={{ padding: 0.25, maxZoom: 1 }}
        minZoom={0.15}
        maxZoom={1.75}
        defaultEdgeOptions={{ type: "wf" }}
        connectionRadius={28}
        zoomOnDoubleClick={false}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1.4} color="#cbd5e1" />
        <Controls showInteractive={false} position="bottom-left" />
        <MiniMap
          pannable
          zoomable
          position="bottom-right"
          nodeBorderRadius={4}
          nodeColor={(n) => NODE_CATALOG[n.type as WfNodeType]?.color || "#94a3b8"}
          maskColor="rgba(248,250,252,0.7)"
          style={{ border: "1px solid #e2e8f0", borderRadius: 8, width: 150, height: 100 }}
        />
      </ReactFlow>
    </Box>
  );
});

export default WorkflowCanvas;
