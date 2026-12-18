import { ensureGraph } from "./graphModel";
import { mergeAiImport, parseAiImport, type AiImportTarget } from "./aiImport";
import { setWritingStatus, syncVoiceoverFromSegments, type WritingStatus } from "./writing";
import type { PipelineDoc, ProofItem, ScriptSegment } from "./types";

export const PIPELINE_AGENT_TOOL_NAMES = [
  "pipeline_get_snapshot",
  "pipeline_patch_topic",
  "pipeline_patch_viewpoint",
  "pipeline_add_proof_items",
  "pipeline_patch_script_segments",
  "pipeline_set_voiceover",
  "pipeline_sync_voiceover_from_segments",
  "pipeline_import_ai_block",
  "pipeline_set_writing_status",
  "pipeline_ensure_graph",
] as const;

export type PipelineAgentToolName = (typeof PIPELINE_AGENT_TOOL_NAMES)[number];
export type AgentResult = { doc: PipelineDoc } | { error: string };

export function applyPipelineAgentTool(
  doc: PipelineDoc,
  tool: PipelineAgentToolName,
  args: Record<string, unknown>,
): AgentResult {
  switch (tool) {
    case "pipeline_get_snapshot":
      return { doc };
    case "pipeline_patch_topic":
      return {
        doc: {
          ...doc,
          topic: {
            ...doc.topic,
            title: typeof args.title === "string" ? args.title : doc.topic.title,
            note: typeof args.note === "string" ? args.note : doc.topic.note,
          },
        },
      };
    case "pipeline_patch_viewpoint":
      return {
        doc: {
          ...doc,
          viewpoint: {
            ...doc.viewpoint,
            claim: typeof args.claim === "string" ? args.claim : doc.viewpoint.claim,
          },
        },
      };
    case "pipeline_add_proof_items": {
      const items = Array.isArray(args.items) ? (args.items as ProofItem[]) : [];
      return { doc: { ...doc, proof: { ...doc.proof, items: [...doc.proof.items, ...items] } } };
    }
    case "pipeline_patch_script_segments": {
      const segments = Array.isArray(args.segments) ? (args.segments as ScriptSegment[]) : doc.script.segments;
      return { doc: { ...doc, script: { ...doc.script, segments } } };
    }
    case "pipeline_set_voiceover":
      return {
        doc: { ...doc, voiceover: { text: typeof args.text === "string" ? args.text : doc.voiceover.text } },
      };
    case "pipeline_sync_voiceover_from_segments":
      return { doc: syncVoiceoverFromSegments(doc) };
    case "pipeline_import_ai_block": {
      const target = args.target as AiImportTarget;
      const parsed = parseAiImport(typeof args.text === "string" ? args.text : "", target);
      if (typeof parsed === "string") return { error: parsed };
      return { doc: mergeAiImport(doc, target, parsed) };
    }
    case "pipeline_set_writing_status": {
      const status = args.status as WritingStatus;
      if (status !== "draft" && status !== "ready_to_shoot") return { error: "status 无效" };
      const next = setWritingStatus(doc, status);
      if (status === "ready_to_shoot" && next.writing?.status !== "ready_to_shoot") {
        return { error: "定稿条件未满足" };
      }
      return { doc: next };
    }
    case "pipeline_ensure_graph":
      return { doc: ensureGraph(doc) };
    default:
      return { error: "未知工具" };
  }
}

export const PIPELINE_AGENT_TOOL_DOCS: Record<PipelineAgentToolName, string> = {
  pipeline_get_snapshot: "读取流水线摘要",
  pipeline_patch_topic: "改选题",
  pipeline_patch_viewpoint: "改观点",
  pipeline_add_proof_items: "追加证据",
  pipeline_patch_script_segments: "替换段落数组",
  pipeline_set_voiceover: "设置口播全文",
  pipeline_sync_voiceover_from_segments: "段落合成口播",
  pipeline_import_ai_block: "解析粘贴块并合并",
  pipeline_set_writing_status: "draft | ready_to_shoot",
  pipeline_ensure_graph: "补齐图谱",
};