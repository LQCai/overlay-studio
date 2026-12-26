/**
 * 图片弹幕卡(image-barrage)端到端验证:
 *  1. 走 /api/upload-demo 传几张测试图(和参数面板「批量选图」同一条路)
 *  2. Studio 效果库:搜「弹幕」→ 选中卡 → 用面板的多选控件真传 3 张 → 看缩略图
 *  3. 导出视图(?export=1&effect=image-barrage):按时间点逐帧截图,量铺满率、图片是否加载、
 *     同一时刻来回切换是否逐帧一致(时间纯函数)
 *
 * 运行前提:开发服务器在 http://localhost:5177
 */
import { createRequire } from "node:module";
const require = createRequire(new URL("../../motion-playground/package.json", import.meta.url));
const puppeteer = require("puppeteer");
import fs from "node:fs";
import path from "node:path";

const BASE = "http://localhost:5177";
const ROOT = "C:/tmp/overlay-studio";
const OUT = `${ROOT}/tmp/captures`;
const errors = [];
const steps = [];

const FILES = [
  "docs/hero.webp",
  "docs/qr-douyin.png",
  "docs/qr-xiaohongshu.png",
  "操作指南图/02-demo-loaded.webp",
  "操作指南图/05-timeline.webp",
  "操作指南图/13-library.webp",
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function upload(file) {
  const buf = fs.readFileSync(path.join(ROOT, file));
  const res = await fetch(`${BASE}/api/upload-demo?name=${encodeURIComponent(path.basename(file))}`, {
    method: "POST",
    body: buf,
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`上传失败 ${file}: ${data.error}`);
  return data.src;
}

/** 导出视图里量卡片的铺满率:在舞台上网格取点,看有多少点被某张卡盖住 */
const measure = () => {
  const stage = document.querySelector(".stage")?.getBoundingClientRect();
  const cards = [...document.querySelectorAll(".ib-card")];
  const imgs = [...document.querySelectorAll(".ib-card img")];
  const rects = cards
    .filter((c) => Number(getComputedStyle(c).opacity) > 0.5)
    .map((c) => c.getBoundingClientRect())
    .filter((r) => r.width > 0);
  let hit = 0;
  let total = 0;
  const COLS = 32;
  const ROWS = 18;
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const px = stage.left + ((x + 0.5) / COLS) * stage.width;
      const py = stage.top + ((y + 0.5) / ROWS) * stage.height;
      total++;
      if (rects.some((r) => px >= r.left && px <= r.right && py >= r.top && py <= r.bottom)) hit++;
    }
  }
  return {
    cards: cards.length,
    imgs: imgs.length,
    loaded: imgs.filter((i) => i.naturalWidth > 0).length,
    visible: rects.length,
    cover: Math.round((hit / total) * 100),
    sig: rects.map((r) => `${Math.round(r.left)},${Math.round(r.top)}`).join("|"),
  };
};

const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox"] });

