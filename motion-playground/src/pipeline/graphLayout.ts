import dagre from "@dagrejs/dagre";
import type { PipelineGraphNode } from "./types";

const NODE_W = 224;
const NODE_H = 156;

/** 给一批还没有坐标的节点做从左到右分层布局。 */
export function layoutNodes(
  nodes: PipelineGraphNode[],
  edges: { source: string; target: string }[],
): PipelineGraphNode[] {
  if (!nodes.length) return nodes;
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: "LR", nodesep: 28, ranksep: 56, marginx: 24, marginy: 24 });
  for (const n of nodes) {
    g.setNode(n.id, { width: NODE_W, height: NODE_H });
  }
  for (const e of edges) {
    if (g.hasNode(e.source) && g.hasNode(e.target)) g.setEdge(e.source, e.target);
  }
  dagre.layout(g);
  return nodes.map((n) => {
    const p = g.node(n.id);
    if (!p) return n;
    return { ...n, x: p.x - NODE_W / 2, y: p.y - NODE_H / 2 };
  });
}

export const GRAPH_NODE_SIZE = { width: NODE_W, height: NODE_H };