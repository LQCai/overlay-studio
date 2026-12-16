/**
 * 把已经写好的上游内容整理成一段提示词,拿去让 AI 生成下一段。
 *
 * 这里不做生成,只做整理:每段提示词 = 已经填了什么 + 下一段要什么 + 输出长什么样。
 * 输出格式刻意写成能直接往表单里贴的纯文本,不用 JSON —— 省掉一层「再转一遍格式」。
 *
 * 里面的口径都来自仓库里的真实稿件和 dbs skills:
 * - 字幕行长取自 ep47 的 SRT(97 条,中位 11 字,九成在 17 字以内,最长 25 字);
 * - 「别把个人观察写成平台结论」取自 ep27、ep39;
 * - 「一篇只留一个核心主张」出自 dbs-resonate;「命题别绝对化」出自 dbs-standard-answer;
 * - 开头 = 话题 + Hook + 可信度 出自 dbs-hook;单句 30 字、段落衔接出自 dbs-script-flow。
 */
import { findContentForm } from "./content-forms";
import { findFramework } from "./frameworks";
import { EVIDENCE_KINDS, GOALS, MATERIALS, OPENINGS, ROLES, optionName } from "./options";
import type { PipelineDoc, StageId } from "./types";

/** 每一段整理出来的提示词,是给下一段用的。口播稿之后是字幕对齐。 */
const NEXT: Partial<Record<StageId, StageId>> = {
  topic: "viewpoint",
  viewpoint: "proof",
  proof: "script",
  script: "voiceover",
  voiceover: "subtitle",
};

export function nextStageOf(stage: StageId): StageId | undefined {
  return NEXT[stage];
}

const or = (v: string | undefined) => v?.trim() || "(还没写)";

function topicBlock(doc: PipelineDoc) {
  const form = findContentForm(doc.topic.contentForm);
  const mats = doc.topic.materials
    .map((m) => MATERIALS.find((x) => x.id === m)?.name)
    .filter(Boolean)
    .join("、");
  return [
    "【选题】",
    `标题:${or(doc.topic.title)}`,
    `内容形式:${form ? `${form.name}(适合:${form.scenes.join(" / ")})` : "(还没定)"}`,
    `观众的处境:${or(doc.topic.situation)}`,
    `看完能推进什么:${or(doc.topic.progress)}`,
    `想要的结果:${or(doc.topic.outcome)}`,
    `开头素材:${mats || "(还没盘)"}`,
    `备注:${or(doc.topic.note)}`,
  ].join("\n");
}

function viewpointBlock(doc: PipelineDoc) {
  return [
    "【观点】",
    `一句话观点:${or(doc.viewpoint.claim)}`,
    `观众看完做什么:${optionName(GOALS, doc.viewpoint.goal) ?? "(还没定)"}`,
    `红线:${or(doc.viewpoint.redlines)}`,
  ].join("\n");
}

function proofBlock(doc: PipelineDoc) {
  const items = doc.proof.items.length
    ? doc.proof.items
        .map((it, i) =>
          [
            `证据 ${i + 1}`,
            `  支撑的说法:${or(it.claim)}`,
            `  来源:${or(it.source)}`,
            `  类型:${optionName(EVIDENCE_KINDS, it.kind)}`,
            `  是否核实:${it.verified ? "已核实" : "没核实"}`,
          ].join("\n"),
        )
        .join("\n")
    : "(一条都还没有)";
  return ["【观点证明】", items, `还缺什么:${or(doc.proof.gaps)}`].join("\n");
}

function frameworkBlock(doc: PipelineDoc) {
  const fw = findFramework(doc.script.frameworkId);
  const opening = optionName(OPENINGS, doc.script.openingType) ?? "(还没定)";
  if (!fw) return ["【框架】", "没选框架:自由分段,按观点和证据自己排。", `开场类型:${opening}`].join("\n");
  const slots = fw.slots
    .map(
      (s, i) =>
        [
          `${i + 1}. ${s.name}${s.required ? "" : "(可选)"} — ${s.task} · 占比 ${s.share}`,
          `   句式:${s.pattern}`,
          `   原句(${s.source}):${s.example}`,
          `   反例:${s.antiExample}`,
        ].join("\n"),
    )
    .join("\n");
  return ["【框架】", `${fw.name} ${fw.summary}`, `开场类型:${opening}`, "槽位(按顺序填):", slots].join("\n");
}

function contentFormBlock(doc: PipelineDoc) {
  const form = findContentForm(doc.topic.contentForm);
  if (!form) return "";
  const steps = form.steps.map((s, i) => `${i + 1}. ${s.label}:${s.pattern}`).join("\n");
  return [
    "【内容形式】",
    `${form.name} — ${form.logic}`,
    "话术模板(按顺序填,【】里换成自己的内容):",
    steps,
  ].join("\n");
}

function scriptBlock(doc: PipelineDoc) {
  const segs = doc.script.segments.length
    ? doc.script.segments
        .map((s, i) =>
          [
            `第 ${i + 1} 段 ${s.title || "(没起名)"}`,
            `  功能:${optionName(ROLES, s.role) ?? "(没定)"}`,
            `  任务:${or(s.task)}`,
            `  在回答的问题:${or(s.question)}`,
            `  讲完观众会接着问:${or(s.nextQuestion)}`,
            `  草稿:${or(s.draft)}`,
          ].join("\n"),
        )
        .join("\n")
    : "(一段都还没有)";
  return ["【脚本】", segs].join("\n");
}

