/**
 * 编辑台工程进度:流水线九段 + 原有的「视频」「导出」两步,合成一条真实出片顺序。
 *
 * 向导仍是四步(它只管建工程),所以两边的步骤表各给各的,不再共用同一份常量。
 * 完成判定只看「这一步有没有东西」,不看关卡 —— 关卡是软提示,跳过了也不该让进度卡住。
 */
import { PROGRESS_STEPS } from "../overlay/progress";
import { findFramework } from "./frameworks";
import { STAGES, type PipelineDoc, type StageId } from "./types";

export interface ProgressStep {
  title: string;
  hint: string;
  /** 属于流水线哪一段;点一下能直接跳进内容流水线的这一段。视频/导出不在流水线里。 */
  stage?: StageId;
}

const stageStep = (id: StageId): ProgressStep => {
  const s = STAGES.find((x) => x.id === id)!;
  return { title: s.title, hint: s.hint, stage: id };
};

export const STUDIO_STEPS: readonly ProgressStep[] = [
  stageStep("topic"),
  stageStep("viewpoint"),
  stageStep("proof"),
  stageStep("script"),
  stageStep("voiceover"),
  { ...PROGRESS_STEPS[0], stage: "subtitle" },
  { ...PROGRESS_STEPS[1], stage: "arrange" },
  PROGRESS_STEPS[2],
  PROGRESS_STEPS[3],
  stageStep("publish"),
  stageStep("review"),
];

const filled = (v: string | undefined) => Boolean(v?.trim());

/** 选了框架就要把必填槽位都落到段落上,否则脚本只是「有段落」,不算写完。 */
function scriptDone(doc: PipelineDoc | null) {
  const segments = doc?.script.segments ?? [];
  if (!segments.length) return false;
  const fw = findFramework(doc?.script.frameworkId);
  if (!fw) return true;
  return fw.slots
    .filter((slot) => slot.required)
    .every((slot) => segments.some((seg) => seg.slotId === slot.id));
}

/** 这一段有没有东西。完成判定只看「有没有」,不看关卡 —— 关卡是软提示,跳过了也不该让进度卡住。 */
export function stageFilled(doc: PipelineDoc | null, stage: StageId): boolean {
  switch (stage) {
    case "topic":
      return filled(doc?.topic.title);
    case "viewpoint":
      return filled(doc?.viewpoint.claim);
    case "proof":
      return (doc?.proof.items.length ?? 0) > 0;
    case "script":
      return scriptDone(doc);
    case "voiceover":
      return filled(doc?.voiceover.text);
    case "publish":
      return (
        filled(doc?.publish.title) && filled(doc?.publish.description) && filled(doc?.publish.commentPrompt)
      );
    case "review":
      return filled(doc?.review.plays) || filled(doc?.review.notes);
    default:
      return false;
  }
}

export interface StudioProgressInput {
  srtCount: number;
  cardCount: number;
  hasVideo: boolean;
  exported: boolean;
}

export function studioProgressDone(doc: PipelineDoc | null, input: StudioProgressInput): boolean[] {
  return [
    stageFilled(doc, "topic"),
    stageFilled(doc, "viewpoint"),
    stageFilled(doc, "proof"),
    stageFilled(doc, "script"),
    stageFilled(doc, "voiceover"),
    input.srtCount > 0,
    input.cardCount > 0,
    input.hasVideo,
    input.exported,
    stageFilled(doc, "publish"),
    stageFilled(doc, "review"),
  ];
}
