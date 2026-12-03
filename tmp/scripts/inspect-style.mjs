import { createRequire } from "node:module";
const require = createRequire(new URL("../../motion-playground/package.json", import.meta.url));
const puppeteer = require("puppeteer");
const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage();
await page.setViewport({ width: 1920, height: 984 });
await page.setRequestInterception(true);
page.on("request", (req) => {
  if (req.url().endsWith("/LICENSE.txt")) req.respond({ status: 200, contentType: "text/plain", body: "" });
  else req.continue();
});
await page.goto("http://localhost:5177", { waitUntil: "networkidle2" });
await page.waitForSelector(".panel-left", { timeout: 12000 });
await page.screenshot({ path: "C:/tmp/overlay-studio/tmp/captures/current-1920.png" });
const info = await page.evaluate(() => {
  const pick = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return {
      text: el.textContent?.trim().slice(0, 80),
      rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      css: {
        display: cs.display, lineHeight: cs.lineHeight, fontSize: cs.fontSize,
        whiteSpace: cs.whiteSpace, overflow: cs.overflow, letterSpacing: cs.letterSpacing,
        padding: cs.padding, gap: cs.gap, flex: cs.flex, width: cs.width,
      },
    };
  };
  return {
    topbarButtons: [...document.querySelectorAll(".tb-group button")].map((e) => e.textContent?.trim()),
    empty: pick(".pp-empty"),
    emptyBold: pick(".pp-empty b"),
    videoRows: [...document.querySelectorAll(".video-row")].map((row) => ({
      row: pick(".video-row"),
      buttons: [...row.querySelectorAll("button")].map((b) => pick(`.video-row button:nth-child(${[...row.children].indexOf(b) + 1})`)),
    })),
  };
});
console.log(JSON.stringify(info, null, 2));
await browser.close();
