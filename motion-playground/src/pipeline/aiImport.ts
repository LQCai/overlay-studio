import { newId, type EvidenceKind, type PipelineDoc, type StageId } from "./types";

export type AiImportTarget = "viewpoint" | "proof" | "script" | "voiceover";

const PROOF_LINE = /^(?:[-*]|\d+[.)])\s*(.+)$/;

export function parseAiImport(text: string, target: AiImportTarget): Partial<PipelineDoc> | string {
  const raw = text.trim();
  if (!raw) return "内容是空的";
  switch (target) {
    case "viewpoint":
      return { viewpoint: { claim: raw.split(/\n{2,}/)[0]?.trim() ?? raw, redlines: "" } };
    case "voiceover":
      return { voiceover: { text: raw } };
    case "proof": {
      const items = raw
        .split(/\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
          const m = line.match(PROOF_LINE);
          const claim = (m ? m[1] : line).trim();
          return {
            id: newId("ev"),
            claim,
            source: "",
            kind: "observation" as EvidenceKind,
            verified: false,
          };
        });
      return items.length ? { proof: { items, gaps: "" } } : "没解析出证据列表";
    }
    case "script": {
      const segments = raw
        .split(/\n{2,}/)
        .map((b) => b.trim())
        .filter(Boolean)
        .map((block, i) => {
          const firstLine = block.split("\n")[0] ?? "";
          const titleMatch = firstLine.match(/^#{1,3}\s+(.+)/);
          const title = titleMatch?.[1]?.trim() ?? `段落 ${i + 1}`;
          const draft = titleMatch ? block.split("\n").slice(1).join("\n").trim() : block;
          return {
            id: newId("seg"),
            slotId: "",
            title,
            task: "",
            question: "",
            nextQuestion: "",
            why: "",
            draft,
          };
        });
      return segments.length ? { script: { segments } } : "没解析出段落";
    }
    default:
      return "未知目标";
  }
}

export function mergeAiImport(doc: PipelineDoc, target: AiImportTarget, parsed: Partial<PipelineDoc>): PipelineDoc {
  switch (target) {
    case "viewpoint":
      return { ...doc, viewpoint: { ...doc.viewpoint, claim: parsed.viewpoint?.claim ?? doc.viewpoint.claim } };
    case "voiceover":
      return { ...doc, voiceover: { text: parsed.voiceover?.text ?? doc.voiceover.text } };
    case "proof":
      return {
        ...doc,
        proof: { ...doc.proof, items: [...doc.proof.items, ...(parsed.proof?.items ?? [])] },
      };
    case "script":
      return {
        ...doc,
        script: { ...doc.script, segments: [...doc.script.segments, ...(parsed.script?.segments ?? [])] },
      };
    default:
      return doc;
  }
}

export function importStageForTarget(t: AiImportTarget): StageId {
  if (t === "viewpoint") return "viewpoint";
  if (t === "proof") return "proof";
  if (t === "script") return "script";
  return "voiceover";
}