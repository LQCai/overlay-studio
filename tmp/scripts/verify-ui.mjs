import { createRequire } from "node:module";
const require = createRequire(new URL("../../motion-playground/package.json", import.meta.url));
const puppeteer = require("puppeteer");
import fs from "node:fs";

const BASE = "http://localhost:5177";
const errors = [];
const steps = [];
const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage();
await page.setViewport({ width: 1360, height: 900 });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push("console: " + m.text());
});
await page.setRequestInterception(true);
page.on("request", (req) => {
  if (req.url().endsWith("/LICENSE.txt")) req.respond({ status: 200, contentType: "text/plain", body: "" });
  else req.continue();
});

const api = async (url, opts) => (await fetch(BASE + url, opts)).json();
const before = await api("/api/projects");
const shot = (name) => page.screenshot({ path: `C:/tmp/overlay-studio/tmp/captures/${name}.png` });
const waitText = async (text) => {
  await page.waitForFunction(
    (t) => [...document.querySelectorAll("button,a")].some((el) => el.textContent?.includes(t)),
    { timeout: 8000 },
    text,
  );
};

try {
  await page.goto(BASE, { waitUntil: "networkidle2" });
  await page.waitForSelector(".topbar", { timeout: 12000 });
  steps.push("有工程时启动直接进入上次工程成功");
  await shot("verify-editor");
  await page.click(".tb-home");
  await page.waitForSelector(".studio-home", { timeout: 12000 });
  steps.push("顶栏返回首页成功，工程卡片数：" + (await page.$$(".home-card")).length);
  await shot("verify-home");

  const openBtn = await page.$$(".home-card-actions button");
  if (openBtn.length) {
    await openBtn[0].click();
    await page.waitForSelector(".topbar", { timeout: 12000 });
    steps.push("从首页打开工程成功");
    await page.click(".tb-home");
    await page.waitForSelector(".studio-home", { timeout: 12000 });
  }

  await page.$eval("#home-project-name", (el) => { el.value = ""; });
  await page.click("#home-project-name", { clickCount: 3 });
  await page.type("#home-project-name", "交互验证临时工程");
  await waitText("创建并进入向导");
  await page.evaluate(() => {
    const b = [...document.querySelectorAll("button")].find((x) => x.textContent?.includes("创建并进入向导"));
    b?.click();
  });
  await page.waitForSelector(".wizard", { timeout: 12000 });
  steps.push("新建工程后进入向导成功");
  await shot("verify-wizard-step1");

  for (const n of [2, 3, 4]) {
    await page.evaluate(() => {
      const b = [...document.querySelectorAll("button")].find((x) => x.textContent?.includes("下一步"));
      b?.click();
    });
    await page.waitForFunction(
      (want) => document.querySelector(".wizard-panel h2")?.textContent?.includes(`第 ${want} 步`),
      { timeout: 8000 },
      n,
    );
    steps.push(`向导第 ${n} 步显示正常`);
    await shot(`verify-wizard-step${n}`);
  }

  await page.evaluate(() => {
    const b = [...document.querySelectorAll("button")].find((x) => x.textContent?.includes("完成，进入编辑台"));
    b?.click();
  });
  await page.waitForSelector(".topbar", { timeout: 12000 });
  steps.push("向导完成进入编辑台成功");
} catch (e) {
  errors.push("流程异常: " + e.message);
} finally {
  await browser.close();
  // 清理测试工程并把活跃工程恢复原状
  try {
    const after = await api("/api/projects");
    const made = after.projects.find((p) => p.projectName === "交互验证临时工程");
    if (made?.path) fs.rmSync(made.path, { recursive: true, force: true });
    if (before.active?.projectId) {
      await api("/api/projects/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: before.active.projectId }),
      });
    }
    steps.push("测试工程已清理，活跃工程已恢复为 " + before.active?.projectName);
  } catch (e) {
    errors.push("清理失败: " + e.message);
  }
}

console.log(steps.join("\n"));
console.log("ERRORS:", errors.length ? errors.join("\n") : "无");
process.exit(errors.length ? 1 : 0);
