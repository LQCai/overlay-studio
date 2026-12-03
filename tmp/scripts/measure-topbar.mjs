import { createRequire } from "node:module";
const require = createRequire(new URL("../../motion-playground/package.json", import.meta.url));
const puppeteer = require("puppeteer");
const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage();
await page.setViewport({ width: 1360, height: 900 });
await page.setRequestInterception(true);
page.on("request", (r) => r.url().includes("LICENSE.txt") ? r.respond({status:200,contentType:"text/plain",body:""}) : r.continue());
await page.goto("http://localhost:5177", { waitUntil: "networkidle2" });
await page.waitForSelector(".topbar");
const info = await page.evaluate(() => {
  const bar = document.querySelector(".topbar");
  const group = document.querySelector(".tb-group");
  return {
    viewport: innerWidth,
    bar: bar.getBoundingClientRect().toJSON(),
    group: group.getBoundingClientRect().toJSON(),
    buttons: [...document.querySelectorAll(".topbar button")].map((b) => ({
      text: b.textContent.trim().slice(0, 18),
      right: Math.round(b.getBoundingClientRect().right),
      visible: b.getBoundingClientRect().right <= innerWidth,
    })),
  };
});
console.log(JSON.stringify(info, null, 2));
await browser.close();
