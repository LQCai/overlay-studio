/**
 * 三道软关卡。
 *
 * 故意不阻断:关卡是提示,不是闸门。跳过要写理由,理由跟着工程一起落盘 ——
 * 「这一期为什么没走这道关」本身就是复盘时最值钱的信息,悄悄跳过去等于把它扔了。
 *
 * 检查项都对着稿件里的真实错误来的。比如 G3 的标题 30 字上限是 ep39 自己写的口径,
 * G2 的「段没落在槽位上要写理由」是因为 ep16 的「意外发现故事」这类段本来就不在任何框架里。
 */
import { findFramework } from "./frameworks";
import type { GateId, PipelineDoc } from "./types";

export interface GateIssue {
  rule: string;
  message: string;
}

export interface GateResult {
  id: GateId;
  title: string;
  hint: string;
  issues: GateIssue[];
  /** 填了理由 = 这道关这一期不看 */
  skipped?: string;
}

export const GATES: { id: GateId; title: string; hint: string }[] = [
  { id: "G1", title: "G1 观点", hint: "选题、观点、观点证明是否站得住" },
  { id: "G2", title: "G2 脚本", hint: "框架槽位填满没有、段落之间问得上接得上吗" },
  { id: "G3", title: "G3 发布", hint: "发布物料齐不齐、红线还在不在" },
];

const clip = (s: string) => s.trim().slice(0, 14) || "(没写)";

function checkG1(doc: PipelineDoc): GateIssue[] {
  const out: GateIssue[] = [];
  if (!doc.topic.title.trim()) out.push({ rule: "topic-title", message: "选题还没写标题" });
  if (!doc.topic.contentForm)
    out.push({ rule: "topic-form", message: "内容形式还没选:这一期用 10 种口播结构里的哪一种" });
  if (!doc.viewpoint.claim.trim())
    out.push({ rule: "viewpoint-claim", message: "观点还没写:这一期到底要让人记住哪一句" });
  if (!doc.viewpoint.goal)
    out.push({ rule: "viewpoint-goal", message: "观众看完做什么还没定:理解、认同、收藏、分享还是行动" });
  if (!doc.viewpoint.redlines.trim())
    out.push({ rule: "viewpoint-redlines", message: "红线是空的:哪些话这一期不能说" });
  if (!doc.proof.items.length)
    out.push({ rule: "proof-empty", message: "观点证明一条都没有:观点靠什么站住" });
  for (const it of doc.proof.items) {
    if (!it.claim.trim()) out.push({ rule: "proof-claim", message: "有一条证据没写它支撑哪个说法" });
    if (!it.source.trim()) out.push({ rule: "proof-source", message: `「${clip(it.claim)}」没写来源` });
    if (!it.verified)
      out.push({
        rule: "proof-unverified",
        message: `「${clip(it.claim)}」还没核实:口播里要么别用,要么明说是猜测`,
      });
  }
  return out;
}

function checkG2(doc: PipelineDoc): GateIssue[] {
  const out: GateIssue[] = [];
  const fw = findFramework(doc.script.frameworkId);
  const segs = doc.script.segments;
  if (!segs.length) out.push({ rule: "script-empty", message: "脚本一段都没有" });
  if (fw) {
    for (const slot of fw.slots) {
      if (slot.required && !segs.some((s) => s.slotId === slot.id))
        out.push({
          rule: "slot-missing",
          message: `框架「${fw.name}」的必填槽「${slot.name}」还没有段落`,
        });
    }
  }
  segs.forEach((s, i) => {
    const name = s.title.trim() || `第 ${i + 1} 段`;
    if (fw && !s.slotId && !s.why.trim())
      out.push({ rule: "segment-offslot", message: `${name}没落在任何槽位上,写一句为什么` });
    if (i === 0 && !s.question.trim())
      out.push({ rule: "opening-question", message: "开场要回答的那个问题还没写" });
    if (i < segs.length - 1 && !s.nextQuestion.trim())
      out.push({
        rule: "next-question",
        message: `${name}讲完观众会接着问什么?下一段就是来回答它的`,
      });
  });
  if (!doc.voiceover.text.trim()) out.push({ rule: "voiceover-empty", message: "口播稿还是空的" });
  return out;
}

function checkG3(doc: PipelineDoc): GateIssue[] {
  const out: GateIssue[] = [];
  const title = doc.publish.title.trim();
  if (!title) out.push({ rule: "publish-title", message: "发布标题还没写" });
  else if ([...title].length > 30)
    out.push({ rule: "publish-title-long", message: `标题 ${[...title].length} 字,超过 30 字了` });
  if (!doc.publish.description.trim()) out.push({ rule: "publish-desc", message: "简介还没写" });
  if (!doc.publish.commentPrompt.trim())
    out.push({ rule: "publish-comment", message: "评论区引导还是空的" });
  if (!doc.viewpoint.redlines.trim())
    out.push({ rule: "publish-redlines", message: "红线丢了:发布前对一遍哪些话不能说" });
  return out;
}

export function runGates(doc: PipelineDoc): GateResult[] {
  return GATES.map((g) => {
    const skipped = doc.gateSkips[g.id]?.trim() || undefined;
    const issues = skipped ? [] : g.id === "G1" ? checkG1(doc) : g.id === "G2" ? checkG2(doc) : checkG3(doc);
    return { ...g, issues, skipped };
  });
}
