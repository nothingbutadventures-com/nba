import type { Node, Edge } from "@xyflow/react";
import { NODE_CATALOG, WfGraph, WfNodeData, WfNodeType, WfRun, WfTraceStep } from "./catalog";

export interface WfEdgeData extends Record<string, unknown> {
  label?: string;
  state?: "idle" | "visited" | "dim";
  showAdd?: boolean;
}
export type RFNode = Node<WfNodeData>;
export type RFEdge = Edge<WfEdgeData>;

export const handleOf = (h?: string | null) => (!h || h === "out" ? "out" : h);

export const toRFNodes = (graph: WfGraph): RFNode[] =>
  (graph?.nodes || []).map((n) => ({
    id: n.id,
    type: n.type,
    position: { x: n.position?.x ?? 0, y: n.position?.y ?? 0 },
    data: { ...(n.data?.label ? { label: n.data.label } : {}), config: n.data?.config || {} },
    deletable: n.type !== "trigger",
  }));

export const toRFEdges = (graph: WfGraph): RFEdge[] =>
  (graph?.edges || []).map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle && e.sourceHandle !== "out" ? e.sourceHandle : null,
    type: "wf",
  }));

/** Strip UI-only props — exactly what the API stores */
export const serializeGraph = (nodes: RFNode[], edges: RFEdge[]): WfGraph => ({
  nodes: nodes.map((n) => ({
    id: n.id,
    type: n.type as WfNodeType,
    position: { x: Math.round(n.position.x), y: Math.round(n.position.y) },
    data: { ...(n.data?.label ? { label: n.data.label } : {}), config: n.data?.config || {} },
  })),
  edges: edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    ...(e.sourceHandle && e.sourceHandle !== "out" ? { sourceHandle: e.sourceHandle } : {}),
  })),
});

export const blankGraph = (): WfGraph => ({
  nodes: [{ id: "trigger", type: "trigger", position: { x: 300, y: 0 }, data: { config: { triggerType: "lead_created" } } }],
  edges: [],
});

/** Would connecting source → target create a loop? (i.e. can target already reach source) */
export const wouldCreateCycle = (edges: { source: string; target: string }[], source: string, target: string) => {
  if (source === target) return true;
  const adj: Record<string, string[]> = {};
  edges.forEach((e) => (adj[e.source] = [...(adj[e.source] || []), e.target]));
  const seen = new Set<string>();
  const stack = [target];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === source) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    (adj[cur] || []).forEach((n) => stack.push(n));
  }
  return false;
};

export const connectionProblem = (nodes: RFNode[], edges: RFEdge[], c: { source?: string | null; target?: string | null; sourceHandle?: string | null }): string | null => {
  if (!c.source || !c.target) return "Drop the connection on a node";
  if (c.source === c.target) return "A step can't connect to itself";
  const src = nodes.find((n) => n.id === c.source);
  const tgt = nodes.find((n) => n.id === c.target);
  if (!src || !tgt) return "Unknown step";
  if (tgt.type === "trigger") return "Nothing can connect into the trigger";
  if (src.type === "end") return "A workflow can't continue after an End step";
  const h = handleOf(c.sourceHandle);
  if (edges.some((e) => e.source === c.source && e.target === c.target && handleOf(e.sourceHandle) === h)) return "Those steps are already connected";
  if (wouldCreateCycle(edges, c.source, c.target)) return "That would make the workflow loop back on itself";
  return null;
};

/* ───────── live validation (mirrors backend/services/crm/automationEngine.validateGraph) ───────── */
export interface WfIssue {
  nodeId?: string;
  message: string;
}
export const nodeLabelOf = (n: { type?: string; data?: WfNodeData }) => n.data?.label || NODE_CATALOG[n.type as WfNodeType]?.label || n.type || "Step";

