import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(new URL("../../motion-playground/package.json", import.meta.url));
const puppeteer = require("puppeteer");

const BASE = "http://localhost:5177";
const CAPTURES = fileURLToPath(new URL("../captures/", import.meta.url));
const ACTIVE_FILE = fileURLToPath(new URL("../../motion-playground/exports/active-project.json", import.meta.url));
const errors = [];
const steps = [];

const activeBackup = fs.existsSync(ACTIVE_FILE) ? fs.readFileSync(ACTIVE_FILE, "utf8") : null;
const tempName = "改名测试临时工程-" + String(Date.now()).slice(-5);
let tempDir = "";
let tempId = "";

const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage();
await page.setViewport({ width: 1360, height: 900 });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push("console: " + m.text());
});

const apiProjects = async () => (await (await fetch(BASE + "/api/projects")).json()).projects ?? [];
const shot = (name) => page.screenshot({ path: path.join(CAPTURES, `${name}.png`) });
const fillInput = async (sel, text) => {
  await page.click(sel);
  await page.keyboard.down("Control");
  await page.keyboard.press("KeyA");
  await page.keyboard.up("Control");
  await page.keyboard.press("Backspace");
  if (text) await page.type(sel, text);
};
const passEula = async () => {
  if (!(await page.$(".eula"))) return;
  await page.evaluate(() => {
    const body = document.querySelector(".eula-body");
    if (body) body.scrollTop = body.scrollHeight;
  });
  await page.waitForFunction(
    () => {
      const b = document.querySelector(".eula-btn");
      return Boolean(b && !b.disabled);
    },
    { timeout: 8000 },
  );
  await page.click(".eula-btn");
};
const waitStudio = async () => {
  try {
    await page.waitForSelector(".topbar", { timeout: 10000 });
  } catch {
    await page.waitForSelector(".studio-home", { timeout: 10000 });
    const openBtn = await page.$$(".home-card .home-card-actions button");
    if (!openBtn.length) throw new Error("首页没有可打开的工程");
    await openBtn[0].click();
    await page.waitForSelector(".topbar", { timeout: 15000 });
  }
};
const gotoHome = async (title) => {
  if (await page.$(".topbar")) await page.click(".tb-home");
  await page.waitForSelector(".studio-home", { timeout: 8000 });
  await page.waitForFunction(
    (t) => [...document.querySelectorAll(".home-card-head strong")].some((e) => e.textContent === t),
    { timeout: 8000 },
    title,
  );
};
const homeCardByTitle = async (title) => {
  const handle = await page.evaluateHandle(
    (t) => [...document.querySelectorAll(".home-card")].find((c) => c.querySelector(".home-card-head strong")?.textContent === t) ?? null,
    title,
  );
  const el = handle.asElement();
  if (!el) throw new Error(`首页找不到工程卡: ${title}`);
  return el;
};

