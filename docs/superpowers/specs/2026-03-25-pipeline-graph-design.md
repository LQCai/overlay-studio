# 写作五段观点关联图 — 设计说明

## 目的

在写作流程页提供思维导图式画布，一览选题→观点→证明→脚本→口播的结构与逻辑链，支撑拖拽布局与构思便利贴；成片仍以 `script.segments` 顺序 + `voiceover.text` 为真源。

## 节点

| kind | id 规则 | 数据真源 |
|------|---------|----------|
| stage | `stage:{topic\|viewpoint\|proof\|script\|voiceover}` | 固定五步 |
| topic | `node:topic` | `doc.topic` |
| viewpoint | `node:viewpoint` | `doc.viewpoint` |
| voiceover | `node:voiceover` | `doc.voiceover` |
| proofItem | `proof:{item.id}` | `doc.proof.items[]` |
| segment | `seg:{segment.id}` | `doc.script.segments[]` |
| idea | `idea:{uuid}` | 仅 `graph` |

## 边

- **派生（不持久化）**：`pipelineOrder`、`stageContains`、`supports`（观点←证据）、`scriptFlow`（段 i 的 nextQuestion 接下一段 question，断链标 warn）。
- **持久化**：`relates`（`user: true`），仅连接构思，不改编排 JSON。

## 同步

1. `ensureGraph(doc)`：补齐系统节点坐标，保留 `idea` 与用户边；删除已无 ref 的 proof/segment 节点。
2. 拖动画布只更新 `graph.nodes[].x/y`。
3. 表单增删证据/段落时 ref 节点自动增删；新节点用 dagre 子布局落位。

## 分支约定

画布分支与 `idea` 不进口播；未来 `branch` 类型需显式标 `primary` 才写回 `segments` 顺序（v1.1）。

## UI

写作页为**左右分栏**：左侧为**当前步子的图**（不是五步整张图），右侧为**表单**；单击节点在右侧高亮对应字段并可编辑。每步视口单独记在 `sessionStorage`。未核实证据与断链问题链在节点/边上提示。