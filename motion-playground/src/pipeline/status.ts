import type { PipelineStatus } from "./usePipelineFile";

export const STATUS_TEXT: Record<PipelineStatus, string> = {
  idle: "没有打开工程",
  loading: "载入中…",
  ready: "已保存",
  saving: "保存中…",
  conflict: "磁盘上的版本变了",
  error: "出错了",
};
