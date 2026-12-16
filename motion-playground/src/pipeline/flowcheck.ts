/**
 * 写作页的实时小检查。口径来自 dbs skills,只是提示,不改字、不拦人:
 * - 命题审查(dbs-standard-answer):检查绝对化词(都、一定、只有、只要、凡是…);
 * - 口播流畅度(dbs-script-flow):单句超过 30 字要警惕;删书面连接词。
 */

const ABSOLUTE_WORDS = ["都", "只有", "只要", "凡是", "绝对", "必然", "永远", "从不", "所有", "肯定"];

export function reviewClaim(claim: string): string[] {
  const hits = ABSOLUTE_WORDS.filter((w) => claim.includes(w));
  // 「不一定」是在收窄,不算绝对化
  if (/(?<!不)一定/.test(claim)) hits.push("一定");
  if (!hits.length) return [];
  return [
    `命题审查(dbs-standard-answer):出现绝对化词「${hits.join("、")}」。反例能轻易成立吗?能就收窄成有边界的说法。`,
  ];
}

const LONG_SENTENCE = 30;
const BOOKISH_WORDS = [
  "首先",
  "其次",
  "再次",
  "总而言之",
  "综上所述",
  "值得注意的是",
  "基于以上分析",
  "显而易见",
  "众所周知",
  "由此可见",
  "换言之",
  "与此同时",
  "针对",
  "鉴于",
];

const sentenceLen = (s: string) => [...s.replace(/\s/g, "")].length;

export function checkDraft(draft: string): string[] {
  if (!draft.trim()) return [];
  const hits: string[] = [];
  for (const s of draft.split(/[。！？!?；;\n]+/)) {
    const sent = s.trim();
    if (!sent) continue;
    const n = sentenceLen(sent);
    if (n > LONG_SENTENCE) {
      const head = sent.length > 16 ? `${sent.slice(0, 16)}…` : sent;
      hits.push(`这句 ${n} 字,一口气念不完:拆成两句(「${head}」)`);
    }
  }
  const words = BOOKISH_WORDS.filter((w) => draft.includes(w));
  if (words.length) hits.push(`书面连接词「${words.join("」「")}」:口播里删掉或换成大白话`);
  return hits;
}
