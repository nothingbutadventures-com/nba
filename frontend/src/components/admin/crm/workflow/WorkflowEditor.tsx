"use client";

import "@xyflow/react/dist/style.css";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MarkerType, ReactFlowProvider, applyEdgeChanges, applyNodeChanges, useReactFlow } from "@xyflow/react";
import type { Connection, FinalConnectionState, IsValidConnection, OnEdgesChange, OnNodesChange } from "@xyflow/react";
import Box from "@mui/material/Box";
import Drawer from "@mui/material/Drawer";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import ListSubheader from "@mui/material/ListSubheader";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import { crm } from "@/lib/crm";
import { useToast } from "@/components/admin/crm/common";
import { AudienceFilterValue } from "@/components/admin/crm/AudienceFilters";
import { NODE_CATALOG, PALETTE_GROUPS, WfAutomation, WfGraph, WfNodeType, WfRun, WfTraceStep, WfValidation, newNodeId } from "./catalog";
import { Overlay, RFEdge, RFNode, blankGraph, buildOverlay, connectionProblem, handleOf, localValidate, serializeGraph, stepsFromRun, stepsFromTrace, toRFEdges, toRFNodes } from "./workflowUtils";
import { autoLayout } from "./layout";
import { WfUiContext } from "./WorkflowNode";
import { WfEdgeActionsContext } from "./WorkflowEdge";
import WorkflowCanvas from "./WorkflowCanvas";
import WorkflowPalette from "./WorkflowPalette";
import WorkflowToolbar from "./WorkflowToolbar";
import WorkflowSettingsPanel from "./WorkflowSettingsPanel";
import WorkflowTestDialog from "./WorkflowTestDialog";
import WorkflowTracePanel from "./WorkflowTracePanel";
import WorkflowNodeConfig from "./WorkflowNodeConfig";
import WorkflowExecutions from "./WorkflowExecutions";

const HISTORY_LIMIT = 80;
const PANEL_W = 340;
const LEFT_W = 264;

export interface WorkflowEditorProps {
  initial: WfAutomation | null;
  validation?: WfValidation;
}

interface Snapshot {
  nodes: RFNode[];
  edges: RFEdge[];
}