const TAIL: Partial<Record<StageId, string>> = {
  viewpoint: [
    "【任务】",
    "1. 给我 3 个候选观点,每个一句话。观点 = 观众看完这一期唯一能记住的那句话。",
    "2. 挑一个你最推荐的,说清它能被什么证据撑住,以及观众看完做什么。",
    "3. 列出这一期的红线:哪些话这一期不能说(平台规则、没核实的数字、容易引战的判断)。",
    "",
    "【要求】",
    "- 口语,像跟朋友讲话。不要书面词,不要鸡汤。",
    "- 一篇只留一个核心主张:其他内容只能是证据、案例、解释或行动建议。",
    "- 命题别绝对化:出现「都、一定、只有、只要、凡是」这类词,先想反例能不能轻易成立;成立就收窄。",
    "- 观点要能被这一期里的案例或数据证明,不能是放到哪一期都成立的万能句。",
    "- 拿不准的地方直接说拿不准,不要替我编。",
    "",
    "【输出格式】",
    "观点:…",
    "目标动作:…(理解 / 认同 / 释然 / 收藏 / 评论 / 分享 / 行动)",
    "红线:",
    "- …",
    "备选:",
    "- …",
  ].join("\n"),
  proof: [
    "【任务】",
    "围绕上面的观点,列出能支撑它的证据。",
    "",
    "【要求】",
    "- 每条证据写清四件事:它支撑哪个说法、来源、类型、核实过没有。",
    "- 来源必须是真的。查不到就写「没找到」,不要编一个看起来合理的来源。",
    "- 区分官方说法和圈内观察,别把个人观察写成平台结论。",
    "- 查过但没找到的,单独列进「还缺什么」。",
    "",
    "【输出格式】",
    "证据 1",
    "支撑的说法:…",
    "来源:…",
    "类型:官方原文 / 行业通行做法 / 我的观察",
    "是否核实:已核实 / 没核实",
    "",
    "还缺什么:…",
  ].join("\n"),
  script: [
    "【任务】",
    "按上面的框架槽位或内容形式的话术模板,把这一期排成段落。",
    "",
    "【要求】",
    "- 槽位按顺序填,每个必填槽位都要有一段。",
    "- 开头必须独立成立(开头 = 话题 + Hook + 可信度):不看标题也懂、5 秒内有抓手、留悬念不直接给答案。",
    "- 每一段都要写清它属于哪种功能(开场 / 背景铺垫 / 论证 / 案例 / 转场 / 高潮 / 结尾),在回答观众心里的哪个问题,以及讲完观众会接着问什么 —— 下一段第一句就是来接住它的。",
    "- 不落在任何槽位上的段也可以写,但要写一句为什么。",
    "- 草稿写短句:单句不超过 30 字,不用「首先 / 其次 / 总而言之」这类书面连接词;先写意思,口播稿那一段再顺。",
    "",
    "【输出格式】",
    "第 1 段",
    "槽位:…",
    "功能:开场",
    "标题:…",
    "在回答的问题:…",
    "讲完观众会接着问:…",
    "草稿:…",
    "",
    "第 2 段",
    "…",
  ].join("\n"),
  voiceover: [
    "【任务】",
    "把上面每一段的草稿连成能直接念的全文。",
    "",
    "【要求】",
    "- 口语,句子短。删掉「首先 / 其次 / 总而言之」这类书面连接词。",
    "- 保留草稿里的具体数字和案例,一个字都不要改;不要新增任何事实。",
    "- 不写时间码。时间以剪辑软件导出的字幕为准。",
    "- 长度按框架给的占比控制,别把某一段写胖。",
    "",
    "【输出格式】",
    "直接给全文,按段落顺序排,不要加小标题。",
  ].join("\n"),
  subtitle: [
    "【任务】",
    "把上面的口播稿按口播节奏切成字幕行。",
    "",
    "【要求】",
    "- 只切分,不改写原话;数字和英文保持原样。",
    "- 每行以 10 到 14 字为主,最长不超过 25 字(这是我现有字幕稿的实测分布:中位 11 字,九成在 17 字以内)。",
    "- 不要写时间码。时间以剪辑软件导出的字幕为准。",
    "",
    "【输出格式】",
    "每行一条,不要编号。",
  ].join("\n"),
};

const HEAD: Partial<Record<StageId, string>> = {
  viewpoint: "我在做一期短视频,选题已经定了,现在要定这一期的观点。",
  proof: "我在做一期短视频,观点已经定了,现在要找能撑住它的证据。",
  script: "我在做一期短视频,选题、观点和证据都定了,现在要排脚本。",
  voiceover: "我在做一期短视频,脚本的段落已经排好了,现在要写成能直接念的口播稿。",
  subtitle: "我在做一期短视频,口播稿已经定了,现在要把它切成字幕行。",
};

/** from = 现在停在哪一段;提示词是给它的下一段用的。 */
export function buildPrompt(doc: PipelineDoc, from: StageId): string {
  const target = NEXT[from];
  if (!target) return "";
  const upstream: string[] = [topicBlock(doc)];
  if (from !== "topic") upstream.push(viewpointBlock(doc));
  if (from === "proof" || from === "script") upstream.push(proofBlock(doc));
  if (from === "script") {
    upstream.push(frameworkBlock(doc));
    const cf = contentFormBlock(doc);
    if (cf) upstream.push(cf);
  }
  if (from === "script" || from === "voiceover") upstream.push(scriptBlock(doc));
  if (from === "voiceover") upstream.push(["【口播稿】", or(doc.voiceover.text)].join("\n"));

  return [HEAD[target], "", ...upstream, "", TAIL[target] ?? ""].join("\n").trim() + "\n";
}
