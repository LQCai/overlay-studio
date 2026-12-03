/** 四步工程进度：向导与编辑台常驻进度共用，避免两处文案/顺序漂移。 */
export const PROGRESS_STEPS = [
  { title: "字幕", hint: "先有字幕，后面才有得排" },
  { title: "编排", hint: "AI 生成，或导入现成 JSON" },
  { title: "视频", hint: "叠上口播，边看边调" },
  { title: "导出", hint: "生成透明动效层" },
] as const;

/** 打开工程时把当前步落在第一个未完成项；全部完成则停在导出。 */
export function firstIncompleteStep(done: boolean[]) {
  const i = done.findIndex((v) => !v);
  return i < 0 ? done.length - 1 : i;
}
