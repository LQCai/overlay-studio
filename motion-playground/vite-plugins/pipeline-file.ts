/**
 * 内容流水线落盘:<工程>/stages/pipeline.json。
 *
 * 跟 /api/overlay 同一套规矩 —— 写之前先比 mtime,对不上就 409,不盖掉别人的成果。
 * 流水线是纯写作数据,没有 INI / 归档那一套:它不参与「AI 初版 vs 用户终选」的学习闭环。
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";
import fs from "node:fs";
import path from "node:path";
import { resolveWorkspaceForProject } from "../scripts/project-workspace.mjs";

const REL = path.join("stages", "pipeline.json");

// 文件存在性和内容解析分开:写到一半的文件不能被当成「空的」盖掉。
function readJson(file: string): { doc?: unknown; mtime: number; error?: string } | null {
  let mtime: number;
  try {
    mtime = Math.floor(fs.statSync(file).mtimeMs);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    return { mtime: 0, error: "读不到流水线文件,检查一下工程文件夹的权限" };
  }
  try {
    return { doc: JSON.parse(fs.readFileSync(file, "utf8")), mtime };
  } catch {
    return { mtime, error: "流水线文件解析不了,可能正被写到一半" };
  }
}

export function pipelineFile(): Plugin {
  return {
    name: "pipeline-file",
    configureServer(server) {
      const root = server.config.root;

      const json = (res: ServerResponse, code: number, body: unknown) => {
        res.statusCode = code;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(body));
      };

      const idFrom = (req: IncomingMessage) => {
        const id = new URL(req.url || "/", "http://localhost").searchParams.get("projectId");
        return id && id.trim() ? id.trim() : undefined;
      };

      const locate = (projectId?: string) => {
        if (!projectId) throw new Error("缺少工程 id");
        const workspace = resolveWorkspaceForProject(root, projectId);
        return { dir: path.join(workspace, "stages"), file: path.join(workspace, REL) };
      };

      server.middlewares.use("/api/pipeline", (req, res) => {
        if (req.method === "GET") {
          let file: string;
          try {
            file = locate(idFrom(req)).file;
          } catch (e) {
            return json(res, 400, { ok: false, error: String(e) });
          }
          const cur = readJson(file);
          // 没有这份文件是常态(新工程还没写流水线),回 200:404 会让浏览器每次打开工程都报一条红。
          if (!cur) return json(res, 200, { ok: false, empty: true });
          if (cur.error) return json(res, 409, { ok: false, error: cur.error });
          return json(res, 200, { ok: true, doc: cur.doc, mtime: cur.mtime });
        }
        if (req.method !== "POST") return json(res, 405, { ok: false, error: "GET/POST only" });

        let body = "";
        req.on("data", (c) => (body += c));
        req.on("end", () => {
          try {
            const payload = JSON.parse(body || "null");
            const doc = payload?.doc;
            if (!doc || typeof doc !== "object")
              return json(res, 400, { ok: false, error: "没有流水线内容可存" });
            const projectId =
              typeof payload.projectId === "string" && payload.projectId
                ? payload.projectId
                : idFrom(req);
            const { dir, file } = locate(projectId);
            const cur = readJson(file);
            if (cur?.error) return json(res, 409, { ok: false, error: cur.error });
            if ((payload.expectedMtime ?? null) !== (cur?.mtime ?? null))
              return json(res, 409, { ok: false, error: "磁盘上的流水线在保存期间变了,重新载入后再存" });
            fs.mkdirSync(dir, { recursive: true });
            // 先写临时文件再改名:读的人不会拿到半份。
            const tmp = `${file}.${process.pid}-${Date.now()}.part`;
            fs.writeFileSync(tmp, JSON.stringify(doc, null, 2));
            fs.renameSync(tmp, file);
            json(res, 200, { ok: true, mtime: Math.floor(fs.statSync(file).mtimeMs) });
          } catch (e) {
            json(res, 500, { ok: false, error: `写入失败:${e}` });
          }
        });
      });
    },
  };
}