try {
  await page.goto(BASE, { waitUntil: "networkidle2" });
  await passEula();
  await waitStudio();
  if (await page.$(".topbar")) {
    await page.click(".tb-home");
    await page.waitForSelector(".studio-home", { timeout: 8000 });
  }
  // 走真实的新建流程建一个临时工程(会写 autosave 文档),测完删掉
  await fillInput("#home-project-name", tempName);
  await page.click(".home-create button[type=submit]");
  await page.waitForSelector(".wizard", { timeout: 10000 });
  const createdRow = (await apiProjects()).find((p) => p.projectName === tempName);
  if (!createdRow) throw new Error("新建临时工程后列表里找不到");
  tempDir = createdRow.path;
  tempId = createdRow.projectId;
  steps.push(`临时工程: ${tempId} → ${tempDir}`);
  await page.goto(BASE, { waitUntil: "networkidle2" });
  await passEula();
  await waitStudio();
  await gotoHome(tempName);

  // 1) 取消与空名校验
  let card = await homeCardByTitle(tempName);
  await (await card.$(".home-card-actions button:last-child")).click();
  await page.waitForSelector(".home-card-rename input", { timeout: 5000 });
  const initial = await page.$eval(".home-card-rename input", (el) => el.value);
  if (initial !== tempName) errors.push("重命名输入框初始值不对: " + initial);
  await fillInput(".home-card-rename input", "   ");
  const emptyDisabled = await page.$eval(".home-card-actions .tb-btn--primary", (el) => el.disabled);
  if (!emptyDisabled) errors.push("空白名时保存按钮应该禁用");
  await fillInput(".home-card-rename input", "不该保存的名字");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector(".home-card-rename"), { timeout: 3000 });
  const stillOld = await page.evaluate(
    (t) => [...document.querySelectorAll(".home-card-head strong")].some((e) => e.textContent === t),
    tempName,
  );
  if (!stillOld) errors.push("Esc 取消后工程名不该变");
  steps.push("首页: Esc 取消 / 空白禁用通过");

  // 2) 首页卡片内联重命名(带首尾空格,应被裁掉)
  card = await homeCardByTitle(tempName);
  await (await card.$(".home-card-actions button:last-child")).click();
  await page.waitForSelector(".home-card-rename input", { timeout: 5000 });
  await fillInput(".home-card-rename input", "  改名后的工程  ");
  await shot("verify-rename-home-editing");
  await page.click(".home-card-actions .tb-btn--primary");
  await page.waitForFunction(
    () => [...document.querySelectorAll(".home-card-head strong")].some((e) => e.textContent === "改名后的工程"),
    { timeout: 8000 },
  );
  const afterHomeApi = await apiProjects();
  const rowApi = afterHomeApi.find((p) => p.projectId === tempId);
  if (!rowApi || rowApi.projectName !== "改名后的工程") errors.push("API 列表没同步新名字: " + JSON.stringify(rowApi));
  if (rowApi && rowApi.path !== tempDir) errors.push("重命名不该改目录: " + rowApi.path);
  if (!fs.existsSync(tempDir)) errors.push("重命名后原目录不见了");
  if (fs.existsSync(path.join(path.dirname(tempDir), "改名后的工程"))) errors.push("不该新建带新名字的目录");
  const cardHandle = await homeCardByTitle("改名后的工程");
  const folderText = await cardHandle.$eval(".home-card-path", (el) => el.textContent ?? "");
  if (!folderText.includes(tempName.slice(0, 6))) errors.push("卡片上的目录名不该跟着变: " + folderText);
  await shot("verify-rename-home-done");
  steps.push("首页卡片改名成功: " + folderText);

  // 3) 刷新后仍然保留
  await page.reload({ waitUntil: "networkidle2" });
  await passEula();
  await waitStudio();
  await page.click(".tb-home");
  await page.waitForSelector(".studio-home", { timeout: 8000 });
  await page.waitForFunction(
    () => [...document.querySelectorAll(".home-card-head strong")].some((e) => e.textContent === "改名后的工程"),
    { timeout: 8000 },
  );
  steps.push("刷新后首页仍显示新名字");

  // 4) 打开改名后的工程,顶栏跟着显示
  card = await homeCardByTitle("改名后的工程");
  await (await card.$(".home-card-actions button:first-child")).click();
  await page.waitForSelector(".topbar", { timeout: 15000 });
  await page.waitForFunction(
    () => (document.querySelector(".tb-project")?.textContent ?? "").trim() === "改名后的工程",
    { timeout: 8000 },
  );
  const topName = await page.$eval(".tb-project", (el) => (el.textContent ?? "").trim());
  if (topName !== "改名后的工程") errors.push("顶栏工程名不对: " + topName);
  steps.push("打开工程后顶栏显示新名字");

  // 5) 工程切换器里重命名当前工程,当前工程显示立即更新
  await page.click(".tb-project");
  await page.waitForSelector(".project-dialog[open]", { timeout: 5000 });
  const rows = await page.$$(".project-switcher-row");
  let targetRow = null;
  for (const r of rows) {
    const n = await r.$eval(".project-switcher-name", (el) => (el.textContent ?? "").trim());
    if (n === "改名后的工程") targetRow = r;
  }
  if (!targetRow) throw new Error("切换器里找不到临时工程");
  await (await targetRow.$('button[aria-label="重命名工程"]')).click();
  await page.waitForSelector(".project-switcher-rename input", { timeout: 5000 });
  const swValue = await page.$eval(".project-switcher-rename input", (el) => el.value);
  if (swValue !== "改名后的工程") errors.push("切换器重命名初始值不对: " + swValue);
  await fillInput(".project-switcher-rename input", "切换器改名");
  await page.click(".project-switcher-rename .tb-btn--primary");
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll(".project-switcher-name")].some((e) => e.textContent === "切换器改名") &&
      !document.querySelector(".project-switcher-rename"),
    { timeout: 8000 },
  );
  const currentText = await page.$eval(".project-switcher-current strong", (el) => (el.textContent ?? "").trim());
  if (currentText !== "切换器改名") errors.push("切换器当前工程名没更新: " + currentText);
  const topName2 = await page.$eval(".tb-project", (el) => (el.textContent ?? "").trim());
  if (topName2 !== "切换器改名") errors.push("切换器改名后顶栏没更新: " + topName2);
  await shot("verify-rename-switcher");
  steps.push("切换器改当前工程名并即时更新顶栏通过");
  await page.evaluate(() => {
    const btns = [...document.querySelectorAll(".project-dialog footer button")];
    btns.find((b) => b.textContent?.includes("关闭"))?.click();
  });
  await page.waitForFunction(() => !document.querySelector(".project-dialog[open]"), { timeout: 5000 });

  // 6) 等磁盘自动保存后再刷新,确认没有把旧名字写回去
  await new Promise((r) => setTimeout(r, 1200));
  await page.reload({ waitUntil: "networkidle2" });
  await passEula();
  await waitStudio();
  const topName3 = await page.$eval(".tb-project", (el) => (el.textContent ?? "").trim());
  if (topName3 !== "切换器改名") errors.push("刷新后当前工程名被写回旧值: " + topName3);
  const finalApi = (await apiProjects()).find((p) => p.projectId === tempId);
  if (!finalApi || finalApi.projectName !== "切换器改名") errors.push("最终列表名字不对: " + JSON.stringify(finalApi));
  steps.push("刷新后仍保持: " + topName3);
} catch (e) {
  errors.push("脚本异常: " + (e instanceof Error ? e.message : String(e)));
} finally {
  await browser.close();
  if (activeBackup !== null) fs.writeFileSync(ACTIVE_FILE, activeBackup);
  if (tempDir) {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}

console.log(steps.join("\n"));
console.log("ERRORS:", errors.length ? "\n" + errors.join("\n") : "无");
process.exit(errors.length ? 1 : 0);
