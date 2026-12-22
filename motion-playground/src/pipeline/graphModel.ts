/**
 * 观点关联图:从 PipelineDoc 派生节点/边,同步画布状态,诊断断链。
 */
import { findContentForm } from "./content-forms";
import { reviewClaim } from "./flowcheck";
import { layoutNodes } from "./graphLayout";
import { GOALS, MATERIALS, optionName } from "./options";
import {
  WRITING_STAGE_IDS,
  STAGES,
  newId,
  type GraphEdgeKind,
  type PipelineDoc,
  type PipelineGraph,
  type PipelineGraphEdge,
  type PipelineGraphNode,
  type StageId,
} from "./types";

export type FlowNodeData = {
  kind: PipelineGraphNode["kind"];
  title: string;
  subtitle?: string;
  stageId?: StageId;
  ref?: string;
  warnings: string[];
  editable?: boolean;
};

export type DerivedEdge = {
  id: string;
  source: string;
  target: string;
  kind: GraphEdgeKind;
  warn?: boolean;
};

export function stageNodeId(stage: StageId) {
  return `stage:${stage}`;
}

export function proofNodeId(ref: string) {
  return `proof:${ref}`;
}

export function segmentNodeId(ref: string) {
  return `seg:${ref}`;
}

const clip = (s: string, n = 48) => {
  const t = s.trim();
  if (t.length <= n) return t;
  return `${t.slice(0, n)}…`;
};

function requiredSystemNodes(doc: PipelineDoc): Omit<PipelineGraphNode, "x" | "y">[] {
  const nodes: Omit<PipelineGraphNode, "x" | "y">[] = [];
  for (const stage of WRITING_STAGE_IDS) {
    nodes.push({ id: stageNodeId(stage), kind: "stage", ref: stage });
  }
  nodes.push({ id: "node:topic", kind: "topic" });
  nodes.push({ id: "node:viewpoint", kind: "viewpoint" });
  nodes.push({ id: "node:voiceover", kind: "voiceover" });
  for (const it of doc.proof.items) {
    nodes.push({ id: proofNodeId(it.id), kind: "proofItem", ref: it.id });
  }
  for (const seg of doc.script.segments) {
    nodes.push({ id: segmentNodeId(seg.id), kind: "segment", ref: seg.id });
  }
  return nodes;
}

export function derivedEdges(doc: PipelineDoc): DerivedEdge[] {
  const out: DerivedEdge[] = [];
  const order: StageId[] = ["topic", "viewpoint", "proof", "script", "voiceover"];
  for (let i = 0; i < order.length - 1; i++) {
    const a = stageNodeId(order[i]);
    const b = stageNodeId(order[i + 1]);
    out.push({ id: `pe:${a}->${b}`, source: a, target: b, kind: "pipelineOrder" });
  }
  const contains: [string, string][] = [
    [stageNodeId("topic"), "node:topic"],
    [stageNodeId("viewpoint"), "node:viewpoint"],
    [stageNodeId("voiceover"), "node:voiceover"],
  ];
  for (const [p, c] of contains) {
    out.push({ id: `pe:${p}->${c}`, source: p, target: c, kind: "stageContains" });
  }
  for (const it of doc.proof.items) {
    out.push({
      id: `pe:view->${it.id}`,
      source: "node:viewpoint",
      target: proofNodeId(it.id),
      kind: "supports",
    });
  }
  const segs = doc.script.segments;
  for (let i = 0; i < segs.length; i++) {
    out.push({
      id: `pe:script->${segs[i].id}`,
      source: stageNodeId("script"),
      target: segmentNodeId(segs[i].id),
      kind: "stageContains",
    });
    if (i > 0) {
      const prev = segs[i - 1];
      const cur = segs[i];
      const linked =
        prev.nextQuestion.trim() && cur.question.trim() && prev.nextQuestion.trim() === cur.question.trim();
      out.push({
        id: `pe:flow:${prev.id}->${cur.id}`,
        source: segmentNodeId(prev.id),
        target: segmentNodeId(cur.id),
        kind: "scriptFlow",
        warn: !linked,
      });
    }
  }
  if (segs.length) {
    out.push({
      id: `pe:script->vo`,
      source: stageNodeId("script"),
      target: stageNodeId("voiceover"),
      kind: "pipelineOrder",
    });
  }
  return out;
}

