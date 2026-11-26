import fs from "node:fs";
import path from "node:path";

/** Windows 常见安装位；导出子进程继承 Vite 启动时的 PATH，易漏掉后来加的用户 PATH。 */
const WIN_BIN_CANDIDATES = [
  path.join("C:", "ffmpeg", "bin"),
  path.join(process.env.LOCALAPPDATA ?? "", "Microsoft", "WinGet", "Links"),
];

function dirHasFfmpeg(dir) {
  if (!dir) return false;
  try {
    return fs.existsSync(path.join(dir, "ffmpeg.exe")) && fs.existsSync(path.join(dir, "ffprobe.exe"));
  } catch {
    return false;
  }
}

export function ensureFfmpegOnPath() {
  if (process.platform !== "win32") return;
  const extra = process.env.OVERLAY_FFMPEG_BIN?.trim();
  const candidates = [...(extra ? [extra] : []), ...WIN_BIN_CANDIDATES];
  const wingetRoot = path.join(process.env.LOCALAPPDATA ?? "", "Microsoft", "WinGet", "Packages");
  try {
    if (fs.existsSync(wingetRoot)) {
      for (const name of fs.readdirSync(wingetRoot)) {
        if (!/^Gyan\.FFmpeg/i.test(name)) continue;
        const bin = path.join(wingetRoot, name, "ffmpeg-9.1-full_build", "bin");
        if (dirHasFfmpeg(bin)) candidates.push(bin);
        const alt = path.join(wingetRoot, name, "bin");
        if (dirHasFfmpeg(alt)) candidates.push(alt);
      }
    }
  } catch {
    /* ignore */
  }
  const sep = ";";
  const have = new Set((process.env.PATH ?? "").split(sep).map((p) => p.toLowerCase()));
  let prefix = "";
  for (const dir of candidates) {
    if (!dirHasFfmpeg(dir)) continue;
    const norm = path.normalize(dir);
    if (have.has(norm.toLowerCase())) continue;
    prefix += `${norm}${sep}`;
    have.add(norm.toLowerCase());
  }
  if (prefix) process.env.PATH = prefix + (process.env.PATH ?? "");
}

ensureFfmpegOnPath();