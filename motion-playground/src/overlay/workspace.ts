export interface WorkspaceMeta {
  projectId: string;
  projectName: string;
  folderName?: string;
  path?: string;
  updatedAt?: number;
}

export interface ActiveProjectPointer {
  projectId: string;
  workspacePath: string;
  handoffPath: string;
}

export async function listProjects(): Promise<{
  projects: WorkspaceMeta[];
  active: ActiveProjectPointer | null;
}> {
  const r = await fetch("/api/projects", { cache: "no-store" });
  const d = await r.json();
  if (!d?.ok) throw new Error(d?.error ?? "无法读取工程列表");
  return { projects: d.projects ?? [], active: d.active ?? null };
}

export async function ensureProject(projectId?: string, projectName?: string) {
  const r = await fetch("/api/projects", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectId, projectName }),
  });
  const d = await r.json();
  if (!d?.ok) throw new Error(d?.error ?? "无法创建工程");
  return d as { dir: string; meta: WorkspaceMeta };
}

export async function activateProject(projectId: string): Promise<ActiveProjectPointer> {
  const r = await fetch("/api/projects/activate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectId }),
  });
  const d = await r.json();
  if (!d?.ok) throw new Error(d?.error ?? "无法切换工程");
  return d.active as ActiveProjectPointer;
}

export async function renameProject(projectId: string, projectName: string): Promise<WorkspaceMeta> {
  const r = await fetch(`/api/projects/${encodeURIComponent(projectId)}/rename`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectName }),
  });
  const d = await r.json();
  if (!d?.ok) throw new Error(d?.error ?? "无法重命名工程");
  return d.meta as WorkspaceMeta;
}

export async function loadAutosaveDoc(projectId: string) {
  const r = await fetch(`/api/projects/${encodeURIComponent(projectId)}/autosave`, { cache: "no-store" });
  const d = await r.json();
  if (!d?.ok) throw new Error(d?.error ?? "无法读取自动保存");
  return d.doc as unknown;
}

export const ACTIVE_PROJECT_KEY = "overlayStudioActiveProjectId";

function isExplorerLaunchQuirk(message: unknown) {
  return typeof message === "string" && /^Command failed:\s*explorer\.exe\b/i.test(message);
}

async function parseApiJson(r: Response) {
  const d = await r.json().catch(() => null);
  if (r.ok && d?.ok) return d as { ok: true; path?: string };
  if (isExplorerLaunchQuirk(d?.error)) return { ok: true as const, path: d?.path as string | undefined };
  throw new Error(d?.error ?? `无法连接本地服务 (HTTP ${r.status})`);
}

export async function revealProjectFolder(projectId: string, workspacePath?: string): Promise<string> {
  if (!workspacePath) {
    const r = await fetch(`/api/projects/${encodeURIComponent(projectId)}/reveal`, { method: "POST" });
    const d = await parseApiJson(r);
    return (d.path as string) || "";
  }
  const r = await fetch("/api/project-reveal", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path: workspacePath }),
  });
  const d = await parseApiJson(r);
  return (d.path as string) || workspacePath;
}

/** 启动时合并 localStorage、active-project.json 与磁盘列表，避免 id 与目录错配。 */
export function resolveStartupProject(
  projects: WorkspaceMeta[],
  active: ActiveProjectPointer | null,
  storedId: string,
): { projectId: string; path: string } | null {
  if (!projects.length) return null;
  let id = storedId.trim();
  if (id && !projects.some((p) => p.projectId === id)) id = "";
  if (!id) id = active?.projectId || "";
  let row = id ? projects.find((p) => p.projectId === id) : undefined;
  if (!row && active?.projectId) {
    row = projects.find((p) => p.projectId === active.projectId);
    if (row) id = row.projectId;
  }
  if (!row) {
    row = projects[0];
    id = row.projectId;
  }
  if (!row.path) return null;
  return { projectId: id, path: row.path };
}