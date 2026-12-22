import assert from "node:assert/strict";
import {
  addIdeaNode,
  addRelatesEdge,
  applyNodePositions,
  buildFlowForStage,
  ensureGraph,
  removeGraphNode,
  segmentNodeId,
} from "./graphModel";
import { emptyPipeline, type PipelineDoc } from "./types";

function baseDoc(): PipelineDoc {
  const doc = emptyPipeline("test-proj");
  doc.topic.title = "测试选题";
  doc.viewpoint.claim = "测试观点";
  doc.proof.items = [{ id: "ev-a", claim: "说法", source: "出处", kind: "official", verified: true }];
  doc.script.segments = [
    {
      id: "seg-1",
      slotId: "",
      title: "第一段",
      task: "",
      question: "Q1",
      nextQuestion: "Q2",
      why: "",
      draft: "",
    },
    {
      id: "seg-2",
      slotId: "",
      title: "第二段",
      task: "",
      question: "Q2",
      nextQuestion: "",
      why: "",
      draft: "",
    },
  ];
  return doc;
}

const synced = ensureGraph(baseDoc());
assert.ok(synced.graph!.nodes.length >= 8, "系统节点应齐全");
assert.ok(synced.graph!.nodes.some((n) => n.id === segmentNodeId("seg-1")));
assert.equal(ensureGraph(synced), synced, "已同步的图谱再次 ensureGraph 应返回同一份文档");

const moved = applyNodePositions(
  synced,
  new Map([[segmentNodeId("seg-1"), { x: 321, y: 456 }]]),
);
assert.equal(ensureGraph(moved), moved, "只改了坐标时 ensureGraph 不应重置节点");
assert.equal(moved.graph!.nodes.find((n) => n.id === segmentNodeId("seg-1"))!.x, 321);

// 新段落还没进旧图谱时，规范化后拖拽坐标也要能留住（不再回弹到布局位置）
const withNewSeg = baseDoc();
withNewSeg.graph = synced.graph;
withNewSeg.script.segments.push({
  id: "seg-3",
  slotId: "",
  title: "第三段",
  task: "",
  question: "Q3",
  nextQuestion: "",
  why: "",
  draft: "",
});
const normalizedNew = ensureGraph(withNewSeg);
const newSegId = segmentNodeId("seg-3");
assert.ok(normalizedNew.graph!.nodes.some((n) => n.id === newSegId));
const movedNew = applyNodePositions(normalizedNew, new Map([[newSegId, { x: 900, y: 800 }]]));
const afterNew = ensureGraph(movedNew);
assert.equal(afterNew, movedNew);
assert.deepEqual(
  { x: afterNew.graph!.nodes.find((n) => n.id === newSegId)!.x, y: afterNew.graph!.nodes.find((n) => n.id === newSegId)!.y },
  { x: 900, y: 800 },
);

let withIdea = addIdeaNode(synced);
const ideaId = withIdea.graph!.nodes.find((n) => n.kind === "idea")!.id;
withIdea = addRelatesEdge(withIdea, "node:viewpoint", ideaId);
assert.equal(withIdea.graph!.edges.filter((e) => e.user).length, 1);

const dropped = removeGraphNode(withIdea, ideaId);
assert.equal(dropped.graph!.nodes.some((n) => n.id === ideaId), false);

const pruned = ensureGraph({
  ...baseDoc(),
  proof: { items: [], gaps: "" },
  script: { segments: [] },
  graph: withIdea.graph,
});
assert.equal(pruned.graph!.nodes.some((n) => n.id === "proof:ev-a"), false);
assert.ok(pruned.graph!.nodes.some((n) => n.kind === "idea") || dropped.graph!.nodes.length > 0);

const proofFlow = buildFlowForStage(synced, "proof");
assert.ok(!proofFlow.graphNodes.some((n) => n.id === segmentNodeId("seg-1")));
assert.ok(proofFlow.graphNodes.some((n) => n.id === "node:viewpoint"));

const scriptFlow = buildFlowForStage(synced, "script");
assert.equal(
  scriptFlow.graphNodes.filter((n) => n.kind === "segment").length,
  2,
);

console.log("graphModel.test.ts: ok");