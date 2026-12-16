import fs from "node:fs";
import path from "node:path";
import { revealFolderInShell } from "./scripts/reveal-folder.mjs";
import type { Plugin } from "vite";
import {
  AUTOSAVE_FILE,
  createWorkspace,
  findWorkspaceByProjectId,
  listWorkspaces,
  readActiveProject,
  readStudioJson,
  renameWorkspace,
  touchWorkspace,
  resolveWorkspacePath,
  writeActiveProject,
  workspaceRoot,
} from "./scripts/project-workspace.mjs";

function json(res: import("node:http").ServerResponse, code: number, body: unknown) {
  res.statusCode = code;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

function projectApiSuffix(reqUrl: string) {
  const raw = (reqUrl || "/").split("?")[0];
  let suffix = raw.startsWith("/api/projects") ? raw.slice("/api/projects".length) || "/" : raw;
  if (!suffix.startsWith("/")) suffix = "/" + suffix;
  return suffix;
}

async function readJsonBody(req: import("node:http").IncomingMessage, limit = 65536) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > limit) throw new Error("请求过大");
  }
  return JSON.parse(body || "{}");
}

export function projectWorkspaceApiPlugin(): Plugin {
  return {
    name: "project-workspace-api",
    configureServer(server) {
      const root = server.config.root;

      server.middlewares.use((req, res, next) => {
        const pathname = (req.url || "").split("?")[0];
        if (pathname !== "/api/project-reveal" || req.method !== "POST") return next();
        let body = "";
        req.on("data", (chunk) => {
          body += chunk;
          if (body.length > 65536) req.destroy();
        });
        req.on("end", () => {
          try {
            const parsed = JSON.parse(body || "{}") as { path?: string };
            const dir = resolveWorkspacePath(root, parsed.path);
            revealFolderInShell(dir, (err) => {
              if (err) json(res, 400, { ok: false, error: err.message });
              else json(res, 200, { ok: true, path: dir });
            });
          } catch (e) {
            json(res, 400, { ok: false, error: e instanceof Error ? e.message : String(e) });
          }
        });
        req.on("error", () => json(res, 400, { ok: false, error: "读取请求失败" }));
      });

      server.middlewares.use("/api/projects", (req, res) => {
        void (async () => {
        const suffix = projectApiSuffix(req.url || "/");
        try {
          if (req.method === "GET" && (suffix === "/" || suffix === "")) {
            fs.mkdirSync(workspaceRoot(root), { recursive: true });
            return json(res, 200, { ok: true, projects: listWorkspaces(root), active: readActiveProject(root) });
          }

          if (req.method === "POST" && suffix === "/") {
            const body = await readJsonBody(req);
            const { projectId, projectName } = body;
            const existing =
              typeof projectId === "string" && projectId
                ? findWorkspaceByProjectId(root, projectId)
                : null;
            if (existing) {
              const meta = touchWorkspace(existing.dir, {
                projectName: projectName ?? existing.meta?.projectName,
              });
              return json(res, 200, { ok: true, ...existing, meta });
            }
            const created = createWorkspace(root, { projectId, projectName });
            return json(res, 200, { ok: true, dir: created.dir, meta: created.meta });
          }

          if (req.method === "POST" && suffix === "/reveal-path") {
            const body = await readJsonBody(req);
            const dir = resolveWorkspacePath(root, body.path);
            return await new Promise<void>((resolve) => {
              revealFolderInShell(dir, (err) => {
                json(res, err ? 400 : 200, err ? { ok: false, error: err.message } : { ok: true, path: dir });
                resolve();
              });
            });
          }

          if (req.method === "POST" && suffix === "/activate") {
            const body = await readJsonBody(req);
            const { projectId } = body;
            if (typeof projectId !== "string" || !projectId) throw new Error("缺少 projectId");
            const hit = findWorkspaceByProjectId(root, projectId);
            if (!hit) throw new Error("找不到工程");
            const active = writeActiveProject(root, { projectId, workspacePath: hit.dir });
            return json(res, 200, { ok: true, active, workspacePath: hit.dir, meta: hit.meta });
          }

          const workspaceMatch = /^\/([^/]+)\/workspace$/.exec(suffix);
          if (req.method === "GET" && workspaceMatch) {
            const projectId = decodeURIComponent(workspaceMatch[1]);
            const hit = findWorkspaceByProjectId(root, projectId);
            if (!hit) return json(res, 404, { ok: false, error: "找不到工程" });
            return json(res, 200, { ok: true, workspacePath: hit.dir, meta: readStudioJson(hit.dir) });
          }

          const autosaveMatch = /^\/([^/]+)\/autosave$/.exec(suffix);
          const renameMatch = /^\/([^/]+)\/rename$/.exec(suffix);
          const revealMatch = /^\/([^/]+)\/reveal$/.exec(suffix);
          if (req.method === "POST" && renameMatch) {
            const projectId = decodeURIComponent(renameMatch[1]);
            const body = await readJsonBody(req);
            const renamed = renameWorkspace(root, projectId, body.projectName);
            return json(res, 200, { ok: true, ...renamed });
          }
          if (req.method === "POST" && revealMatch) {
            const projectId = decodeURIComponent(revealMatch[1]);
            const hit = findWorkspaceByProjectId(root, projectId);
            if (!hit) return json(res, 404, { ok: false, error: "找不到工程" });
            return await new Promise<void>((resolve) => {
              revealFolderInShell(hit.dir, (err) => {
                json(
                  res,
                  err ? 400 : 200,
                  err ? { ok: false, error: err.message } : { ok: true, path: hit.dir },
                );
                resolve();
              });
            });
          }
          if (req.method === "GET" && autosaveMatch) {
            const projectId = decodeURIComponent(autosaveMatch[1]);
            const hit = findWorkspaceByProjectId(root, projectId);
            if (!hit) return json(res, 404, { ok: false, error: "找不到工程" });
            const file = path.join(hit.dir, AUTOSAVE_FILE);
            if (!fs.existsSync(file)) return json(res, 200, { ok: true, doc: null });
            const doc = JSON.parse(fs.readFileSync(file, "utf8"));
            return json(res, 200, { ok: true, doc });
          }

          return json(res, 404, { ok: false, error: "未知路由" });
        } catch (e) {
          if (!res.headersSent) {
            return json(res, 400, { ok: false, error: e instanceof Error ? e.message : String(e) });
          }
        }
        })();
      });
    },
  };
}