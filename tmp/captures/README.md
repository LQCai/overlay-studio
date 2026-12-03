# captures/

界面验证截图与裁切放大图。用于对照 UI 改动前后的效果、定位文字错位/换行/溢出问题。

- 来源：`scripts/` 下的 Puppeteer 脚本直接截图，或用 FFmpeg 对已有截图裁切放大。
- 命名：`verify-*`（交互流程节点）、`inspect-*`（样式检查）、`style-*`（用户截图裁切）、`current-*`（改动前基线）、`fixed-*`（改动后对照）。
- 入库规则：单文件小于 1MB 的截图随功能提交；大体积录屏或原始素材不放这里，改放 `../binaries/`。
- 复现：运行 `node ../tmp/scripts/verify-ui.mjs` 等脚本会自动覆盖同名文件。