function layoutSpecEdges(doc: PipelineDoc): { source: string; target: string }[] {
  return derivedEdges(doc).map((e) => ({ source: e.source, target: e.target }));
}

/** 补齐系统节点与坐标,删掉已无 ref 的节点,保留 idea 与用户边。重复调用时若结构没变返回原对象。 */
export function ensureGraph(doc: PipelineDoc): PipelineDoc {
  const prev = doc.graph;
  const prevNodes = prev?.nodes ?? [];
  const prevEdges = prev?.edges ?? [];
  const required = requiredSystemNodes(doc);
  let changed = !prev;
  const kept: PipelineGraphNode[] = [];

  const byId = new Map(prevNodes.map((n) => [n.id, n]));
  if (byId.size !== prevNodes.length) changed = true;
  const keptIds = new Set<string>();
  const isNew = new Set<string>();
  for (const spec of required) {
    const old = byId.get(spec.id);
    if (!old) {
      changed = true;
      isNew.add(spec.id);
      kept.push({ ...spec, x: 0, y: 0 });
    } else {
      const sameShape = old.kind === spec.kind && old.ref === spec.ref;
      if (!sameShape) changed = true;
      kept.push(sameShape ? old : { ...old, kind: spec.kind, ref: spec.ref });
    }
    keptIds.add(spec.id);
  }
  for (const n of prevNodes) {
    if (keptIds.has(n.id)) continue;
    if (n.kind === "idea" || n.kind === "branch") {
      kept.push(n);
      keptIds.add(n.id);
    } else {
      changed = true;
    }
  }

  if (isNew.size > 0) {
    const laid = layoutNodes(kept, layoutSpecEdges(doc));
    const laidMap = new Map(laid.map((n) => [n.id, n]));
    for (let i = 0; i < kept.length; i++) {
      if (isNew.has(kept[i].id)) {
        const L = laidMap.get(kept[i].id);
        if (L) kept[i] = { ...kept[i], x: L.x, y: L.y };
      }
    }
    changed = true;
  } else if (kept.every((n) => n.x === 0 && n.y === 0)) {
    const laid = layoutNodes(kept, layoutSpecEdges(doc));
    for (let i = 0; i < kept.length; i++) {
      kept[i] = { ...kept[i], ...laid[i] };
    }
    changed = true;
  }

  const userEdges = prevEdges.filter((e) => e.user);
  if (userEdges.length !== prevEdges.length) changed = true;
  if (prevNodes.length !== kept.length) changed = true;
  else {
    for (let i = 0; i < kept.length; i++) {
      if (prevNodes[i] !== kept[i]) {
        changed = true;
        break;
      }
    }
  }

  if (!changed) return doc;
  return {
    ...doc,
    graph: { version: 1, nodes: kept, edges: userEdges },
  };
}

export function nodeLabel(doc: PipelineDoc, node: PipelineGraphNode): FlowNodeData {
  const warnings: string[] = [];
  let title = node.id;
  let subtitle: string | undefined;
  let stageId: StageId | undefined;
  let editable = false;

  switch (node.kind) {
    case "stage": {
      const s = node.ref as StageId;
      stageId = s;
      title = STAGES.find((x) => x.id === s)?.title ?? s;
      subtitle = STAGES.find((x) => x.id === s)?.hint;
      break;
    }
    case "topic": {
      stageId = "topic";
      title = clip(doc.topic.title) || "选题标题";
      const form = findContentForm(doc.topic.contentForm);
      subtitle = form ? form.name : "还没选内容形式";
      const mat = doc.topic.materials.length;
      if (mat < 3) warnings.push(`开头素材 ${mat}/5，偏少`);
      break;
    }
    case "viewpoint": {
      stageId = "viewpoint";
      title = clip(doc.viewpoint.claim, 56) || "一句话观点";
      subtitle = optionName(GOALS, doc.viewpoint.goal) ?? "观众动作没定";
      warnings.push(...reviewClaim(doc.viewpoint.claim));
      editable = true;
      break;
    }
    case "voiceover": {
      stageId = "voiceover";
      const t = doc.voiceover.text.trim();
      title = t ? clip(t.replace(/\s+/g, " "), 40) : "口播稿";
      subtitle = t ? `${t.length} 字` : "还没写";
      break;
    }
    case "proofItem": {
      stageId = "proof";
      const it = doc.proof.items.find((x) => x.id === node.ref);
      title = clip(it?.claim ?? "") || "证据";
      subtitle = it?.verified ? "已核实" : "未核实";
      if (it && !it.verified) warnings.push("证据还没核实");
      editable = true;
      break;
    }
    case "segment": {
      stageId = "script";
      const seg = doc.script.segments.find((x) => x.id === node.ref);
      title = seg?.title?.trim() || `段落`;
      subtitle = clip(seg?.question ?? "", 40) || "还没写「在回答的问题」";
      editable = true;
      break;
    }
    case "idea": {
      title = clip(node.text ?? "", 60) || "构思便利贴";
      subtitle = "不进口播";
      editable = true;
      break;
    }
    default:
      title = node.kind;
  }

  return { kind: node.kind, title, subtitle, stageId, ref: node.ref, warnings, editable };
}