export const localValidate = (nodes: RFNode[], edges: RFEdge[]): { errors: WfIssue[]; warnings: WfIssue[] } => {
  const errors: WfIssue[] = [];
  const warnings: WfIssue[] = [];
  const triggers = nodes.filter((n) => n.type === "trigger");
  if (triggers.length !== 1) errors.push({ message: "A workflow needs exactly one trigger" });
  triggers.forEach((t) => {
    const c = t.data.config || {};
    if (!c.triggerType) errors.push({ nodeId: t.id, message: "Choose what starts this workflow" });
    if (c.triggerType === "score_reached" && !(Number(c.score) > 0)) errors.push({ nodeId: t.id, message: "Trigger: set the score threshold" });
    if (c.triggerType === "schedule" && !(Number(c.every?.amount) > 0)) errors.push({ nodeId: t.id, message: "Trigger: set how often the schedule runs" });
    if (c.triggerType === "lead_inactive" && !(Number(c.days) > 0)) errors.push({ nodeId: t.id, message: "Trigger: set the number of inactive days" });
  });
  for (const n of nodes) {
    const c = n.data.config || {};
    const w = `“${nodeLabelOf(n)}”`;
    const add = (message: string) => errors.push({ nodeId: n.id, message: `${w}: ${message}` });
    switch (n.type) {
      case "send_email": if (!c.subject || !c.html) add("email needs a subject and a body"); break;
      case "wait": if (!(Number(c.amount) > 0)) add("set how long to wait"); break;
      case "add_tag": case "remove_tag": if (!c.tag) add("choose a tag"); break;
      case "change_stage": if (!c.stage) add("choose a stage"); break;
      case "create_task": if (!c.title) add("the task needs a title"); break;
      case "set_field": if (!c.field) add("choose a field to update"); break;
      case "add_note": if (!c.text) add("write the note"); break;
      case "notify_team": if (!c.message) add("write the alert message"); break;
      case "http_request": if (!/^https?:\/\//i.test(c.url || "")) add("enter a full http(s) URL"); break;
      case "condition": if (!c.rules?.length || c.rules.some((r: any) => !r.field || !r.operator)) add("add at least one complete rule"); break;
      case "switch": if (!c.field || !c.cases?.length) add("choose a field and add at least one case"); break;
      case "split": {
        const sum = (c.branches || []).reduce((s: number, b: number) => s + (Number(b) || 0), 0);
        if ((c.branches || []).length < 2 || sum !== 100) add("split needs 2+ branches that add up to 100%");
        break;
      }
      default: break;
    }
    if (n.type !== "trigger" && n.type !== "end" && !edges.some((e) => e.target === n.id)) {
      warnings.push({ nodeId: n.id, message: `${w} isn't connected to anything` });
    }
    if (n.type !== "end" && n.type !== "trigger") {
      const hs = NODE_CATALOG[n.type as WfNodeType]?.handles(c) || [];
      const open = hs.filter((h) => !edges.some((e) => e.source === n.id && handleOf(e.sourceHandle) === h.id));
      if (hs.length > 1 && open.length && edges.some((e) => e.target === n.id)) {
        warnings.push({ nodeId: n.id, message: `${w}: ${open.map((h) => `“${h.label || h.id}”`).join(", ")} path${open.length > 1 ? "s" : ""} end here` });
      }
    }
  }
  return { errors, warnings };
};

/* ───────── execution overlay (test trace / past run) ───────── */
export interface OverlayStep {
  nodeId: string;
  ok: boolean;
  handle?: string;
  type?: string;
}
export interface Overlay {
  kind: "test" | "run";
  nodes: Record<string, { orders: number[]; ok: boolean; current?: boolean }>;
  edges: Record<string, true>;
}

export const buildOverlay = (kind: Overlay["kind"], steps: OverlayStep[], edges: { id: string; source: string; target: string; sourceHandle?: string | null }[], currentId?: string): Overlay => {
  const nodes: Overlay["nodes"] = {};
  steps.forEach((s, i) => {
    const cur = nodes[s.nodeId] || { orders: [], ok: true };
    cur.orders.push(i + 1);
    if (!s.ok) cur.ok = false;
    nodes[s.nodeId] = cur;
  });
  if (currentId && !nodes[currentId]) nodes[currentId] = { orders: [], ok: true, current: true };
  else if (currentId) nodes[currentId].current = true;
  const edgesOut: Overlay["edges"] = {};
  for (const e of edges) {
    if (!nodes[e.source] || !nodes[e.target] || nodes[e.target].orders.length === 0) continue;
    const srcSteps = steps.filter((s) => s.nodeId === e.source);
    const matches = srcSteps.some((s) => s.type === "split" || handleOf(s.handle) === handleOf(e.sourceHandle));
    if (matches) edgesOut[e.id] = true;
  }
  return { kind, nodes, edges: edgesOut };
};

export const stepsFromTrace = (trace: WfTraceStep[]): OverlayStep[] => trace.map((t) => ({ nodeId: t.nodeId, ok: t.ok, handle: t.handle, type: t.type }));

export const stepsFromRun = (run: WfRun): OverlayStep[] => {
  const all = [...(run.log || []), ...(run.branches || []).flatMap((b) => b.log || [])].filter((l) => l.nodeId);
  return all.map((l) => ({ nodeId: l.nodeId as string, ok: l.ok !== false, handle: l.handle, type: l.type }));
};

const handleRank = (h?: string | null) => {
  const v = handleOf(h);
  if (v === "true") return 0;
  if (v === "false") return 1;
  if (v === "default") return 999;
  const m = v.match(/_(\d+)$/);
  return m ? Number(m[1]) : 0;
};
export const edgeRank = (e: { sourceHandle?: string | null }) => handleRank(e.sourceHandle);
