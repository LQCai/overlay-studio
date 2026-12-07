/**
 * 人物重绘后的单卡预览:走导出视图(?export=1&effect=<卡>),用虚拟时钟定到指定秒截图。
 * 用法:node tmp/scripts/preview-person.mjs [卡 id ...]
 */
import { createRequire } from "node:module";
const require = createRequire(new URL("../../motion-playground/package.json", import.meta.url));
const puppeteer = require("puppeteer");

const BASE = "http://localhost:5177";
const OUT = "C:/tmp/overlay-studio/tmp/captures";

/** 每张卡挑几个能看出表情变化的时刻 */
const SHOTS = {
  "phone-puzzled": [0.5, 1.9, 3.2],
  "tag-mismatch": [1.2, 2.4, 4.4],
  "bubble-wall": [0.9, 3.6],
  "feed-miss": [1.5, 4.9],
};

const kinds = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SHOTS);
/** 覆盖卡片参数,例:PZ_PARAMS='{"theme":"light"}' */
const extra = process.env.PZ_PARAMS ? `&p=${encodeURIComponent(process.env.PZ_PARAMS)}` : "";
const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage();
await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 2 });
page.on("pageerror", (e) => console.log("pageerror: " + e.message));

for (const kind of kinds) {
  await page.goto(`${BASE}/?export=1&effect=${kind}&duration=8${extra}`, { waitUntil: "networkidle2" });
  await page.waitForSelector(".stage", { timeout: 15000 });
  for (const t of SHOTS[kind] ?? [1]) {
    await page.evaluate((sec) => {
      window.__DIRECT_FRAME = true;
      window.__setExportT(sec);
    }, t);
    await new Promise((r) => setTimeout(r, 120));
    const file = `${OUT}/person-${kind}-${String(t).replace(".", "_")}.png`;
    const box = await page.$eval(".hud", (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    });
    const pad = 24;
    await page.screenshot({
      path: file,
      clip: {
        x: Math.max(0, box.x - pad),
        y: Math.max(0, box.y - pad),
        width: box.width + pad * 2,
        height: box.height + pad * 2,
      },
    });
    console.log("saved " + file);
  }
}
await browser.close();
