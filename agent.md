# Agent 操作手册

本文件给在本仓库工作的 Agent 看，记录项目约定与已完成的整理操作。改动规则沿用 `.gitignore` 首行：**只加不减，拿不准先开 issue**。

## 项目速览

- 应用入口：`motion-playground/`，开发服务器 `npm --prefix motion-playground run dev`，地址 `http://localhost:5177/`。
- 后端依赖：Node ≥ 22.12、npm、FFmpeg/ffprobe 在 PATH 中。导出透明 MOV 走 `/api/export`。
- 工程数据：本地工作区在 `motion-playground/exports/projects/`，活跃工程记录在 `exports/active-project.json`（当前为 ep48）。**不要手工改动活跃工程指针**，验证后必须恢复原值。
- 页面三层：`home`（工程列表）/ `wizard`（四步新建）/ `studio`（编辑台），状态在 `src/App.tsx` 的 `screen`。
- 验证脚本在 `tmp/scripts/`，运行前提是先启动开发服务器。

## tmp 目录分组规范（2026-12-03 整理，后续必须遵守）

tmp 只放**一次性、可再生**的本地产物。所有新文件必须按下表归位，不得散落在 `tmp/` 根目录或 `motion-playground/` 源码目录：

| 分组 | 内容 | 入库 |
|---|---|---|
| `tmp/captures/` | 界面验证截图、裁切放大图 | 是（单文件 < 1MB） |
| `tmp/scripts/` | 一次性 Puppeteer 验证/检查脚本 | 是 |
| `tmp/projects/` | 交互验证产生的临时工程副本 | 是（仅小体积编排/元信息） |
| `tmp/binaries/` | 压缩包、可执行文件、≥ 1MB 大文件 | **否**，`.gitignore` 已排除，只保留 README |

执行要点：

1. 每个分组必须有一份 `README.md` 说明用途、命名规则和清理方式；新增分组时同步创建。
2. 脚本依赖用 `createRequire(new URL("../../motion-playground/package.json", import.meta.url))` 解析，截图输出到 `tmp/captures/`。
3. 验证创建的测试工程用完移到 `tmp/projects/`，并把活跃工程恢复为原值。
4. 提交前运行 `git check-ignore -v <路径>` 确认大文件未被跟踪；`tmp/binaries/` 里只有 README 入库。
5. 根目录 `tmp/README.md` 是总索引，新增分组要更新它。

## 提交规范

- **按功能拆分提交**，一个 commit 只做一件事，例如：`feat(home): 工程首页与自动进入上次工程` / `feat(wizard): 四步新建工程向导` / `feat(progress): 编辑台常驻可折叠进度条` / `fix(style): 修正按钮换行与文字对齐` / `chore(tmp): 分组整理与 agent 规范`。
- 不提交大文件、视频/字体/音效素材、个人工作记忆（`.workbuddy/memory/`）、`exports/` 产物。
- 提交前检查 `git diff --check`，确认没有空白错误；`git status --short` 里不应出现意外文件。

## 验证方式

1. `cd motion-playground && npx tsc -p tsconfig.app.json --noEmit` —— 目前只剩 `WaterfallBridge.tsx` 两处历史错误（未改该文件），新增文件不得引入新错误。
2. `npm run lint` —— oxlint 应无新增问题。
3. `node ../tmp/scripts/verify-ui.mjs`、`verify-progress.mjs`、`verify-empty.mjs` —— 浏览器端交互回归。
4. 视觉改动用截图对照 `tmp/captures/`，确认无文字换行、错位、按钮溢出。
5. `npm run build` 依赖 `build-inputs.json` 哈希清单，改动源码后需维护者更新清单；日常以开发服务器编译 + 浏览器验证为准。

## 已知遗留

- `WaterfallBridge.tsx` 的两处历史类型错误未处理（本次未改该文件）。
- 顶栏在 1360px 宽度下历史性横向溢出，低频按钮已收进「⋯」菜单，但窄屏导出按钮仍可能被裁。
- 工程删除/归档没有后端接口，首页暂不提供删除入口。
- 应用内没有 AI 生成编排入口，当前靠 `handoff/` 文件交接外部生成后取回。
