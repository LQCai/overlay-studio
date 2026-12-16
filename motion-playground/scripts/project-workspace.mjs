import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

export const STUDIO_FILE = "studio.json";
export const AUTOSAVE_FILE = "autosave/当前工程.overlay.json";
export const ACTIVE_FILE = "active-project.json";

/** 不是工程根目录,只是误落在 projects 下的子目录名 */
export const RESERVED_WORKSPACE_DIR_NAMES = new Set([
  "autosave",
  "handoff",
  "media",
  "assets",
  "saves",
  "工程自动保存",
  "归档",
  "review-logs",
]);

export function workspaceRoot(root) {
  return path.join(root, "exports", "projects");
}

export function activeProjectFile(root) {
  return path.join(root, "exports", ACTIVE_FILE);
}

export function sanitizeDirName(name, id) {
  const clean = String(name || "未命名工程")
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 48);
  const short = String(id || randomUUID()).slice(0, 8);
  return (clean || "未命名工程") + "-" + short;
}

export function workspaceLayout(dir) {
  return {
    root: dir,
    studio: path.join(dir, STUDIO_FILE),
    autosave: path.join(dir, "autosave"),
    handoff: path.join(dir, "handoff"),
    media: path.join(dir, "media"),
    assets: path.join(dir, "assets"),
    saves: path.join(dir, "saves"),
  };
}

export function ensureWorkspaceDirs(dir) {
  const layout = workspaceLayout(dir);
  for (const sub of [layout.autosave, layout.handoff, layout.media, layout.assets, layout.saves]) {
    fs.mkdirSync(sub, { recursive: true });
  }
  fs.mkdirSync(path.join(layout.handoff, "归档"), { recursive: true });
  fs.mkdirSync(path.join(layout.handoff, "review-logs"), { recursive: true });
  return layout;
}

export function readStudioJson(dir) {
  const file = path.join(dir, STUDIO_FILE);
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

export function writeStudioJson(dir, meta) {
  const file = path.join(dir, STUDIO_FILE);
  const tmp = file + "." + process.pid + ".tmp";
  const next = { ...meta, updatedAt: new Date().toISOString() };
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2));
  fs.renameSync(tmp, file);
  return next;
}

export function inferMetaFromAutosave(dir) {
  const auto = path.join(dir, AUTOSAVE_FILE);
  if (!fs.existsSync(auto)) return null;
  try {
    const doc = JSON.parse(fs.readFileSync(auto, "utf8"));
    if (!doc?.projectId) return null;
    return {
      projectId: doc.projectId,
      projectName: doc.projectName || "未命名工程",
    };
  } catch {
    return null;
  }
}

export function findWorkspaceByProjectId(root, projectId) {
  const base = workspaceRoot(root);
  if (!fs.existsSync(base)) return null;
  for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    if (RESERVED_WORKSPACE_DIR_NAMES.has(entry.name)) continue;
    const dir = path.join(base, entry.name);
    let meta = readStudioJson(dir);
    if (!meta) meta = inferMetaFromAutosave(dir);
    if (meta?.projectId === projectId) return { dir, meta };
  }
  return null;
}

export function resolveWorkspacePath(root, requested) {
  if (typeof requested !== "string" || !requested.trim()) throw new Error("缺少工程路径");
  const base = path.resolve(workspaceRoot(root));
  const dir = path.resolve(requested.trim());
  if (!dir.startsWith(base + path.sep) && dir !== base) throw new Error("工程路径越界");
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new Error("工程文件夹不存在");
  return dir;
}

export function createWorkspace(root, doc = {}) {
  const projectId = typeof doc.projectId === "string" && doc.projectId ? doc.projectId : randomUUID();
  const projectName = typeof doc.projectName === "string" ? doc.projectName : "未命名工程";
  const base = workspaceRoot(root);
  fs.mkdirSync(base, { recursive: true });
  let folder = sanitizeDirName(projectName, projectId);
  let dir = path.join(base, folder);
  for (let n = 2; fs.existsSync(dir); n++) {
    dir = path.join(base, `${folder}-${n}`);
  }
  fs.mkdirSync(dir, { recursive: true });
  ensureWorkspaceDirs(dir);
  const meta = writeStudioJson(dir, {
    projectId,
    projectName,
    createdAt: new Date().toISOString(),
  });
  return { dir, meta };
}

export function touchWorkspace(dir, patch = {}) {
  const prev = readStudioJson(dir) || inferMetaFromAutosave(dir) || {};
  return writeStudioJson(dir, { ...prev, ...patch });
}