export function buildFlow(doc: PipelineDoc): {
  graphNodes: PipelineGraphNode[];
  derived: DerivedEdge[];
  userEdges: PipelineGraphEdge[];
} {
  const synced = ensureGraph(doc);
  const graphNodes = synced.graph!.nodes;
  const derived = derivedEdges(doc);
  const userEdges = synced.graph!.edges;
  return { graphNodes, derived, userEdges };
}

/** 当前写作步在画布上应出现的系统节点 id（不含便利贴）。 */
export function systemNodeIdsForStage(doc: PipelineDoc, stage: StageId): Set<string> {
  const ids = new Set<string>();
  switch (stage) {
    case "topic":
      ids.add(stageNodeId("topic"));
      ids.add("node:topic");
      break;
    case "viewpoint":
      ids.add(stageNodeId("viewpoint"));
      ids.add("node:viewpoint");
      break;
    case "proof":
      ids.add(stageNodeId("proof"));
      ids.add("node:viewpoint");
      for (const it of doc.proof.items) ids.add(proofNodeId(it.id));
      break;
    case "script":
      ids.add(stageNodeId("script"));
      for (const seg of doc.script.segments) ids.add(segmentNodeId(seg.id));
      break;
    case "voiceover":
      ids.add(stageNodeId("voiceover"));
      ids.add("node:voiceover");
      break;
    default:
      break;
  }
  return ids;
}

function ideaNodesForStage(
  graph: PipelineGraph,
  stage: StageId,
  scope: Set<string>,
): PipelineGraphNode[] {
  const ideas = graph.nodes.filter((n) => n.kind === "idea");
  const user = graph.edges.filter((e) => e.user);
  return ideas.filter((idea) => {
    if (scope.has(idea.id)) return true;
    if (idea.ref === stage) return true;
    return user.some(
      (e) =>
        (e.source === idea.id && scope.has(e.target)) ||
        (e.target === idea.id && scope.has(e.source)),
    );
  });
}

function derivedEdgesForStage(doc: PipelineDoc, stage: StageId, scope: Set<string>): DerivedEdge[] {
  const base = derivedEdges(doc).filter((e) => scope.has(e.source) && scope.has(e.target));
  if (stage === "proof") {
    for (const it of doc.proof.items) {
      const cid = proofNodeId(it.id);
      if (scope.has(cid)) {
        base.push({
          id: `pe:${stageNodeId("proof")}->${cid}`,
          source: stageNodeId("proof"),
          target: cid,
          kind: "stageContains",
        });
      }
    }
  }
  return base;
}

/** 只构建「当前步」子图，不再把五步整张图塞进一块画布。 */
export function buildFlowForStage(
  doc: PipelineDoc,
  stage: StageId,
): {
  graphNodes: PipelineGraphNode[];
  derived: DerivedEdge[];
  userEdges: PipelineGraphEdge[];
} {
  const synced = ensureGraph(doc);
  const graph = synced.graph!;
  const scope = systemNodeIdsForStage(doc, stage);
  for (const idea of ideaNodesForStage(graph, stage, scope)) scope.add(idea.id);

  const graphNodes = graph.nodes.filter((n) => scope.has(n.id));
  const derived = derivedEdgesForStage(doc, stage, scope);
  const userEdges = graph.edges.filter(
    (e) => e.user && scope.has(e.source) && scope.has(e.target),
  );
  return { graphNodes, derived, userEdges };
}

