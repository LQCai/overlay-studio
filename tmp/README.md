# tmp 目录约定

这里存放**一次性、可再生**的本地产物：界面验证截图、临时验证脚本、测试工程和大体积下载物。
它不是运行时数据目录，也不是导出目录（正式导出在 `motion-playground/exports/`）。

## 分组

| 目录 | 放什么 | 是否进仓库 |
|---|---|---|
| `captures/` | Puppeteer/FFmpeg 生成的界面截图、裁切放大图 | 进仓库（单文件小于 1MB） |
| `scripts/` | 一次性的 Puppeteer 验证与检查脚本 | 进仓库 |
| `projects/` | 交互验证时创建的临时工程副本 | 进仓库（仅小体积编排/元信息） |
| `binaries/` | 大体积下载物、压缩包、二进制依赖 | **不进仓库**，已由根目录 `.gitignore` 排除 |

每个分组都有自己的 `README.md` 说明用途和命名规则。新增分组时必须同时新增该说明文件。

## 新文件怎么归位

1. 截图、录屏截帧 → `captures/`；命名带用途前缀（`verify-`、`inspect-`、`style-`、`current-`、`fixed-`）。
2. 验证脚本 → `scripts/`；脚本通过 `createRequire` 从 `motion-playground/package.json` 解析依赖，截图输出到 `captures/`。
3. 测试工程目录 → `projects/`；验证完把活跃工程恢复原状，工程副本留在这里作为回归样本。
4. 单个文件 ≥ 1MB，或本身是压缩包/可执行文件 → `binaries/`，不要提交。

## 清理

`binaries/` 可以随时删除后重新下载。`captures/` 中已失去参考价值的旧截图可以清理，清理后同步更新对应分组 README。
`projects/` 中的测试工程不要放回 `motion-playground/exports/projects/`，避免污染真实工程列表。