/** 只改工程显示名:目录名保持不动,免得素材引用和正在打开的工程路径跟着失效。 */
export function renameWorkspace(root, projectId, rawName) {
  const projectName = String(rawName ?? "").replace(/[\u0000-\u001f]/g, " ").trim();
  if (!projectName) throw new Error("工程名不能为空");
  if (Array.from(projectName).length > 80) throw new Error("工程名最多 80 个字");
  const hit = findWorkspaceByProjectId(root, projectId);
  if (!hit) throw new Error("找不到工程");
  const meta = touchWorkspace(hit.dir, { projectName });
  const auto = path.join(hit.dir, AUTOSAVE_FILE);
  try {
    if (fs.existsSync(auto)) {
      const doc = JSON.parse(fs.readFileSync(auto, "utf8"));
      if (doc && typeof doc === "object" && !Array.isArray(doc)) {
        doc.projectName = projectName;
        const tmp = auto + "." + process.pid + ".tmp";
        fs.writeFileSync(tmp, JSON.stringify(doc, null, 2));
        fs.renameSync(tmp, auto);
      }
    }
  } catch {
    /* 自动存档损坏不该挡住改名:studio.json 与列表已经更新 */
  }
  return { dir: hit.dir, meta };
}

export function workspaceUpdatedAt(dir) {
  const auto = path.join(dir, AUTOSAVE_FILE);
  const studio = path.join(dir, STUDIO_FILE);
  let ms = 0;
  for (const f of [auto, studio]) {
    try {
      ms = Math.max(ms, fs.statSync(f).mtimeMs);
    } catch {
      /* ignore */
    }
  }
  try {
    ms = Math.max(ms, fs.statSync(dir).mtimeMs);
  } catch {
    /* ignore */
  }
  return ms ? Math.floor(ms) : 0;
}

export function listWorkspaces(root) {
  const base = workspaceRoot(root);
  if (!fs.existsSync(base)) return [];
  const items = [];
  for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    if (RESERVED_WORKSPACE_DIR_NAMES.has(entry.name)) continue;
    const dir = path.join(base, entry.name);
    let meta = readStudioJson(dir);
    if (!meta) {
      const inferred = inferMetaFromAutosave(dir);
      if (inferred) {
        meta = writeStudioJson(dir, { ...inferred, createdAt: new Date().toISOString() });
      }
    }
    if (!meta?.projectId) continue;
    items.push({
      projectId: meta.projectId,
      projectName: meta.projectName || "未命名工程",
      folderName: entry.name,
      path: dir,
      updatedAt: workspaceUpdatedAt(dir),
    });
  }
  return items.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function resolveHandoffDir(workspacePath) {
  return path.join(workspacePath, "handoff");
}

export function readActiveProject(root) {
  const file = activeProjectFile(root);
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

export function writeActiveProject(root, { projectId, workspacePath }) {
  const handoffPath = resolveHandoffDir(workspacePath);
  ensureWorkspaceDirs(workspacePath);
  const payload = {
    projectId,
    workspacePath,
    handoffPath,
    updatedAt: new Date().toISOString(),
  };
  const file = activeProjectFile(root);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + "." + process.pid + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2));
  fs.renameSync(tmp, file);
  return payload;
}

export function resolveProjectHandoff(root, projectId) {
  if (!projectId) {
    const active = readActiveProject(root);
    if (active?.handoffPath && fs.existsSync(active.handoffPath)) return active.handoffPath;
    throw new Error("没有活跃工程，请先创建或切换工程");
  }
  const hit = findWorkspaceByProjectId(root, projectId);
  if (!hit) throw new Error("找不到工程工作区");
  return resolveHandoffDir(hit.dir);
}

export function resolveWorkspaceForProject(root, projectId) {
  const active = readActiveProject(root);
  if (active?.projectId === projectId && active.workspacePath && fs.existsSync(active.workspacePath)) {
    return active.workspacePath;
  }
  const hit = findWorkspaceByProjectId(root, projectId);
  if (!hit) throw new Error("找不到工程工作区");
  return hit.dir;
}

export function workspaceMediaFile(root, projectId, rel) {
  const workspacePath = resolveWorkspaceForProject(root, projectId);
  const clean = decodeURIComponent(rel).replace(/^\/+/, "");
  const file = path.resolve(workspacePath, clean);
  const mediaRoot = path.join(workspacePath, "media") + path.sep;
  const assetsRoot = path.join(workspacePath, "assets") + path.sep;
  if (!file.startsWith(mediaRoot) && !file.startsWith(assetsRoot)) throw new Error("素材路径越界");
  return file;
}