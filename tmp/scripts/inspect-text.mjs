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
await page.waitForSelector(".pp-empty", { timeout: 12000 });
const rects = await page.evaluate(() => {
  const root = document.querySelector(".pp-empty");
  const out = [];
  const walk = (node) => {
    if (node.nodeType === Node.TEXT_NODE && node.textContent.trim()) {
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) {
        out.push({ text: node.textContent.trim(), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), parent: node.parentElement?.tagName });
      }
    } else node.childNodes?.forEach(walk);
  };
  walk(root);
  return out;
});
console.log(JSON.stringify(rects, null, 2));
await browser.close();
