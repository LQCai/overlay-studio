# scripts/

一次性验证与检查脚本（Puppeteer）。不参与应用构建，只用于回归检查页面交互和布局。

- 运行前提：开发服务器已在 `http://localhost:5177/` 运行；依赖从 `motion-playground/node_modules` 解析。
- 运行方式：`cd motion-playground && node ../tmp/scripts/verify-progress.mjs`（脚本用 `createRequire` 定位依赖，可从任意目录执行）。
- 产物：截图统一输出到 `../captures/`。
- 现有脚本：
  - `verify-ui.mjs`：首页 → 打开工程 → 新建向导 → 编辑台全流程。
  - `verify-empty.mjs`：拦截工程列表为空，验证首页空状态。
  - `verify-progress.mjs`：常驻进度条折叠/展开、更多菜单、向导进度延续。
  - `verify-image-barrage.mjs`：图片弹幕卡的效果库选中、面板多选上传、导出视图逐帧铺满率与时间纯函数校验。
  - `inspect-style.mjs` / `inspect-text.mjs` / `measure-topbar.mjs`：布局与文字基线检查。
  - `debug-ui.mjs`：页面报错、请求失败与控制台日志诊断。
- 新增脚本必须放在本目录，并更新上面的清单；不要把临时脚本留在 `motion-playground/` 根目录。
