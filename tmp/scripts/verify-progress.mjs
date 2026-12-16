import { createRequire } from "node:module";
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
page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
await page.setRequestInterception(true);
page.on("request", (req) => {
  if (req.url().endsWith("/LICENSE.txt")) req.respond({ status: 200, contentType: "text/plain", body: "" });
  else req.continue();
});

const shot = (name) => page.screenshot({ path: path.join(CAPTURES, `${name}.png`) });
const clickByText = async (text) => {
  await page.evaluate((t) => {
    const b = [...document.querySelectorAll("button")].find((x) => x.textContent?.includes(t));
    b?.click();
  }, text);
};

try {
  await page.goto(BASE, { waitUntil: "networkidle2" });
  await page.waitForSelector(".topbar", { timeout: 12000 });
  await page.waitForSelector(".pp-studio", { timeout: 8000 });
  const collapsed = await page.$eval(".pp-studio", (el) => ({
    count: el.querySelector(".pp-count")?.textContent,
    trackVisible: !!el.querySelector(".pp-track")?.getClientRects().length,
    stepCount: el.querySelectorAll(".pp-step").length,
    buttonCount: el.querySelectorAll("button").length,
  }));
  steps.push("编辑台常驻进度：" + JSON.stringify(collapsed));
  if (!collapsed.trackVisible || collapsed.stepCount !== 0) throw Error("折叠态进度不符合预期");

  await page.click(".pp-studio .pp-toggle");
  await page.waitForSelector(".pp-studio .pp-step", { timeout: 5000 });
  const expanded = await page.$$eval(".pp-studio .pp-step", (els) => els.map((e) => e.textContent));
  steps.push("展开后步骤数：" + expanded.length);
  // 流水线九段 + 视频/导出,共 11 步
  if (expanded.length !== 11) throw Error("展开步骤数不对");
  await shot("verify-progress-expanded");
  // 编辑台进度区只放「打开流水线某一段」的跳转,不放导入/导出按钮:1 个折叠钮 + 7 个流水线阶段
  const actions = await page.$$eval(".pp-studio button", (els) => els.map((e) => e.textContent));
  if (actions.length !== 8) throw Error("编辑台进度区按钮数不对：" + actions.join(","));
  await page.click(".pp-studio .pp-toggle");

  const topbarButtons = await page.$$eval(".tb-group button", (els) => els.length);
  await page.click(".tb-more");
  await page.waitForSelector(".tb-more-pop", { timeout: 5000 });
  const menuItems = await page.$$eval(".tb-more-pop button", (els) => els.map((e) => e.textContent?.trim()));
  steps.push("顶栏按钮数：" + topbarButtons + "，更多菜单：" + menuItems.join(" / "));
  await shot("verify-more-menu");
  await page.keyboard.press("Escape");

  await page.click(".tb-home");
  await page.waitForSelector(".studio-home", { timeout: 12000 });
  await page.$eval("#home-project-name", (el) => { el.value = ""; });
  await page.click("#home-project-name", { clickCount: 3 });
  await page.type("#home-project-name", "进度条验证临时工程");
  await clickByText("创建并进入向导");
  await page.waitForSelector(".wizard", { timeout: 12000 });
  await page.waitForSelector(".pp-wizard", { timeout: 5000 });
  const wizardSteps = await page.$$eval(".pp-wizard button", (els) => els.length);
  steps.push("向导进度按钮数（1 折叠 + 4 步骤）：" + wizardSteps);
  if (wizardSteps !== 5) throw Error("向导进度步骤不对");
  await shot("verify-progress-wizard");

  // 向导四步都跳过,再进编辑台
  for (let i = 0; i < 3; i++) await clickByText("跳过此步");
  await clickByText("完成，进入编辑台");
  await page.waitForSelector(".pp-studio", { timeout: 12000 });
  // 编辑台进度按 11 步重算,当前步落在第一个未完成项,不再沿用向导的步号
  const carried = await page.$eval(".pp-studio .pp-current", (el) => el.textContent);
  const carriedCount = await page.$eval(".pp-studio .pp-count", (el) => el.textContent);
  steps.push(`向导→编辑台进度：当前=${carried}，完成=${carriedCount}`);
  if (carried !== "选题") throw Error("当前步不对：" + carried);
  await shot("verify-progress-carried");
} catch (e) {
  errors.push("flow: " + String(e));
} finally {
  await browser.close();
}

console.log(steps.join("\n"));
console.log(errors.length ? "ERRORS:\n" + errors.join("\n") : "NO_ERRORS");