export function applyNodePositions(
  doc: PipelineDoc,
  positions: Map<string, { x: number; y: number }>,
): PipelineDoc {
  if (!doc.graph) return doc;
  const nodes = doc.graph.nodes.map((n) => {
    const p = positions.get(n.id);
    return p ? { ...n, x: p.x, y: p.y } : n;
  });
  return { ...doc, graph: { ...doc.graph, nodes } };
}

export function addIdeaNode(
  doc: PipelineDoc,
  at?: { x: number; y: number },
  scopeStage?: StageId,
): PipelineDoc {
  const base = ensureGraph(doc);
  const id = `idea:${newId("idea")}`;
  const node: PipelineGraphNode = {
    id,
    kind: "idea",
    ref: scopeStage,
    x: at?.x ?? 120,
    y: at?.y ?? 120,
    text: "",
  };
  const graph = base.graph!;
  return {
    ...base,
    graph: { ...graph, nodes: [...graph.nodes, node] },
  };
}

export function addRelatesEdge(doc: PipelineDoc, source: string, target: string): PipelineDoc {
  const base = ensureGraph(doc);
  const graph = base.graph!;
  const id = `ge:${newId("rel")}`;
  const edge: PipelineGraphEdge = {
    id,
    source,
    target,
    kind: "relates",
    user: true,
  };
  return { ...base, graph: { ...graph, edges: [...graph.edges, edge] } };
}

export function removeGraphNode(doc: PipelineDoc, nodeId: string): PipelineDoc {
  if (!doc.graph) return doc;
  const n = doc.graph.nodes.find((x) => x.id === nodeId);
  if (!n || n.kind !== "idea") return doc;
  return {
    ...doc,
    graph: {
      ...doc.graph,
      nodes: doc.graph.nodes.filter((x) => x.id !== nodeId),
      edges: doc.graph.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
    },
  };
}

export function removeUserEdge(doc: PipelineDoc, edgeId: string): PipelineDoc {
  if (!doc.graph) return doc;
  return {
    ...doc,
    graph: {
      ...doc.graph,
      edges: doc.graph.edges.filter((e) => e.id !== edgeId),
    },
  };
}

export function updateIdeaText(doc: PipelineDoc, nodeId: string, text: string): PipelineDoc {
  if (!doc.graph) return doc;
  return {
    ...doc,
    graph: {
      ...doc.graph,
      nodes: doc.graph.nodes.map((n) => (n.id === nodeId ? { ...n, text } : n)),
    },
  };
}

export function updateSegmentBrief(
  doc: PipelineDoc,
  segmentId: string,
  patch: { title?: string; question?: string },
): PipelineDoc {
  return {
    ...doc,
    script: {
      ...doc.script,
      segments: doc.script.segments.map((s) =>
        s.id === segmentId ? { ...s, ...patch } : s,
      ),
    },
  };
}

export function updateViewpointClaim(doc: PipelineDoc, claim: string): PipelineDoc {
  return { ...doc, viewpoint: { ...doc.viewpoint, claim } };
}

export function stageForGraphNode(nodeId: string, data: FlowNodeData): StageId | undefined {
  if (data.stageId) return data.stageId;
  if (nodeId.startsWith("stage:")) return nodeId.slice(6) as StageId;
  return undefined;
}

export type GraphFormFocus = {
  stage: StageId;
  nodeId: string;
  kind: PipelineGraphNode["kind"];
  ref?: string;
};

export function graphSelectionToFormFocus(
  nodeId: string,
  data: FlowNodeData,
  fallbackStage: StageId,
): GraphFormFocus {
  const stage = stageForGraphNode(nodeId, data) ?? fallbackStage;
  return { stage, nodeId, kind: data.kind, ref: data.ref };
}

export function materialSummary(doc: PipelineDoc) {
  return doc.topic.materials
    .map((m) => MATERIALS.find((x) => x.id === m)?.name)
    .filter(Boolean)
    .join("、");
}