try {
  const srcs = [];
  for (const f of FILES) srcs.push(await upload(f));
  steps.push(`上传测试图 ${srcs.length} 张`);

  /* ── 1. Studio 效果库 + 多选上传控件 ── */
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push("console: " + m.text());
  });
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    if (req.url().endsWith("/LICENSE.txt")) req.respond({ status: 200, contentType: "text/plain", body: "" });
    else req.continue();
  });

  await page.goto(BASE, { waitUntil: "networkidle2" });
  await page.waitForSelector(".topbar", { timeout: 15000 });
  await page.evaluate(() => {
    [...document.querySelectorAll(".tb-tab")].find((el) => el.textContent?.includes("效果库"))?.click();
  });
  await page.waitForSelector(".fx-search input", { timeout: 10000 });
  await page.type(".fx-search input", "弹幕");
  await page.waitForFunction(
    () => [...document.querySelectorAll(".fx-item")].some((el) => el.textContent?.includes("ImageBarrage")),
    { timeout: 10000 },
  );
  await page.evaluate(() => {
    [...document.querySelectorAll(".fx-item")].find((el) => el.textContent?.includes("ImageBarrage"))?.click();
  });
  await page.waitForSelector(".ib-card", { timeout: 10000 });
  steps.push("效果库搜「弹幕」能选中 ImageBarrage 并渲染出卡片");
  await sleep(3200);
  await page.screenshot({ path: `${OUT}/verify-barrage-library.png` });

  const fileInput = await page.$('input[type="file"][multiple]');
  if (!fileInput) throw new Error("参数面板里没有多选上传控件");
  await fileInput.uploadFile(...FILES.slice(0, 3).map((f) => path.join(ROOT, f)));
  await page.waitForFunction(() => document.querySelectorAll(".img-thumb").length === 3, { timeout: 20000 });
  const thumbs = await page.evaluate(() =>
    [...document.querySelectorAll(".img-thumb img")].map((im) => im.naturalWidth > 0),
  );
  steps.push(`面板多选上传 3 张:缩略图 ${thumbs.length} 个,加载成功 ${thumbs.filter(Boolean).length} 个`);
  await sleep(3200);
  await page.screenshot({ path: `${OUT}/verify-barrage-library-uploaded.png` });

  /* ── 2. 导出视图逐帧 ── */
  const base = {
    images: srcs.join("\n"),
    area: "full",
    rows: 4,
    dir: "alt",
    size: 0.3,
    overlap: 0.35,
    tilt: 3,
    at: 0.1,
    gap: 0.12,
    fly: 0.5,
    impact: 0.6,
    push: 0.5,
    backdrop: "dim",
  };
  const variants = [
    ["full", base],
    ["top-ltr", { ...base, area: "top", dir: "ltr", rows: 3, tilt: 0 }],
    ["placeholder", { ...base, images: "" }],
  ];

  for (const [name, params] of variants) {
    const p2 = await browser.newPage();
    await p2.setViewport({ width: 1920, height: 1080 });
    p2.on("pageerror", (e) => errors.push(`[${name}] pageerror: ` + e.message));
    const url = `${BASE}/?export=1&effect=image-barrage&duration=10&p=${encodeURIComponent(JSON.stringify(params))}`;
    await p2.goto(url, { waitUntil: "networkidle2" });
    // 导出视图初始 t=-1(卡片还没挂载),先把帧时钟接口等出来再推到 0
    await p2.waitForFunction(() => typeof window.__setExportT === "function", { timeout: 15000 });
    await p2.evaluate(() => {
      window.__DIRECT_FRAME = true;
      window.__setExportT(0);
    });
    await p2.waitForSelector(".ib-card", { timeout: 15000 });
    const times = name === "full" ? [0.4, 1.0, 1.8, 3.2, 7.0] : [1.2, 5.0];
    for (const t of times) {
      await p2.evaluate((sec) => window.__setExportT(sec), t);
      await sleep(300);
      const m = await p2.evaluate(measure);
      steps.push(
        `[${name}] t=${t}s:卡 ${m.cards} 张 / 可见 ${m.visible} / 图 ${m.loaded}/${m.imgs} 已加载 / 铺满 ${m.cover}%`,
      );
      await p2.screenshot({ path: `${OUT}/verify-barrage-${name}-t${t}.png` });
      if (name === "full" && t === 1.8) {
        // 同一时刻来回切两次,签名必须一致(画面是 t 的纯函数)
        await p2.evaluate(() => window.__setExportT(7));
        await sleep(150);
        await p2.evaluate(() => window.__setExportT(1.8));
        await sleep(300);
        const m2 = await p2.evaluate(measure);
        steps.push(`[full] t=1.8s 复现一致: ${m2.sig === m.sig ? "是" : "否"}`);
      }
    }
    await p2.close();
  }

  await page.close();
} catch (e) {
  errors.push("脚本中断: " + e.message);
} finally {
  await browser.close();
}

console.log(steps.map((s) => "• " + s).join("\n"));
console.log(errors.length ? "\n✗ 报错:\n" + errors.join("\n") : "\n✓ 无控制台/页面报错");
process.exit(errors.length ? 1 : 0);
