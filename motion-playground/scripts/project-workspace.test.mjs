import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {
  AUTOSAVE_FILE,
  createWorkspace,
  findWorkspaceByProjectId,
  listWorkspaces,
  resolveHandoffDir,
  writeActiveProject,
  workspaceRoot,
} from "./project-workspace.mjs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "overlay-ws-"));
const root = path.join(tmp, "motion-playground");
fs.mkdirSync(root, { recursive: true });

try {
  const a = createWorkspace(root, { projectName: "测试工程 A" });
  assert.ok(fs.existsSync(path.join(a.dir, "studio.json")));
  assert.ok(fs.existsSync(resolveHandoffDir(a.dir)));
  writeActiveProject(root, { projectId: a.meta.projectId, workspacePath: a.dir });
  const list = listWorkspaces(root);
  assert.equal(list.length, 1);
  assert.equal(list[0].projectId, a.meta.projectId);
  const hit = findWorkspaceByProjectId(root, a.meta.projectId);
  assert.equal(hit?.dir, a.dir);
  fs.mkdirSync(path.join(a.dir, "autosave"), { recursive: true });
  fs.writeFileSync(
    path.join(a.dir, AUTOSAVE_FILE),
    JSON.stringify({ projectId: a.meta.projectId, cards: [] }),
  );
  const list2 = listWorkspaces(root);
  assert.ok(list2[0].updatedAt > 0);
  console.log("project-workspace.test.mjs ok");
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}