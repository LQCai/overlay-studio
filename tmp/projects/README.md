# projects/

交互验证过程中由脚本创建的**临时工程副本**，避免污染真实的 `motion-playground/exports/projects/` 工程列表。

- 每个子目录都是一份标准工程工作区（`studio.json`、`autosave/`、`handoff/`、`media/`、`assets/`、`saves/`）。
- `verify-project-artifact/`、`进度条验证临时工程-*/` 来自历史验证脚本，保留作回归样本。
- 验证脚本创建新工程后，必须把 `exports/active-project.json` 恢复为原来的活跃工程（当前为 ep48），再把测试工程移到本目录。
- 这些工程只含空白编排和元信息，没有视频素材，因此可以入库；体积较大的素材请放在 `../binaries/` 且不要提交。
- 新增测试工程副本时，在本文件补一行说明它对应哪一次验证。
