import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {
  AUTOSAVE_FILE,
  createWorkspace,
  findWorkspaceByProjectId,
  listWorkspaces,
  renameWorkspace,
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

  const renamed = renameWorkspace(root, a.meta.projectId, "  测试工程 B  ");
  assert.equal(renamed.dir, a.dir);
  assert.equal(renamed.meta.projectName, "测试工程 B");
  assert.equal(fs.existsSync(a.dir), true);
  assert.equal(listWorkspaces(root)[0].projectName, "测试工程 B");
  assert.equal(
    JSON.parse(fs.readFileSync(path.join(a.dir, AUTOSAVE_FILE), "utf8")).projectName,
    "测试工程 B",
  );
  assert.throws(() => renameWorkspace(root, a.meta.projectId, "   "), /工程名不能为空/);
  assert.throws(() => renameWorkspace(root, a.meta.projectId, "长".repeat(81)), /最多 80 个字/);
  assert.throws(() => renameWorkspace(root, "missing-id", "新名字"), /找不到工程/);

  const b = createWorkspace(root, { projectName: "无存档工程" });
  const renamedB = renameWorkspace(root, b.meta.projectId, "改过名的工程");
  assert.equal(renamedB.meta.projectName, "改过名的工程");
  assert.equal(listWorkspaces(root).some((p) => p.projectName === "改过名的工程"), true);
  console.log("project-workspace.test.mjs ok");
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}