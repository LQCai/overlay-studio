import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/** @param {string} dir @param {(err?: Error) => void} done */
export function revealFolderInShell(dir, done) {
  const target = path.normalize(path.resolve(dir));
  if (!fs.existsSync(target)) {
    done(new Error("工程文件夹不存在"));
    return;
  }
  if (process.platform === "win32") {
    let settled = false;
    const finish = (err) => {
      if (settled) return;
      settled = true;
      done(err);
    };
    const child = spawn("explorer.exe", [target], {
      windowsHide: false,
      stdio: "ignore",
      detached: true,
    });
    child.once("error", (err) => finish(new Error(err.message || "无法启动资源管理器")));
    child.once("spawn", () => {
      child.unref();
      finish();
    });
    return;
  }
  const command = process.platform === "darwin" ? "open" : "xdg-open";
  execFile(command, [target], { windowsHide: false }, (err) => {
    done(err ? new Error(err.message || "无法打开文件夹") : undefined);
  });
}

/** explorer 已打开文件夹时 Node 仍可能得到 exit code 1 的 execFile 报错文案 */
export function isExplorerLaunchQuirk(message) {
  return typeof message === "string" && /^Command failed:\s*explorer\.exe\b/i.test(message);
}