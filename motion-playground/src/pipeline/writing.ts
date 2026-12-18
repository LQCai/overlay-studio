/**
 * 写作流程：定稿门槛、口播合成、导出、软依赖提示。
 */
import { reviewClaim } from "./flowcheck";
import { derivedEdges } from "./graphModel";
import type { PipelineDoc, StageId } from "./types";

export type WritingStatus = "draft" | "ready_to_shoot";

export type ReviewCheckId =
  | "topic_title"
  | "viewpoint_claim"
  | "viewpoint_review"
  | "proof_verified"
  | "script_flow"
  | "voiceover_readable";

export const REVIEW_CHECKS: readonly { id: ReviewCheckId; label: string; stage: StageId }[] = [
  { id: "topic_title", label: "选题标题已写清", stage: "topic" },
  { id: "viewpoint_claim", label: "一句话观点已确定", stage: "viewpoint" },
  { id: "viewpoint_review", label: "命题审查无红线（或已收窄）", stage: "viewpoint" },
  { id: "proof_verified", label: "至少一条证据已核实", stage: "proof" },
  { id: "script_flow", label: "段落问题链衔接正常", stage: "script" },
  { id: "voiceover_readable", label: "口播全文能直接念", stage: "voiceover" },
];

export function stageSoftHints(doc: PipelineDoc, target: StageId): string[] {
  const hints: string[] = [];
  const filled = (s: string | undefined) => Boolean(s?.trim());
  if ((target === "proof" || target === "script" || target === "voiceover") && !filled(doc.viewpoint.claim)) {
    hints.push("还没写观点：证明和脚本最好先挂一句核心主张。");
  }
  if ((target === "script" || target === "voiceover") && doc.proof.items.length === 0) {
    hints.push("还没有证据条目：口播里的判断最好能在「观点证明」里找到出处。");
  }
  if (target === "voiceover" && doc.script.segments.length === 0) {
    hints.push("脚本还没分段：可先在脚本步写好段落草稿，再一键合成口播。");
  }
  return hints;
}

export function composeVoiceoverText(doc: PipelineDoc): string {
  return doc.script.segments
    .map((s) => s.draft.trim())
    .filter(Boolean)
    .join("\n\n");
}

export function syncVoiceoverFromSegments(doc: PipelineDoc): PipelineDoc {
  return { ...doc, voiceover: { text: composeVoiceoverText(doc) } };
}

export function scriptFlowBroken(doc: PipelineDoc): boolean {
  return derivedEdges(doc)
    .filter((e) => e.kind === "scriptFlow")
    .some((e) => e.warn);
}

function autoCheck(doc: PipelineDoc, id: ReviewCheckId): boolean {
  switch (id) {
    case "topic_title":
      return Boolean(doc.topic.title.trim());
    case "viewpoint_claim":
      return Boolean(doc.viewpoint.claim.trim());
    case "viewpoint_review":
      return reviewClaim(doc.viewpoint.claim).length === 0;
    case "proof_verified":
      return doc.proof.items.some((it) => it.verified && it.claim.trim());
    case "script_flow":
      return doc.script.segments.length > 0 && !scriptFlowBroken(doc);
    case "voiceover_readable": {
      const t = doc.voiceover.text.trim() || composeVoiceoverText(doc);
      return t.length >= 20;
    }
    default:
      return false;
  }
}

export function reviewCheckState(doc: PipelineDoc) {
  const manual = doc.writing?.review ?? {};
  return REVIEW_CHECKS.map((c) => {
    const auto = autoCheck(doc, c.id);
    const m = manual[c.id];
    const ok = m === true ? true : m === false ? false : auto;
    return { ...c, ok, manual: m !== undefined };
  });
}

export function setReviewManual(doc: PipelineDoc, id: ReviewCheckId, ok: boolean | undefined): PipelineDoc {
  const prev = doc.writing?.review ?? {};
  const next = { ...prev };
  if (ok === undefined) delete next[id];
  else next[id] = ok;
  return { ...doc, writing: { status: doc.writing?.status ?? "draft", review: next } };
}

export function readyToShootBlockers(doc: PipelineDoc): string[] {
  return reviewCheckState(doc)
    .filter((r) => !r.ok)
    .map((r) => r.label);
}

export function setWritingStatus(doc: PipelineDoc, status: WritingStatus): PipelineDoc {
  if (status === "ready_to_shoot" && readyToShootBlockers(doc).length) return doc;
  return { ...doc, writing: { ...doc.writing, status, review: doc.writing?.review ?? {} } };
}

export function exportWritingMarkdown(doc: PipelineDoc): string {
  const lines: string[] = [`# ${doc.topic.title.trim() || "未命名选题"}`, ""];
  if (doc.viewpoint.claim.trim()) lines.push("## 观点", doc.viewpoint.claim.trim(), "");
  if (doc.proof.items.length) {
    lines.push("## 证据");
    for (const it of doc.proof.items) {
      lines.push(`- ${it.claim}（${it.verified ? "已核实" : "未核实"} · ${it.source || "无来源"}）`);
    }
    lines.push("");
  }
  if (doc.script.segments.length) {
    lines.push("## 脚本");
    for (const seg of doc.script.segments) {
      lines.push(`### ${seg.title || "段落"}`, seg.draft.trim() || "_(空)_", "");
    }
  }
  const vo = doc.voiceover.text.trim() || composeVoiceoverText(doc);
  if (vo) lines.push("## 口播稿", vo, "");
  return lines.join("\n");
}

export function parseTopicFromMarkdown(text: string): { title: string; note: string } {
  const lines = text.split(/\r?\n/);
  let title = "";
  const body: string[] = [];
  for (const line of lines) {
    const h = line.match(/^#\s+(.+)/);
    if (h && !title) {
      title = h[1].trim();
      continue;
    }
    body.push(line);
  }
  if (!title) {
    const first = lines.find((l) => l.trim());
    title = first?.replace(/^[-*]\s*/, "").trim().slice(0, 80) ?? "";
  }
  return { title, note: body.join("\n").trim().slice(0, 4000) };
}