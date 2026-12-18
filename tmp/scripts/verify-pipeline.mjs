import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(new URL("../../motion-playground/package.json", import.meta.url));
const puppeteer = require("puppeteer");

const BASE = "http://localhost:5177";
const CAPTURES = fileURLToPath(new URL("../captures/", import.meta.url));
const errors = [];
const steps = [];
const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage();
await page.setViewport({ width: 1360, height: 900 });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push("console: " + m.text());
});

const api = async (url, opts) => (await fetch(BASE + url, opts)).json();
const shot = (name) => page.screenshot({ path: path.join(CAPTURES, `${name}.png`) });
const clickText = (text, scope = "button") =>
  page.evaluate(
    (t, s) => {
      const el = [...document.querySelectorAll(s)].find((x) => x.textContent?.includes(t));
      if (!el) return false;
      el.click();
      return true;
    },
    text,
    scope,
  );
const textOf = (sel) => page.$$eval(sel, (els) => els.map((e) => (e.textContent ?? "").replace(/\s+/g, " ").trim()));

let projectId = null;
let stagesDir = null;
page.on("request", (req) => {
  const m = /\/api\/pipeline\?projectId=([^&]+)/.exec(req.url());
  if (m) projectId = decodeURIComponent(m[1]);
});

try {
  await page.goto(BASE, { waitUntil: "networkidle2" });

  // 全新浏览器 profile 没有授权协议的同意记录,先过掉这道门
  if (await page.$(".eula")) {
    await page.evaluate(() => {
      const body = document.querySelector(".eula-body");
      if (body) body.scrollTop = body.scrollHeight;
    });
    await page.waitForFunction(() => {
      const b = document.querySelector(".eula-btn");
      return Boolean(b && !b.disabled);
    }, { timeout: 8000 });
    await page.click(".eula-btn");
  }

  // 启动时会先渲染首页再自动进上次的工程,等一下;真停在首页就从第一张卡进
  try {
    await page.waitForSelector(".topbar", { timeout: 10000 });
  } catch {
    await page.waitForSelector(".studio-home", { timeout: 10000 });
    const openBtn = await page.$$(".home-card-actions button");
    if (!openBtn.length) throw new Error("首页没有可打开的工程");
    await openBtn[0].click();
    await page.waitForSelector(".topbar", { timeout: 15000 });
  }

  // 工程进度条要能看到流水线九段,而不只是原来的四步
  await page.click(".pp-toggle");
  await page.waitForSelector(".pp-steps .pp-step", { timeout: 5000 });
  const stepTitles = await textOf(".pp-steps .pp-step b");
  steps.push("进度条步骤:" + stepTitles.join(" → "));
  const expectSteps = ["选题", "观点", "观点证明", "脚本", "口播稿", "字幕", "编排", "视频", "导出", "发布物料", "复盘"];
  if (stepTitles.join("|") !== expectSteps.join("|")) errors.push("进度条步骤不对:" + stepTitles.join("|"));
  steps.push("进度计数:" + (await page.$eval(".pp-count", (el) => el.textContent ?? "")));
  await shot("verify-progress-strip");

  // 点写作阶段:进的是整页,不是抽屉
  await clickText("观点证明", ".pp-steps button.pp-step");
  await page.waitForSelector(".pl-page", { timeout: 8000 });
  if (await page.$(".pl-panel")) errors.push("写作阶段不该走抽屉");
  const pageTabs = await textOf(".pl-nav--page .pl-tab");
  steps.push("写作页阶段:" + pageTabs.join(" → "));
  if (pageTabs.length !== 5) errors.push("写作页阶段数不对:" + pageTabs.join("|"));
  const onTab = await page.$eval(".pl-nav--page .pl-tab.is-on", (el) => el.textContent ?? "");
  if (!onTab.includes("观点证明")) errors.push("点进度条没跳到观点证明:" + onTab);
  const pageGates = await textOf(".pl-page .pl-gate-head b");
  steps.push("写作页关卡(观点证明段):" + pageGates.join(" / "));
  if (pageGates.length !== 1 || !pageGates[0].includes("G1")) errors.push("观点证明段应该只显示 G1:" + pageGates.join("|"));
  const guide = await page.$eval(".pl-guide code", (el) => el.textContent ?? "");
  steps.push("方法卡出处(观点证明段):" + guide);
  if (!guide.includes("dbs-standard-answer")) errors.push("观点证明段的方法卡出处不对:" + guide);
  if (await page.$eval(".pl-guide", (el) => el.open === true)) errors.push("方法卡默认应该是折叠的");

  // 选题:标题 + 内容形式(10 种口播结构)+ JTBD 一句 + 开头素材
  await clickText("选题", ".pl-nav--page .pl-tab");
  await page.type(".pl-page .pl-body .pl-input", "验证:流水线落盘");
  const accent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim());
  steps.push("默认主色:" + accent);
  if (accent !== "#16a34a") errors.push("默认主色没切到芹菜绿:" + accent);
  if (await page.$(".pl-page .pl-gate")) errors.push("选题阶段不该出现观点关卡(G1)");
  if (await page.$eval(".pl-guide", (el) => el.open === true)) errors.push("换段后方法卡应该重新折叠");
  await page.click(".pl-guide-head");
  const guideTopic = await page.$eval(".pl-guide", (el) => (el.textContent ?? "").replace(/\s+/g, " "));
  if (!guideTopic.includes("dbs-jtbd")) errors.push("选题段的方法卡内容不对:" + guideTopic);
  if (await page.$eval(".pl-guide ul", (el) => !el.offsetParent)) errors.push("方法卡点开后列表应该可见");
  await page.click(".pl-guide-head");
  if (await page.$eval(".pl-guide", (el) => el.open === true)) errors.push("方法卡再点应该收起");
  const formItems = await textOf(".pl-formpick-item");
  steps.push(`内容形式选项:${formItems.length} 种`);
  if (formItems.length !== 10) errors.push(`内容形式应该有 10 种,实际 ${formItems.length}`);
  if (!(await clickText("问题+反常识+三步拆解", ".pl-formpick-item"))) errors.push("没找到内容形式「问题+反常识+三步拆解」");
  const detail = await page.$eval(".pl-formdetail", (el) => (el.textContent ?? "").replace(/\s+/g, " "));
  for (const key of ["适合场景", "干货分享", "核心逻辑", "话术模板", "【普遍痛点】", "示例"]) {
    if (!detail.includes(key)) errors.push(`内容形式详情缺「${key}」`);
  }
  const pickedForm = await page.$eval(".pl-formpick-item.is-on", (el) => el.textContent ?? "");
  if (!pickedForm.includes("问题+反常识+三步拆解")) errors.push("选中的内容形式不对:" + pickedForm);

  const jtbdInputs = await page.$$(".pl-jtbd .pl-input");
  if (jtbdInputs.length !== 3) errors.push("JTBD 应该有 3 个输入框");
  await jtbdInputs[0].type("新链接发出去 24 小时,曝光停在个位数");
  await jtbdInputs[1].type("分清是链接被审核了,还是流量池变小了");
  await jtbdInputs[2].type("知道下一步该改主图还是再等 24 小时");
  const jtbdPreview = await page.$eval(".pl-jtbd-preview", (el) => el.textContent ?? "");
  if (!jtbdPreview.startsWith("当新链接发出去 24 小时") || !jtbdPreview.includes("以便知道下一步"))
    errors.push("JTBD 句子预览不对:" + jtbdPreview);
  const materialLabels = await textOf(".pl-material b");
  steps.push("开头素材五类:" + materialLabels.join(" / "));
  if (materialLabels.length !== 5) errors.push("开头素材应该 5 类");
  for (const name of ["有冲击力的数据", "转变故事", "痛点共鸣"]) {
    if (!(await clickText(name, ".pl-material"))) errors.push("素材盘点点不上:" + name);
  }
  const matState = await page.$eval(".pl-materials-state", (el) => el.textContent ?? "");
  steps.push("素材盘点状态:" + matState.replace(/\s+/g, " "));
  if (!matState.includes("已备 3 / 5 类") || !matState.includes("够撑一个开头了")) errors.push("素材盘点状态不对:" + matState);
  await shot("verify-topic-form");

  // 页面必须自己能滚(外面 body 是 overflow:hidden,不能滚的话底部内容会被裁掉)
  const scrollInfo = await page.$eval(".pl-page", (el) => {
    el.scrollTop = el.scrollHeight;
    const after = el.scrollTop;
    const nav = document.querySelector(".pl-stage-nav");
    const rect = nav?.getBoundingClientRect();
    return {
      overflowY: getComputedStyle(el).overflowY,
      after,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      navVisible: rect ? rect.bottom <= window.innerHeight + 2 : false,
    };
  });
  steps.push(
    `写作页滚动:overflow-y=${scrollInfo.overflowY},${scrollInfo.clientHeight}→${scrollInfo.scrollHeight}px,滚到底=${Math.round(scrollInfo.after)}px,下一步按钮可见=${scrollInfo.navVisible}`,
  );
  if (scrollInfo.overflowY !== "auto" || scrollInfo.after <= 0) errors.push("写作页不能滚动,底部内容会被裁掉");
  if (!scrollInfo.navVisible) errors.push("滚到底后下一步按钮仍不可见");
  await page.evaluate(() => {
    const el = document.querySelector(".pl-page");
    if (el) el.scrollTop = 0;
  });

  // 每一段都能整理成给下一段用的提示词,而且跟着已填内容变
  await clickText("整理成提示词", ".pl-page-stage button");
  await page.waitForSelector(".pl-prompt-area", { timeout: 5000 });
  const topicPrompt = await page.$eval(".pl-prompt-area", (el) => el.value);
  for (const key of [
    "验证:流水线落盘",
    "问题+反常识+三步拆解",
    "干货分享",
    "核心逻辑",
    "话术模板",
    "当:新链接发出去",
    "已选 3 / 5 类",
    "有冲击力的数据",
    "观点",
  ]) {
    if (!topicPrompt.includes(key)) errors.push(`选题提示词缺「${key}」`);
  }
  await clickText("复制", ".pl-prompt button");
  const copiedLabel = await page.$eval(".pl-prompt .pl-btn--primary", (el) => el.textContent ?? "");
  if (!copiedLabel.includes("已复制")) errors.push("复制按钮没反馈:" + copiedLabel);
  await shot("verify-prompt-topic");

  // 观点关联图:左右分栏、本步子图、便利贴、落盘
  await page.waitForSelector(".pl-stage-workspace .pl-graph-canvas .react-flow", { timeout: 8000 });
  if (!(await page.$(".pl-stage-form-pane"))) errors.push("右侧表单栏不存在");
  await clickText("便利贴", ".pl-graph-toolbar button");
  await page.waitForFunction(
    () => document.querySelectorAll(".pl-gnode--idea").length >= 1,
    { timeout: 5000 },
  );
  const nodeBefore = await page.$$eval(".react-flow__node", (els) => els.length);
  steps.push("选题步子图节点数:" + nodeBefore);
  if (nodeBefore < 2) errors.push("选题步子图节点过少:" + nodeBefore);
  const ideaN = await page.$$eval(".pl-gnode--idea", (els) => els.length);
  if (ideaN < 1) errors.push("便利贴节点没加上");

  // 观点:核心主张 + 命题审查实时提示 + 观众看完做什么 + 红线
  await clickText("观点", ".pl-nav--page .pl-tab");
  if (await page.$(".pl-prompt-area")) errors.push("换段后提示词应该自动收起");
  const guideView = await page.$eval(".pl-guide code", (el) => el.textContent ?? "");
  if (!guideView.includes("dbs-resonate")) errors.push("观点段的方法卡出处不对:" + guideView);
  if (await page.$eval(".pl-guide", (el) => el.open === true)) errors.push("观点段方法卡默认应该折叠");
  await page.type(".pl-page .pl-body .pl-area", "先有观点,再去找证明");
  if (await page.$(".pl-page .pl-flowhints")) errors.push("普通观点不该触发命题审查提示");
  // 追加绝对化词 → 实时提示;再删掉恢复
  await page.focus(".pl-page .pl-body .pl-area");
  await page.keyboard.press("End");
  await page.type(".pl-page .pl-body .pl-area", "，但一定要先核实");
  const claimHints = await textOf(".pl-page .pl-flowhints li");
  if (!claimHints.some((h) => h.includes("绝对化词") && h.includes("一定"))) errors.push("绝对化词没触发命题审查:" + claimHints.join("|"));
  for (let i = 0; i < 8; i++) await page.keyboard.press("Backspace");
  if (await page.$(".pl-page .pl-flowhints")) errors.push("删掉绝对化词后提示没消失");
  if (!(await clickText("收藏", ".pl-chips button"))) errors.push("没找到目标动作「收藏」");
  const goalOn = await page.$eval(".pl-chip.is-on", (el) => el.textContent ?? "");
  if (goalOn.trim() !== "收藏") errors.push("目标动作选中不对:" + goalOn);
  const areas = await page.$$(".pl-page .pl-body .pl-area");
  if (areas.length !== 2) errors.push("观点段应该有 2 个输入区(观点/红线)");
  await areas[1].type("不承诺上新数量与流量增长的关系");
  await shot("verify-writing-viewpoint");

  // 观点证明
  await clickText("观点证明", ".pl-nav--page .pl-tab");
  await clickText("加一条证据", ".pl-page .pl-body button");
  const proofCards = await page.$$(".pl-page .pl-body .pl-card");
  if (proofCards.length !== 1) errors.push("观点证明没加上证据卡");
  const proofInputs = await page.$$(".pl-page .pl-body .pl-card .pl-input");
  await proofInputs[0].type("新链接前 24 小时曝光低");
  await proofInputs[1].type("自己 3 条链接的实测");
  await page.click(".pl-page .pl-body .pl-check input");
  await shot("verify-writing-proof");

  // 脚本:方法卡、内容形式模板、框架生成、口播体检、段落衔接
  await clickText("脚本", ".pl-nav--page .pl-tab");
  const guideScript = await page.$eval(".pl-guide code", (el) => el.textContent ?? "");
  if (!guideScript.includes("dbs-hook")) errors.push("脚本段的方法卡出处不对:" + guideScript);
  const gateScript = await textOf(".pl-page .pl-gate-head b");
  if (gateScript.length !== 1 || !gateScript[0].includes("G2")) errors.push("脚本段应该只显示 G2:" + gateScript.join("|"));
  const formRef = await page.$eval(".pl-formref", (el) => (el.textContent ?? "").replace(/\s+/g, " "));
  if (!formRef.includes("内容形式 · 问题+反常识+三步拆解") || !formRef.includes("【普遍痛点】"))
    errors.push("脚本段没带出选题的内容形式模板:" + formRef);
  const selects = await page.$$(".pl-page .pl-body select");
  await selects[0].select("phenomenon");
  await page.waitForSelector(".pl-note", { timeout: 5000 });
  await clickText("按框架生成段落", ".pl-page .pl-body button");
  const segCount = (await page.$$(".pl-page .pl-body .pl-card")).length;
  steps.push(`按框架生成段落:${segCount} 段(现象解释型 6 个槽位)`);
  if (segCount !== 6) errors.push(`段落数不对:期望 6,实际 ${segCount}`);

  const refText = await page.$eval(".pl-page .pl-body .pl-ref", (el) => el.textContent ?? "");
  if (!refText.includes("句式") || !refText.includes("原句")) errors.push("槽位参考没显示句式/原句");
  await shot("verify-writing-script");

  // 按内容形式套模板:追加 4 段模板段,不重复铺
  await clickText("按内容形式套模板", ".pl-page .pl-body button");
  const cardsAfterForm = await page.$$(".pl-page .pl-body .pl-card");
  steps.push(`按内容形式套模板后:${cardsAfterForm.length} 段(框架 6 + 模板 4)`);
  if (cardsAfterForm.length !== 10) errors.push(`套模板后段落数不对:期望 10,实际 ${cardsAfterForm.length}`);
  const templateRefs = await textOf(".pl-page .pl-body .pl-ref");
  if (!templateRefs.some((t) => t.includes("你是不是【普遍痛点】？"))) errors.push("模板段没带出句式");
  const rolesFilled = await textOf(".pl-page .pl-body .pl-card select[aria-label=\"段落功能\"]");
  if (!rolesFilled.some((r) => r.includes("开场"))) steps.push("未找到自动功能提示(不影响)");
  const roleValues = await page.$$eval(".pl-page .pl-body .pl-card select[aria-label=\"段落功能\"]", (els) => els.map((e) => e.value));
  steps.push("段落功能自动值:" + roleValues.join(","));
  if (roleValues[0] !== "opening" || !roleValues.includes("ending")) errors.push("段落功能没按框架/模板自动填:" + roleValues.join(","));

  // 口播体检 + 段落衔接:在第一段草稿里写长句 + 书面词,再填「讲完会接着问什么」
  const firstCard = cardsAfterForm[0];
  const draftArea = await firstCard.$(".pl-area");
  await draftArea.type("首先我想说一个非常非常长的问题就是为什么闲鱼新发的链接曝光总是零而且怎么改主图都没有用");
  const draftHints = await firstCard.$$eval(".pl-flowhints li", (els) =>
    els.map((e) => (e.textContent ?? "").replace(/\s+/g, " ").trim()),
  );
  steps.push("口播体检提示:" + draftHints.join(" | "));
  if (!draftHints.some((h) => h.includes("拆成两句"))) errors.push("长句没触发口播体检:" + draftHints.join("|"));
  if (!draftHints.some((h) => h.includes("书面连接词") && h.includes("首先"))) errors.push("书面词没触发口播体检:" + draftHints.join("|"));
  await shot("verify-script-hints");

  const nextQ = await firstCard.evaluateHandle((card) =>
    [...card.querySelectorAll(".pl-field")]
      .find((f) => f.querySelector(".pl-label")?.textContent?.includes("观众会接着问"))
      ?.querySelector("input"),
  );
  await nextQ.asElement().type("那是不是链接被审核了?");
  const secondCard = cardsAfterForm[1];
  const continueText = await secondCard.$eval(".pl-continue", (el) => (el.textContent ?? "").replace(/\s+/g, " "));
  if (!continueText.includes("那是不是链接被审核了?")) errors.push("第二段没看到上一段留下的问题:" + continueText);
  const filledCont = await secondCard.evaluate((card) => {
    const btn = [...card.querySelectorAll(".pl-continue button")].find((b) => b.textContent?.includes("填到这里"));
    if (!btn) return false;
    btn.click();
    return true;
  });
  if (!filledCont) errors.push("第二段没有「填到这里」按钮");
  const q2 = await secondCard.evaluate((card) => {
    const field = [...card.querySelectorAll(".pl-field")].find((f) => f.querySelector(".pl-label")?.textContent?.includes("这一段在回答"));
    return field?.querySelector("input")?.value ?? "";
  });
  if (q2 !== "那是不是链接被审核了?") errors.push("「填到这里」没把问题填进第二段:" + q2);
  await shot("verify-script-continue");

  // 脚本段的提示词要带上框架槽位表 + 内容形式模板 + 段落功能
  await clickText("整理成提示词", ".pl-page-stage button");
  const scriptPrompt = await page.$eval(".pl-prompt-area", (el) => el.value);
  for (const key of ["现象解释型", "句式", "原句", "先有观点,再去找证明", "【内容形式】", "开头·抛问题", "功能:开场"]) {
    if (!scriptPrompt.includes(key)) errors.push(`脚本提示词缺「${key}」`);
  }
  await clickText("口播稿", ".pl-nav--page .pl-tab");
  await clickText("整理成提示词", ".pl-page-stage button");
  const voPrompt = await page.$eval(".pl-prompt-area", (el) => el.value);
  if (!voPrompt.includes("10 到 14 字")) errors.push("口播稿提示词没带字幕行长口径");
  steps.push(`提示词长度:选题 ${topicPrompt.length} 字 / 脚本 ${scriptPrompt.length} 字 / 口播稿 ${voPrompt.length} 字`);
  await shot("verify-prompt-voiceover");

  // 等自动保存落盘,再从接口读回来
  await new Promise((r) => setTimeout(r, 1600));
  if (!projectId) throw new Error("没抓到流水线请求,页面没挂上");
  const saved = await api(`/api/pipeline?projectId=${encodeURIComponent(projectId)}`);
  if (!saved.ok) throw new Error("接口没读到流水线:" + JSON.stringify(saved));
  if (saved.doc.topic.title !== "验证:流水线落盘") errors.push("选题标题没存进去");
  if (!saved.doc.graph?.nodes?.length) errors.push("图谱节点没落盘");
  const hasIdea = (saved.doc.graph?.nodes ?? []).some((n) => n.kind === "idea");
  if (!hasIdea) errors.push("便利贴节点没落盘");
  if (saved.doc.topic.contentForm !== "problem-contrast-steps") errors.push("内容形式没存进去:" + saved.doc.topic.contentForm);
  if (saved.doc.topic.materials.join(",") !== "data,story,pain") errors.push("开头素材没存进去:" + JSON.stringify(saved.doc.topic.materials));
  if (saved.doc.topic.situation !== "新链接发出去 24 小时,曝光停在个位数") errors.push("观众的处境没存进去");
  if (saved.doc.viewpoint.claim !== "先有观点,再去找证明") errors.push("观点没存进去:" + saved.doc.viewpoint.claim);
  if (saved.doc.viewpoint.goal !== "save") errors.push("目标动作没存进去:" + saved.doc.viewpoint.goal);
  if (saved.doc.viewpoint.redlines !== "不承诺上新数量与流量增长的关系") errors.push("红线没存进去");
  if (saved.doc.proof.items.length !== 1) errors.push("观点证明没存进去");
  if (saved.doc.proof.items[0]?.claim !== "新链接前 24 小时曝光低" || saved.doc.proof.items[0]?.verified !== true)
    errors.push("证据内容没存进去:" + JSON.stringify(saved.doc.proof.items[0]));
  if (saved.doc.script.frameworkId !== "phenomenon") errors.push("框架没存进去");
  if (saved.doc.script.segments.length !== 10) errors.push("脚本段落数没存进去:" + saved.doc.script.segments.length);
  if (saved.doc.script.segments[0]?.role !== "opening") errors.push("段落功能没存进去:" + saved.doc.script.segments[0]?.role);
  steps.push(`落盘成功:stages/pipeline.json,${saved.doc.script.segments.length} 段,内容形式=${saved.doc.topic.contentForm}`);
  const list = await api("/api/projects");
  const hit = list.projects.find((p) => p.projectId === projectId);
  if (!hit?.path) throw new Error("找不到工程目录:" + projectId);
  stagesDir = path.join(hit.path, "stages");
  steps.push("写入的工程:" + hit.folderName);

  // 回编辑台:进度条要认到刚写的内容,后四段仍然走抽屉
  await clickText("回到编辑台", ".pl-page-head button");
  await page.waitForSelector(".pp-studio", { timeout: 8000 });
  steps.push("回编辑台后进度计数:" + (await page.$eval(".pp-count", (el) => el.textContent ?? "")));
  const doneTitles = await textOf(".pp-steps .pp-step.is-done b");
  steps.push("已完成的步骤:" + doneTitles.join("、"));
  if (!doneTitles.includes("选题") || !doneTitles.includes("脚本")) errors.push("进度条没认到刚写的内容");
  if (!doneTitles.includes("观点") || !doneTitles.includes("观点证明")) errors.push("进度条没认到观点/观点证明");

  await clickText("发布物料", ".pp-steps button.pp-step");
  await page.waitForSelector(".pl-panel", { timeout: 8000 });
  const drawerTabs = await textOf(".pl-panel .pl-nav .pl-tab");
  steps.push("抽屉阶段:" + drawerTabs.join(" → "));
  if (drawerTabs.length !== 4) errors.push("抽屉应该只剩后四段:" + drawerTabs.join("|"));
  const drawerGate = await textOf(".pl-panel .pl-gate-head b");
  if (drawerGate.length !== 1 || !drawerGate[0].includes("G3")) errors.push("抽屉应该只留 G3:" + drawerGate.join("|"));
  await shot("verify-downstream-drawer");
  await clickText("关闭", ".pl-panel button");
  await page.waitForFunction(() => !document.querySelector(".pl-panel"), { timeout: 5000 });

  // 关掉再开:走的是「从磁盘载入」这条路
  await page.click(".tb-more");
  if (!(await clickText("写作流程"))) throw new Error("「⋯」菜单里没有写作流程");
  await page.waitForSelector(".pl-page", { timeout: 8000 });
  await clickText("选题", ".pl-nav--page .pl-tab");
  const reloaded = await page.$eval(".pl-page .pl-body .pl-input", (el) => el.value);
  if (reloaded !== "验证:流水线落盘") errors.push(`重新载入后标题不对:${reloaded}`);
  const reloadedForm = await page.$eval(".pl-formpick-item.is-on", (el) => el.textContent ?? "");
  if (!reloadedForm.includes("问题+反常识+三步拆解")) errors.push(`重新载入后内容形式不对:${reloadedForm}`);
  const reloadedMat = await page.$eval(".pl-materials-state", (el) => el.textContent ?? "");
  if (!reloadedMat.includes("已备 3 / 5 类")) errors.push(`重新载入后素材盘点不对:${reloadedMat}`);
  const doneTabs = await textOf(".pl-nav--page .pl-tab.is-done");
  steps.push("写作页已完成标签:" + doneTabs.join(" / "));
  if (doneTabs.length < 4) errors.push("写作页标签没标出已完成:" + doneTabs.join("|"));
  steps.push("重新打开后内容还在(含内容形式/素材)");
  await shot("verify-writing-reload");
} catch (e) {
  errors.push("流程异常: " + e.message);
} finally {
  await browser.close();
  // 验证只往工程里加了一个 stages/pipeline.json,验完删掉,工程恢复原样
  try {
    if (stagesDir && fs.existsSync(stagesDir)) {
      const files = fs.readdirSync(stagesDir);
      if (files.length === 1 && files[0] === "pipeline.json") fs.rmSync(stagesDir, { recursive: true, force: true });
      else fs.rmSync(path.join(stagesDir, "pipeline.json"), { force: true });
      steps.push("验证产生的 pipeline.json 已删除,工程恢复原样");
    }
  } catch (e) {
    errors.push("清理失败: " + e.message);
  }
}

console.log(steps.join("\n"));
console.log("ERRORS:", errors.length ? errors.join("\n") : "无");
process.exit(errors.length ? 1 : 0);
