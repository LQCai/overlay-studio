/**
 * 写作页用到的选项和它们的显示名。表单、提示词都从这里取,两边不会各写一份而走样。
 */
import type { EvidenceKind, MaterialKind, OpeningType, SegmentRole, ViewGoal } from "./types";

export const EVIDENCE_KINDS: { id: EvidenceKind; name: string }[] = [
  { id: "official", name: "官方原文" },
  { id: "practice", name: "行业通行做法" },
  { id: "observation", name: "我的观察" },
];

export const OPENINGS: { id: OpeningType; name: string }[] = [
  { id: "result", name: "结果前置" },
  { id: "count", name: "计数承诺" },
  { id: "question", name: "现象问句" },
  { id: "negate", name: "推翻共识" },
  { id: "time-anchor", name: "时间锚点" },
  { id: "other", name: "其他" },
];

/** dbs-resonate:文稿希望受众完成什么主要动作 */
export const GOALS: { id: ViewGoal; name: string }[] = [
  { id: "understand", name: "理解" },
  { id: "agree", name: "认同" },
  { id: "relief", name: "释然" },
  { id: "save", name: "收藏" },
  { id: "comment", name: "评论" },
  { id: "share", name: "分享" },
  { id: "action", name: "行动" },
];

/** dbs-hook:开头素材盘点的五类(有没有冲击力的数据 / 转变故事 / 金句 / 权威背书 / 痛点共鸣) */
export const MATERIALS: { id: MaterialKind; name: string; desc: string }[] = [
  { id: "data", name: "有冲击力的数据", desc: "大数字、对比数字、百分比" },
  { id: "story", name: "转变故事", desc: "之前 vs 之后,反差越大越好" },
  { id: "quote", name: "金句", desc: "能独立成立、有记忆点、可传播" },
  { id: "authority", name: "权威背书", desc: "人物、机构、成绩" },
  { id: "pain", name: "痛点共鸣", desc: "目标人群的焦虑、常见的错误做法" },
];

/** dbs-script-flow:每段的段落功能 */
export const ROLES: { id: SegmentRole; name: string }[] = [
  { id: "opening", name: "开场" },
  { id: "background", name: "背景铺垫" },
  { id: "argument", name: "论证" },
  { id: "case", name: "案例" },
  { id: "transition", name: "转场" },
  { id: "climax", name: "高潮" },
  { id: "ending", name: "结尾" },
];

export function optionName<T extends string>(
  list: readonly { id: T; name: string }[],
  id: T | undefined,
): string | undefined {
  return id ? list.find((x) => x.id === id)?.name : undefined;
}
