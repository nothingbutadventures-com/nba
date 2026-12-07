import { RFEdge, RFNode, edgeRank } from "./workflowUtils";

const COL_W = 300;
const ROW_H = 170;

/**
 * Layered top-down auto layout (no dependencies).
 * Layer = longest path from the trigger; order inside a layer via two barycenter sweeps.
 */
export function autoLayout(nodes: RFNode[], edges: RFEdge[]): Record<string, { x: number; y: number }> {
  const ids = nodes.map((n) => n.id);
  const out: Record<string, RFEdge[]> = {};
  const incoming: Record<string, string[]> = {};
  edges.forEach((e) => {
    (out[e.source] = out[e.source] || []).push(e);
    (incoming[e.target] = incoming[e.target] || []).push(e.source);
  });
  Object.values(out).forEach((l) => l.sort((a, b) => edgeRank(a) - edgeRank(b)));

  // longest-path layering via memoised DFS (graph is a DAG)
  const layer: Record<string, number> = {};
  const visiting = new Set<string>();
  const depth = (id: string): number => {
    if (layer[id] !== undefined) return layer[id];
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const parents = incoming[id] || [];
    layer[id] = parents.length ? Math.max(...parents.map(depth)) + 1 : 0;
    visiting.delete(id);
    return layer[id];
  };
  ids.forEach(depth);

  const maxLayer = Math.max(0, ...Object.values(layer));
  const layers: string[][] = Array.from({ length: maxLayer + 1 }, () => []);
  // initial order: DFS discovery from roots so siblings stay in handle order
  const seen = new Set<string>();
  const roots = nodes.filter((n) => !(incoming[n.id] || []).length).map((n) => n.id);
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    layers[layer[id]].push(id);
    (out[id] || []).forEach((e) => visit(e.target));
  };
  roots.forEach(visit);
  ids.forEach(visit);

  const xIndex: Record<string, number> = {};
  const reindex = () => layers.forEach((l) => l.forEach((id, i) => (xIndex[id] = i - (l.length - 1) / 2)));
  reindex();
  const sweep = (down: boolean) => {
    const order = down ? layers.map((_, i) => i).slice(1) : layers.map((_, i) => i).slice(0, -1).reverse();
    for (const li of order) {
      const bary = (id: string) => {
        const nbrs = down ? incoming[id] || [] : (out[id] || []).map((e) => e.target);
        const rel = nbrs.filter((n) => layer[n] !== undefined);
        return rel.length ? rel.reduce((s, n) => s + xIndex[n], 0) / rel.length : xIndex[id];
      };
      layers[li].sort((a, b) => bary(a) - bary(b) || layers[li].indexOf(a) - layers[li].indexOf(b));
      layers[li].forEach((id, i) => (xIndex[id] = i - (layers[li].length - 1) / 2));
    }
  };
  sweep(true);
  sweep(false);
  sweep(true);

  const pos: Record<string, { x: number; y: number }> = {};
  layers.forEach((l, li) => l.forEach((id) => (pos[id] = { x: Math.round(xIndex[id] * COL_W), y: li * ROW_H })));
  // shift so the trigger sits at x=300 (matches blank graph / recipes)
  const trig = nodes.find((n) => n.type === "trigger");
  const dx = trig ? 300 - pos[trig.id].x : 0;
  Object.values(pos).forEach((p) => (p.x += dx));
  return pos;
}
