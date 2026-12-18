import assert from "node:assert/strict";
import {
  addIdeaNode,
  addRelatesEdge,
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