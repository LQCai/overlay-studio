import { createRequire } from "node:module";
const require = createRequire(new URL("../../motion-playground/package.json", import.meta.url));
const puppeteer = require("puppeteer");
const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
page.on("console", (m) => console.log("CONSOLE", m.type(), m.text()));
page.on("requestfailed", (r) => console.log("REQFAIL", r.url(), r.failure()?.errorText));
await page.setRequestInterception(true);
page.on("request", (req) => {
  if (req.url().includes("LICENSE.txt")) { console.log("INTERCEPT", req.url()); req.respond({ status: 200, contentType: "text/plain", body: "" }); }
  else req.continue();
});
const res = await page.goto("http://localhost:5177", { waitUntil: "networkidle2" });
console.log("STATUS", res?.status());
await new Promise((r) => setTimeout(r, 1500));
console.log("BODY", (await page.evaluate(() => document.body.innerText)).slice(0, 1500));
console.log("HTML", (await page.content()).slice(0, 1200));
await page.screenshot({ path: "C:/tmp/overlay-studio/tmp/captures/debug-home.png" });
await browser.close();