function EditorInner({ initial, validation: initialValidation }: WorkflowEditorProps) {
  const router = useRouter();
  const toast = useToast();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const rf = useReactFlow();
  const canvasRef = useRef<HTMLDivElement>(null);

  const graph0: WfGraph = initial?.graph?.nodes?.length ? initial.graph : blankGraph();
  const [nodes, setNodes] = useState<RFNode[]>(() => toRFNodes(graph0));
  const [edges, setEdges] = useState<RFEdge[]>(() => toRFEdges(graph0));
  const [meta, setMeta] = useState({
    id: initial?._id || null as string | null,
    name: initial?.name || "Untitled workflow",
    description: initial?.description || "",
    filters: (initial?.filters || {}) as AudienceFilterValue,
    allowReEntry: !!initial?.allowReEntry,
    isActive: !!initial?.isActive,
    webhookUrl: initial?.webhookUrl as string | undefined,
  });
  const [backendValidation, setBackendValidation] = useState<WfValidation | undefined>(initialValidation);
  const [dirty, setDirty] = useState(!initial);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [tab, setTab] = useState<"editor" | "executions">("editor");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoverEdge, setHoverEdge] = useState<string | null>(null);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [trace, setTrace] = useState<{ steps: WfTraceStep[]; truncated?: boolean; lead?: string } | null>(null);
  const [rightTab, setRightTab] = useState<"config" | "test">("config");
  const [testOpen, setTestOpen] = useState(false);
  const [testing, setTesting] = useState(false);
  const [insertMenu, setInsertMenu] = useState<{ edgeId: string; anchor: HTMLElement } | null>(null);
  const [drawer, setDrawer] = useState<"palette" | "panel" | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  /* refs for use in stable callbacks */
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  nodesRef.current = nodes;
  edgesRef.current = edges;
  const past = useRef<Snapshot[]>([]);
  const future = useRef<Snapshot[]>([]);
  const [, bump] = useState(0);
  const editTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const readOnly = tab === "executions";
  const isNew = !meta.id;

  /* ───────── history ───────── */
  const pushHistory = useCallback(() => {
    past.current.push({ nodes: nodesRef.current, edges: edgesRef.current });
    if (past.current.length > HISTORY_LIMIT) past.current.shift();
    future.current = [];
    bump((n) => n + 1);
  }, []);
  const beginEdit = useCallback(() => {
    if (!editTimer.current) pushHistory();
    else clearTimeout(editTimer.current);
    editTimer.current = setTimeout(() => (editTimer.current = null), 700);
  }, [pushHistory]);
  const restore = (s: Snapshot) => {
    setNodes(s.nodes.map((n) => ({ ...n, selected: false })));
    setEdges(s.edges.map((e) => ({ ...e, selected: false })));
    setDirty(true);
    bump((n) => n + 1);
  };
  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push({ nodes: nodesRef.current, edges: edgesRef.current });
    restore(prev);
  }, []);
  const redo = useCallback(() => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push({ nodes: nodesRef.current, edges: edgesRef.current });
    restore(next);
  }, []);

  /* ───────── derived data ───────── */
  const local = useMemo(() => localValidate(nodes, edges), [nodes, edges]);
  const errors = local.errors.length ? local.errors : (backendValidation?.errors || []).map((message) => ({ message }));
  const warnings = local.warnings;
  const issues = useMemo(() => {
    const m: Record<string, string[]> = {};
    [...local.errors, ...local.warnings].forEach((i) => i.nodeId && (m[i.nodeId] = [...(m[i.nodeId] || []), i.message]));
    return m;
  }, [local]);
  const ui = useMemo(() => ({ issues, overlay }), [issues, overlay]);

  const displayEdges = useMemo(() => {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    return edges.map((e) => {
      const src = byId.get(e.source);
      const handles = src ? NODE_CATALOG[src.type as WfNodeType]?.handles(src.data.config || {}) || [] : [];
      const h = handles.length > 1 ? handles.find((x) => x.id === handleOf(e.sourceHandle)) : undefined;
      const state: "idle" | "visited" | "dim" = overlay ? (overlay.edges[e.id] ? "visited" : "dim") : "idle";
      const color = state === "visited" ? "#10b981" : e.selected ? "#0f172a" : "#94a3b8";
      return {
        ...e,
        type: "wf",
        markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color },
        data: { label: h?.label, state, showAdd: !readOnly && !overlay && (hoverEdge === e.id || !!e.selected) },
      } as RFEdge;
    });
  }, [edges, nodes, overlay, hoverEdge, readOnly]);

  const execGraph = useMemo(() => (tab === "executions" ? serializeGraph(nodes, edges) : null), [tab, nodes, edges]);
  const selectedNode = useMemo(() => nodes.find((n) => n.id === selectedId) || null, [nodes, selectedId]);

  /* ───────── react flow handlers ───────── */
  const onNodesChange: OnNodesChange<RFNode> = useCallback((changes) => {
    setNodes((ns) => applyNodeChanges(changes, ns));
    if (changes.some((c) => c.type === "remove" || c.type === "add")) setDirty(true);
  }, []);
  const onEdgesChange: OnEdgesChange<RFEdge> = useCallback((changes) => {
    setEdges((es) => applyEdgeChanges(changes, es));
    if (changes.some((c) => c.type === "remove" || c.type === "add")) setDirty(true);
  }, []);

  const isValidConnection: IsValidConnection<RFEdge> = useCallback(
    (c) => connectionProblem(nodesRef.current, edgesRef.current, c as Connection) === null,
    [],
  );
  const onConnect = useCallback(
    (c: Connection) => {
      const problem = connectionProblem(nodesRef.current, edgesRef.current, c);
      if (problem) return toast(problem, "warning");
      pushHistory();
      const h = handleOf(c.sourceHandle);
      setEdges((es) => [...es, { id: `${c.source}-${h}-${c.target}`, source: c.source, target: c.target, sourceHandle: h === "out" ? null : h, type: "wf" }]);
      setDirty(true);
    },
    [pushHistory, toast],
  );
  const onConnectEnd = useCallback(
    (_e: MouseEvent | TouchEvent, s: FinalConnectionState) => {
      if (s.isValid || !s.toNode || !s.fromNode) return;
      const problem = connectionProblem(nodesRef.current, edgesRef.current, { source: s.fromNode.id, target: s.toNode.id, sourceHandle: s.fromHandle?.id });
      if (problem) toast(problem, "warning");
    },
    [toast],
  );

  /* ───────── node operations ───────── */
  const centerPosition = useCallback(() => {
    const r = canvasRef.current?.getBoundingClientRect();
    const p = r ? rf.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 }) : { x: 300, y: 200 };
    return { x: p.x - 120, y: p.y - 30 };
  }, [rf]);

  const freeSpot = (pos: { x: number; y: number }) => {
    const p = { ...pos };
    while (nodesRef.current.some((n) => Math.abs(n.position.x - p.x) < 150 && Math.abs(n.position.y - p.y) < 90)) p.y += 150;
    return p;
  };

  const addNode = useCallback(
    (type: WfNodeType, at?: { x: number; y: number }) => {
      if (type === "trigger") return;
      pushHistory();
      const def = NODE_CATALOG[type];
      const id = newNodeId(type);
      const sel = at ? null : nodesRef.current.find((n) => n.id === selectedId) || null;
      let position = at;
      let connectFrom: { id: string; handle: string } | null = null;
      if (sel && sel.type !== "end") {
        const hs = NODE_CATALOG[sel.type as WfNodeType].handles(sel.data.config || {});
        const idx = hs.findIndex((h) => !edgesRef.current.some((e) => e.source === sel.id && handleOf(e.sourceHandle) === h.id));
        if (idx >= 0) {
          connectFrom = { id: sel.id, handle: hs[idx].id };
          position = { x: sel.position.x + (idx - (hs.length - 1) / 2) * 280, y: sel.position.y + 170 };
        }
      }
      position = freeSpot(position || centerPosition());
      const snapped = { x: Math.round(position.x / 20) * 20, y: Math.round(position.y / 20) * 20 };
      const node: RFNode = { id, type, position: snapped, data: { config: def.defaults() }, selected: true };
      setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), node]);
      if (connectFrom) {
        const cf = connectFrom;
        setEdges((es) => [...es.map((e) => ({ ...e, selected: false })), { id: `${cf.id}-${cf.handle}-${id}`, source: cf.id, target: id, sourceHandle: cf.handle === "out" ? null : cf.handle, type: "wf" }]);
      }
      setSelectedId(id);
      setRightTab("config");
      setDirty(true);
      if (isMobile) setDrawer("panel");
    },
    [pushHistory, selectedId, centerPosition, isMobile],
  );

  const insertOnEdge = useCallback(
    (edgeId: string, type: WfNodeType) => {
      const edge = edgesRef.current.find((e) => e.id === edgeId);
      if (!edge) return;
      const src = nodesRef.current.find((n) => n.id === edge.source);
      const tgt = nodesRef.current.find((n) => n.id === edge.target);
      if (!src || !tgt) return;
      pushHistory();
      const def = NODE_CATALOG[type];
      const id = newNodeId(type);
      const gap = tgt.position.y - src.position.y;
      const shift = gap < 330 ? 170 : 0;
      // everything downstream of the target moves down to make room
      const down = new Set<string>([tgt.id]);
      const queue = [tgt.id];
      while (queue.length) {
        const cur = queue.pop()!;
        edgesRef.current.filter((e) => e.source === cur).forEach((e) => !down.has(e.target) && (down.add(e.target), queue.push(e.target)));
      }
      const mid = { x: Math.round((src.position.x + tgt.position.x) / 40) * 20, y: src.position.y + 170 };
      const node: RFNode = { id, type, position: mid, data: { config: def.defaults() }, selected: true };
      setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false, position: down.has(n.id) && shift ? { ...n.position, y: n.position.y + shift } : n.position })), node]);
      const h = handleOf(edge.sourceHandle);
      const firstOut = def.handles(def.defaults())[0]?.id || "out";
      setEdges((es) => [
        ...es.filter((e) => e.id !== edgeId),
        { id: `${edge.source}-${h}-${id}`, source: edge.source, target: id, sourceHandle: edge.sourceHandle ?? null, type: "wf" },
        { id: `${id}-${firstOut}-${edge.target}`, source: id, target: edge.target, sourceHandle: firstOut === "out" ? null : firstOut, type: "wf" },
      ]);
      setSelectedId(id);
      setRightTab("config");
      setDirty(true);
      setInsertMenu(null);
    },
    [pushHistory],
  );

  const onConfigChange = useCallback(
    (nodeId: string, patch: { label?: string; config?: Record<string, any> }) => {
      beginEdit();
      const target = nodesRef.current.find((n) => n.id === nodeId);
      if (!target) return;
      setNodes((ns) =>
        ns.map((n) => {
          if (n.id !== nodeId) return n;
          let data: RFNode["data"] = patch.config ? { ...n.data, config: patch.config } : { ...n.data };
          if (patch.label !== undefined) {
            if (patch.label) data = { ...data, label: patch.label };
            else {
              const { label: _unused, ...rest } = data;
              void _unused;
              data = rest as RFNode["data"];
            }
          }
          return { ...n, data };
        }),
      );
      // drop connections whose branch no longer exists (e.g. a switch case or split branch was removed)
      if (patch.config) {
        const valid = new Set(NODE_CATALOG[target.type as WfNodeType].handles(patch.config).map((h) => h.id));
        const stale = edgesRef.current.filter((e) => e.source === nodeId && !valid.has(handleOf(e.sourceHandle))).map((e) => e.id);
        if (stale.length) setEdges((es) => es.filter((e) => !stale.includes(e.id)));
      }
      setDirty(true);
    },
    [beginEdit],
  );

  const deleteNode = useCallback(
    (id: string) => {
      const n = nodesRef.current.find((x) => x.id === id);
      if (!n || n.type === "trigger") return;
      pushHistory();
      setNodes((ns) => ns.filter((x) => x.id !== id));
      setEdges((es) => es.filter((e) => e.source !== id && e.target !== id));
      setSelectedId(null);
      setDirty(true);
    },
    [pushHistory],
  );

  useEffect(() => {
    if (selectedId && !nodes.some((n) => n.id === selectedId)) setSelectedId(null);
  }, [nodes, selectedId]);

  const runLayout = useCallback(() => {
    pushHistory();
    const pos = autoLayout(nodesRef.current, edgesRef.current);
    setNodes((ns) => ns.map((n) => ({ ...n, position: pos[n.id] || n.position })));
    setDirty(true);
    setTimeout(() => rf.fitView({ padding: 0.25, maxZoom: 1, duration: 300 }), 50);
  }, [pushHistory, rf]);

  const focusNode = useCallback(
    (id?: string) => {
      if (!id) return;
      setSelectedId(id);
      setRightTab("config");
      setNodes((ns) => ns.map((n) => ({ ...n, selected: n.id === id })));
      const n = nodesRef.current.find((x) => x.id === id);
      if (n) rf.setCenter(n.position.x + 120, n.position.y + 40, { zoom: Math.max(rf.getZoom(), 0.9), duration: 300 });
      if (isMobile) setDrawer("panel");
    },
    [rf, isMobile],
  );

  /* ───────── persistence ───────── */
  const save = useCallback(async (): Promise<boolean> => {
    if (saving) return false;
    setSaving(true);
    try {
      const body = { name: meta.name.trim() || "Untitled workflow", description: meta.description, filters: meta.filters, allowReEntry: meta.allowReEntry, graph: serializeGraph(nodesRef.current, edgesRef.current) };
      if (!meta.id) {
        const r = await crm.post("/automations", body);
        setDirty(false);
        toast("Workflow created");
        router.replace(`/admin/crm/automations/${r.data.automation._id}`);
        return true;
      }
      const r = await crm.patch(`/automations/${meta.id}`, body);
      const a: WfAutomation = r.data.automation;
      // the server mints the webhook token on first save — keep it so the next save doesn't rotate it
      const trig = a.graph?.nodes?.find((n) => n.type === "trigger");
      if (trig?.data?.config?.token) {
        setNodes((ns) => ns.map((n) => (n.type === "trigger" ? { ...n, data: { ...n.data, config: { ...n.data.config, token: trig.data.config.token } } } : n)));
      }
      setMeta((m) => ({ ...m, name: a.name, isActive: a.isActive, webhookUrl: a.webhookUrl }));
      setBackendValidation(r.data.validation);
      setDirty(false);
      setRefreshKey((k) => k + 1);
      if (r.data.deactivated) toast("Saved — the workflow was paused because it has errors to fix", "warning");
      else toast("Saved");
      return true;
    } catch (e: any) {
      toast(e.message, "error");
      return false;
    } finally {
      setSaving(false);
    }
  }, [saving, meta, router, toast]);

  const toggleActive = useCallback(async () => {
    if (!meta.id) return toast("Create the workflow first, then activate it", "info");
    setToggling(true);
    try {
      if (dirty && !(await save())) return;
      const r = await crm.patch(`/automations/${meta.id}/toggle`);
      setMeta((m) => ({ ...m, isActive: r.data.automation.isActive }));
      toast(r.data.automation.isActive ? "Workflow is live" : "Workflow paused");
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setToggling(false);
    }
  }, [meta.id, dirty, save, toast]);

  /* ───────── testing + executions overlay ───────── */
  const runTest = useCallback(
    async (leadId: string | undefined, triggerData: Record<string, any>) => {
      if (!meta.id) return;
      setTesting(true);
      try {
        const r = await crm.post(`/automations/${meta.id}/test`, { leadId, trigger: triggerData, graph: serializeGraph(nodesRef.current, edgesRef.current) });
        const steps: WfTraceStep[] = r.data.trace || [];
        setTrace({ steps, truncated: r.data.truncated, lead: r.data.lead?.name });
        setOverlay(buildOverlay("test", stepsFromTrace(steps), edgesRef.current));
        setRightTab("test");
        setTestOpen(false);
        setSelectedId(null);
        if (isMobile) setDrawer("panel");
      } catch (e: any) {
        toast(e.message, "error");
      } finally {
        setTesting(false);
      }
    },
    [meta.id, toast, isMobile],
  );
  const clearTest = useCallback(() => {
    setTrace(null);
    setOverlay(null);
    setRightTab("config");
  }, []);
  const onSelectRun = useCallback((run: WfRun | null) => {
    setOverlay(run ? buildOverlay("run", stepsFromRun(run), edgesRef.current, run.status === "active" ? run.nodeId : undefined) : null);
  }, []);
  const switchTab = (t: "editor" | "executions") => {
    setTab(t);
    setOverlay(null);
    setTrace(null);
    setSelectedId(null);
    setRightTab("config");
    setTimeout(() => rf.fitView({ padding: 0.25, maxZoom: 1, duration: 200 }), 60);
  };

  /* ───────── shortcuts + unload guard ───────── */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
      const k = e.key.toLowerCase();
      if (k === "s") {
        e.preventDefault();
        if (!readOnly) save();
      } else if (k === "z" && !typing && !readOnly) {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (k === "y" && !typing && !readOnly) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save, undo, redo, readOnly]);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  /* ───────── panels ───────── */
  const palette = <WorkflowPalette onAdd={addNode} selectedLabel={selectedNode ? selectedNode.data.label || NODE_CATALOG[selectedNode.type as WfNodeType]?.label : undefined} />;

  const rightContent = (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%", bgcolor: "#fff" }}>
      {trace && (
        <Tabs value={rightTab} onChange={(_, v) => setRightTab(v)} sx={{ minHeight: 38, borderBottom: "1px solid #f1f5f9", "& .MuiTab-root": { minHeight: 38, py: 0, textTransform: "none", fontWeight: 600, fontSize: "0.8125rem" }, "& .MuiTabs-indicator": { bgcolor: "#0f172a" } }}>
          <Tab value="config" label={selectedNode ? "Step" : "Settings"} />
          <Tab value="test" label="Test results" />
        </Tabs>
      )}
      <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto" }}>
        {rightTab === "test" && trace ? (
          <WorkflowTracePanel trace={trace.steps} truncated={trace.truncated} leadName={trace.lead} onPick={focusNode} />
        ) : selectedNode ? (
          <WorkflowNodeConfig
            key={selectedNode.id}
            node={{ id: selectedNode.id, type: selectedNode.type as WfNodeType, position: selectedNode.position, data: selectedNode.data }}
            onChange={(patch) => onConfigChange(selectedNode.id, patch)}
            onDelete={selectedNode.type === "trigger" ? undefined : () => deleteNode(selectedNode.id)}
            automation={meta.id ? { _id: meta.id, webhookUrl: meta.webhookUrl } : null}
          />
        ) : (
          <WorkflowSettingsPanel
            name={meta.name}
            description={meta.description}
            filters={meta.filters}
            allowReEntry={meta.allowReEntry}
            errors={errors}
            warnings={warnings}
            onChange={(p) => {
              setMeta((m) => ({ ...m, ...p }));
              setDirty(true);
            }}
            onPickIssue={focusNode}
          />
        )}
      </Box>
    </Box>
  );

  const edgeActions = useMemo(
    () => ({
      onAdd: (edgeId: string, anchor: HTMLElement) => setInsertMenu({ edgeId, anchor }),
    }),
    [],
  );

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "calc(100vh - 56px - 44px)", minHeight: 480, bgcolor: "#f8fafc" }}>
      <WorkflowToolbar
        name={meta.name}
        onName={(v) => {
          setMeta((m) => ({ ...m, name: v }));
          setDirty(true);
        }}
        isActive={meta.isActive}
        isNew={isNew}
        dirty={dirty}
        saving={saving}
        toggling={toggling}
        canUndo={past.current.length > 0}
        canRedo={future.current.length > 0}
        tab={tab}
        onTab={switchTab}
        onSave={save}
        onToggle={toggleActive}
        onUndo={undo}
        onRedo={redo}
        onLayout={runLayout}
        onFit={() => rf.fitView({ padding: 0.25, maxZoom: 1, duration: 300 })}
        onTest={() => (isNew ? toast("Create the workflow first, then you can test it", "info") : setTestOpen(true))}
        testing={testing}
        hasTest={!!trace}
        onClearTest={clearTest}
        onOpenPalette={() => setDrawer("palette")}
        onOpenPanel={() => setDrawer("panel")}
        isMobile={isMobile}
      />

      <Box sx={{ display: "flex", flex: 1, minHeight: 0 }}>
        {!isMobile && tab === "editor" && <Box sx={{ width: LEFT_W, flexShrink: 0, borderRight: "1px solid #e2e8f0" }}>{palette}</Box>}
        {!isMobile && tab === "executions" && meta.id && (
          <Box sx={{ width: 380, flexShrink: 0, borderRight: "1px solid #e2e8f0", bgcolor: "#fff", overflowY: "auto" }}>
            <WorkflowExecutions automationId={meta.id} graph={execGraph || serializeGraph(nodes, edges)} onSelectRun={onSelectRun} refreshKey={refreshKey} />
          </Box>
        )}

        <WfUiContext.Provider value={ui}>
          <WfEdgeActionsContext.Provider value={edgeActions}>
            <WorkflowCanvas
              ref={canvasRef}
              nodes={nodes}
              edges={displayEdges}
              readOnly={readOnly}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onConnectEnd={onConnectEnd}
              isValidConnection={isValidConnection}
              onNodeClick={(id) => {
                setSelectedId(id);
                setRightTab("config");
                if (isMobile && !readOnly) setDrawer("panel");
              }}
              onPaneClick={() => {
                setSelectedId(null);
                setInsertMenu(null);
                if (!trace) setRightTab("config");
              }}
              onEdgeHover={setHoverEdge}
              onNodeDragStart={pushHistory}
              onNodeDragStop={() => setDirty(true)}
              onBeforeDelete={async () => {
                pushHistory();
                return true;
              }}
              onDropNode={addNode}
            />
          </WfEdgeActionsContext.Provider>
        </WfUiContext.Provider>

        {!isMobile && tab === "editor" && <Box sx={{ width: PANEL_W, flexShrink: 0, borderLeft: "1px solid #e2e8f0" }}>{rightContent}</Box>}
      </Box>

      {/* mobile drawers */}
      {isMobile && (
        <>
          <Drawer anchor="left" open={drawer === "palette"} onClose={() => setDrawer(null)} slotProps={{ paper: { sx: { width: 300 } } }}>
            {palette}
          </Drawer>
          <Drawer anchor="right" open={drawer === "panel"} onClose={() => setDrawer(null)} slotProps={{ paper: { sx: { width: "min(100vw, 380px)" } } }}>
            {rightContent}
          </Drawer>
          {tab === "executions" && meta.id && (
            <Drawer anchor="bottom" variant="persistent" open slotProps={{ paper: { sx: { maxHeight: "45vh" } } }}>
              <WorkflowExecutions automationId={meta.id} graph={execGraph || serializeGraph(nodes, edges)} onSelectRun={onSelectRun} refreshKey={refreshKey} />
            </Drawer>
          )}
        </>
      )}

      {/* insert-step menu on an edge */}
      <Menu open={!!insertMenu} anchorEl={insertMenu?.anchor} onClose={() => setInsertMenu(null)} slotProps={{ paper: { sx: { maxHeight: 380, minWidth: 230 } } }}>
        {PALETTE_GROUPS.flatMap((g) => [
          <ListSubheader key={g.title} sx={{ lineHeight: "30px", fontSize: "0.68rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em" }}>
            {g.title}
          </ListSubheader>,
          ...g.types
            .filter((t) => t !== "end")
            .map((t) => (
              <MenuItem key={t} dense onClick={() => insertMenu && insertOnEdge(insertMenu.edgeId, t)}>
                <ListItemIcon sx={{ color: NODE_CATALOG[t].color, minWidth: 30 }}>{NODE_CATALOG[t].icon}</ListItemIcon>
                <ListItemText primary={NODE_CATALOG[t].label} slotProps={{ primary: { sx: { fontSize: "0.8125rem" } } }} />
              </MenuItem>
            )),
        ])}
      </Menu>

      <WorkflowTestDialog open={testOpen} onClose={() => setTestOpen(false)} onRun={runTest} running={testing} />

    </Box>
  );
}

export default function WorkflowEditor(props: WorkflowEditorProps) {
  return (
    <ReactFlowProvider>
      <EditorInner {...props} />
    </ReactFlowProvider>
  );
}
