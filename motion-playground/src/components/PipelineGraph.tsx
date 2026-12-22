import {
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
  type Viewport,
  MarkerType,
  useEdgesState,
  useNodesState,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addIdeaNode,
  addRelatesEdge,
  applyNodePositions,
  buildFlowForStage,
  ensureGraph,
  nodeLabel,
  removeGraphNode,
  removeUserEdge,
  segmentNodeId,
  type FlowNodeData,
} from "../pipeline/graphModel";
import { layoutNodes } from "../pipeline/graphLayout";
import { optionName, ROLES } from "../pipeline/options";
import type { PipelineDoc, StageId } from "../pipeline/types";

const KIND_LABEL: Record<string, string> = {
  stage: "阶段",
  topic: "选题",
  viewpoint: "观点",
  proofItem: "证据",
  segment: "段落",
  voiceover: "口播",
  idea: "便利贴",
  branch: "分支",
};

function PipelineNodeCard({ data, selected }: NodeProps<Node<FlowNodeData>>) {
  const d = data;
  const kind = d?.kind ?? "idea";
  const title = d?.title ?? "…";
  const subtitle = d?.subtitle;
  const warnings = d?.warnings ?? [];
  return (
    <div className={`pl-gnode pl-gnode--${kind} ${selected ? "is-selected" : ""}`}>
      <Handle type="target" position={Position.Left} className="pl-gnode-handle" />
      <Handle type="source" position={Position.Right} className="pl-gnode-handle" />
      <span className="pl-gnode-kind">{KIND_LABEL[kind] ?? kind}</span>
      <b className="pl-gnode-title">{title}</b>
      {subtitle && <span className="pl-gnode-sub">{subtitle}</span>}
      {warnings.length > 0 && (
        <ul className="pl-gnode-warn">
          {warnings.slice(0, 2).map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

const nodeTypes = { pipeline: PipelineNodeCard };

function clipText(s: string, n: number) {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
}

function ScriptProgressView({
  doc,
  selectedId,
  onSelectNode,
}: {
  doc: PipelineDoc;
  selectedId: string | null;
  onSelectNode: (id: string | null) => void;
}) {
  const segments = doc.script.segments;
  if (!segments.length) {
    return (
      <div className="pl-script-progress is-empty">
        <div className="pl-script-progress-empty">
          <b>还没有段落</b>
          <span>先在右侧选框架生成段落，或点「+ 段落」加一段，这里会按顺序显示进度。</span>
        </div>
      </div>
    );
  }

  const drafted = segments.filter((s) => s.draft.trim()).length;
  const links = segments.map((seg, i) => {
    if (i === 0) return true;
    const prev = segments[i - 1];
    const outgoing = prev.nextQuestion.trim();
    const incoming = seg.question.trim();
    return Boolean(outgoing && incoming && outgoing === incoming);
  });
  const broken = links.filter((ok) => !ok).length;
  const hasSelected = segments.some((s) => segmentNodeId(s.id) === selectedId);

  return (
    <div className="pl-script-progress">
      <div className="pl-script-progress-head">
        <div className="pl-script-progress-title">
          <b>脚本进度</b>
          <span className="pl-hint">按顺序看段落，点一段在右侧改</span>
        </div>
        <div className="pl-script-progress-meta">
          <span>
            {drafted}/{segments.length} 段有草稿
          </span>
          <span className={broken ? "is-warn" : "is-ok"}>
            {broken ? `${broken} 处衔接断开` : "问题链衔接正常"}
          </span>
          {hasSelected && (
            <button type="button" className="pl-btn pl-btn--ghost" onClick={() => onSelectNode(null)}>
              看全部段落
            </button>
          )}
        </div>
      </div>

      <div className="pl-script-progress-track" aria-label="脚本段落进度">
        {segments.map((seg, i) => {
          const id = segmentNodeId(seg.id);
          const active = selectedId === id;
          const done = Boolean(seg.draft.trim());
          const warn = !links[i];
          return (
            <button
              key={seg.id}
              type="button"
              className={`pl-script-progress-seg${done ? " is-done" : ""}${active ? " is-on" : ""}${warn ? " is-warn" : ""}`}
              title={`第 ${i + 1} 段：${seg.title.trim() || "未命名段落"}`}
              onClick={() => onSelectNode(id)}
            >
              {done ? "✓" : i + 1}
            </button>
          );
        })}
      </div>

      <ol className="pl-script-steps">
        {segments.map((seg, i) => {
          const id = segmentNodeId(seg.id);
          const active = selectedId === id;
          const done = Boolean(seg.draft.trim());
          const role = optionName(ROLES, seg.role);
          const warn = !links[i];
          const nextBroken = i < segments.length - 1 && !links[i + 1];
          return (
            <li key={seg.id}>
              <button
                type="button"
                className={`pl-script-step${done ? " is-done" : ""}${active ? " is-on" : ""}${warn ? " is-warn" : ""}`}
                onClick={() => onSelectNode(id)}
                aria-pressed={active}
              >
                <span className="pl-script-step-no">{done ? "✓" : i + 1}</span>
                <span className="pl-script-step-main">
                  <span className="pl-script-step-meta">
                    <span>第 {i + 1} 段</span>
                    {role && <em>{role}</em>}
                    {done ? (
                      <span className="pl-script-step-ok">草稿 {seg.draft.trim().length} 字</span>
                    ) : (
                      <span className="pl-script-step-todo">未写草稿</span>
                    )}
                    {warn && <span className="pl-script-step-alert">没接上上一段的问题</span>}
                  </span>
                  <b>{seg.title.trim() || `第 ${i + 1} 段`}</b>
                  {seg.question.trim() && (
                    <span className="pl-script-step-q">回答：{clipText(seg.question, 52)}</span>
                  )}
                  {i < segments.length - 1 && (
                    <span className={`pl-script-step-next${nextBroken ? " is-warn" : ""}`}>
                      {seg.nextQuestion.trim()
                        ? `→ 下一段：${clipText(seg.nextQuestion, 52)}`
                        : "→ 还没写留给下一段的问题"}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function viewportStorageKey(projectId: string | undefined, stage: StageId) {
  return `pl-graph-vp-${projectId ?? "default"}-${stage}`;
}

function readViewport(key: string): Viewport | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const v = JSON.parse(raw) as Viewport;
    if (typeof v.x === "number" && typeof v.y === "number" && typeof v.zoom === "number") return v;
  } catch {
    /* ignore */
  }
  return null;
}

/** 仅在工程首次打开图谱时 fitView；之后记住平移缩放，切步/点节点不再重置。 */
function GraphViewportBoot({
  projectId,
  stage,
  nodeCount,
}: {
  projectId?: string;
  stage: StageId;
  nodeCount: number;
}) {
  const { fitView, setViewport } = useReactFlow();
  const bootedKey = useRef<string | null>(null);

  useEffect(() => {
    const keyId = `${projectId ?? "default"}:${stage}`;
    if (bootedKey.current === keyId || nodeCount < 1) return;

    const key = viewportStorageKey(projectId, stage);
    const saved = readViewport(key);
    // 定时器真正执行后才算适配完成；否则 StrictMode 清理掉首轮定时器后会误判成已适配。
    const t = window.setTimeout(() => {
      bootedKey.current = keyId;
      if (saved) {
        void setViewport(saved, { duration: 0 });
      } else {
        void fitView({ padding: 0.14, duration: 0 });
      }
    }, 30);
    return () => window.clearTimeout(t);
  }, [projectId, stage, nodeCount, fitView, setViewport]);

  return null;
}

interface PipelineGraphCanvasProps {
  doc: PipelineDoc;
  stage: StageId;
  onChange: (next: PipelineDoc) => void;
  onSelectNode: (id: string | null) => void;
  selectedId: string | null;
  fitSignal: number;
}

function PipelineGraphCanvas({
  doc,
  stage,
  onChange,
  onSelectNode,
  selectedId,
  fitSignal,
}: PipelineGraphCanvasProps) {
  const { fitView } = useReactFlow();
  const fitSignalRef = useRef(fitSignal);

  useEffect(() => {
    if (fitSignalRef.current === fitSignal) return;
    fitSignalRef.current = fitSignal;
    const t = window.setTimeout(() => void fitView({ padding: 0.14, duration: 200 }), 60);
    return () => window.clearTimeout(t);
  }, [fitSignal, fitView]);
  const vpKey = viewportStorageKey(doc.projectId, stage);
  const { graphNodes, derived, userEdges } = useMemo(
    () => buildFlowForStage(doc, stage),
    [doc, stage],
  );

  const flowNodes: Node<FlowNodeData>[] = useMemo(
    () =>
      graphNodes.map((n) => ({
        id: n.id,
        type: "pipeline",
        position: { x: n.x, y: n.y },
        data: nodeLabel(doc, n),
        className: "pl-gnode-wrap",
        draggable: true,
      })),
    [doc, graphNodes],
  );

  const nodeIds = useMemo(() => new Set(flowNodes.map((n) => n.id)), [flowNodes]);

  const initialEdges: Edge[] = useMemo(() => {
    const ok = (source: string, target: string) => nodeIds.has(source) && nodeIds.has(target);
    const sys = derived
      .filter((e) => ok(e.source, e.target))
      .map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        type: "smoothstep" as const,
        animated: e.kind === "scriptFlow" && !e.warn,
        className: e.warn ? "pl-gedge pl-gedge--warn" : `pl-gedge pl-gedge--${e.kind}`,
        markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 },
        selectable: false,
      }));
    const usr = userEdges
      .filter((e) => ok(e.source, e.target))
      .map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        type: "smoothstep" as const,
        className: "pl-gedge pl-gedge--relates",
        deletable: true,
      }));
    return [...sys, ...usr];
  }, [derived, userEdges, nodeIds]);

  const [nodes, setNodes, onNodesChange] = useNodesState(flowNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const selectedIdRef = useRef(selectedId);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  // 文档内容变了才用文档坐标重建节点；选中态单独同步，避免点一下卡片把拖好的位置弹回去。
  useEffect(() => {
    const sel = selectedIdRef.current;
    setNodes(
      flowNodes.map((n) => ({
        ...n,
        selected: sel === n.id,
        className: sel === n.id ? "pl-gnode-wrap is-focus" : "pl-gnode-wrap",
      })),
    );
  }, [flowNodes, setNodes]);

  useEffect(() => {
    setNodes((current) =>
      current.map((n) => {
        const on = n.id === selectedId;
        if (Boolean(n.selected) === on && (n.className === "pl-gnode-wrap is-focus") === on) return n;
        return { ...n, selected: on, className: on ? "pl-gnode-wrap is-focus" : "pl-gnode-wrap" };
      }),
    );
  }, [selectedId, setNodes]);

  useEffect(() => {
    setEdges(initialEdges);
  }, [initialEdges, setEdges]);

  const onMoveEnd = useCallback(
    (_: unknown, viewport: Viewport) => {
      try {
        sessionStorage.setItem(vpKey, JSON.stringify(viewport));
      } catch {
        /* ignore */
      }
    },
    [vpKey],
  );

  const resetView = useCallback(() => {
    try {
      sessionStorage.removeItem(vpKey);
    } catch {
      /* ignore */
    }
    void fitView({ padding: 0.14, duration: 200 });
  }, [fitView, vpKey]);

  const onNodeDragStop = useCallback(
    (_: MouseEvent | TouchEvent, node: Node<FlowNodeData>, dragged: Node<FlowNodeData>[]) => {
      const map = new Map(graphNodes.map((n) => [n.id, { x: n.x, y: n.y }]));
      let moved = false;
      for (const n of dragged.length ? dragged : [node]) {
        const old = graphNodes.find((g) => g.id === n.id);
        if (!old || old.x !== n.position.x || old.y !== n.position.y) {
          map.set(n.id, { x: n.position.x, y: n.position.y });
          moved = true;
        }
      }
      if (!moved) return;
      onChange(applyNodePositions(doc, map));
    },
    [doc, graphNodes, onChange],
  );

  const onConnect = useCallback(
    (conn: Connection) => {
      if (!conn.source || !conn.target) return;
      onChange(addRelatesEdge(doc, conn.source, conn.target));
    },
    [doc, onChange],
  );

  const onEdgesDelete = useCallback(
    (deleted: Edge[]) => {
      let next = doc;
      for (const e of deleted) {
        if (userEdges.some((u) => u.id === e.id)) next = removeUserEdge(next, e.id);
      }
      if (next !== doc) onChange(next);
    },
    [doc, onChange, userEdges],
  );

  if (!flowNodes.length) {
    return (
      <div className="pl-graph-empty">
        还没有图谱数据。请稍候自动布局，或切回表单填写内容后再打开图谱。
      </div>
    );
  }

  return (
  <>
    <GraphViewportBoot projectId={doc.projectId} stage={stage} nodeCount={flowNodes.length} />
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      style={{ width: "100%", height: "100%" }}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onNodeDragStop={onNodeDragStop}
      onMoveEnd={onMoveEnd}
      onConnect={onConnect}
      onEdgesDelete={onEdgesDelete}
      onNodeClick={(_, node) => onSelectNode(node.id)}
      onPaneClick={() => onSelectNode(null)}
      minZoom={0.08}
      maxZoom={2}
      deleteKeyCode={["Backspace", "Delete"]}
      proOptions={{ hideAttribution: true }}
    >
      <Background gap={20} size={1} className="pl-graph-bg" />
      <Controls showFitView={false} />
      <MiniMap pannable zoomable className="pl-graph-minimap" nodeStrokeWidth={2} />
    </ReactFlow>
    <button type="button" className="pl-btn pl-graph-fit-btn" onClick={resetView}>
      全景
    </button>
  </>
  );
}

interface PipelineGraphProps {
  doc: PipelineDoc;
  stage: StageId;
  onChange: (next: PipelineDoc) => void;
  selectedId: string | null;
  onSelectNode: (id: string | null) => void;
}

export function PipelineGraph({
  doc,
  stage,
  onChange,
  selectedId,
  onSelectNode,
}: PipelineGraphProps) {
  const [scriptView, setScriptView] = useState<"progress" | "graph">("progress");
  const [fitSignal, setFitSignal] = useState(0);
  const syncedDoc = useMemo(() => ensureGraph(doc), [doc]);

  useEffect(() => {
    if (syncedDoc !== doc) onChange(syncedDoc);
  }, [doc, syncedDoc, onChange]);

  const selectedNode = syncedDoc.graph?.nodes.find((n) => n.id === selectedId);
  const showProgress = stage === "script" && scriptView === "progress";

  const arrangeStage = () => {
    const flow = buildFlowForStage(syncedDoc, stage);
    const system = flow.graphNodes.filter((n) => n.kind !== "idea" && n.kind !== "branch");
    if (!system.length) return;
    const laid = layoutNodes(
      system,
      flow.derived.map((e) => ({ source: e.source, target: e.target })),
    );
    const map = new Map(flow.graphNodes.map((n) => [n.id, { x: n.x, y: n.y }]));
    for (const n of laid) map.set(n.id, { x: n.x, y: n.y });
    onChange(applyNodePositions(syncedDoc, map));
    setFitSignal((v) => v + 1);
  };

  return (
    <div className="pl-graph">
      <div className="pl-graph-toolbar">
        <span className="pl-hint">
          {showProgress
            ? "脚本进度 · 点一段在右侧改 · 可切回画布摆卡片"
            : "本步子图 · 拖卡片改位置 · 点节点在右侧改 · 缩放按步记住"}
        </span>
        <span className="pl-flex" />
        {stage === "script" && (
          <div className="pl-script-view-switch" role="tablist" aria-label="脚本视图">
            <button
              type="button"
              role="tab"
              aria-selected={scriptView === "progress"}
              className={`pl-btn${scriptView === "progress" ? " is-on" : ""}`}
              onClick={() => setScriptView("progress")}
            >
              进度条
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scriptView === "graph"}
              className={`pl-btn${scriptView === "graph" ? " is-on" : ""}`}
              onClick={() => setScriptView("graph")}
            >
              画布
            </button>
          </div>
        )}
        {!showProgress && (
          <>
            <button type="button" className="pl-btn" onClick={arrangeStage}>
              整理布局
            </button>
            <button type="button" className="pl-btn" onClick={() => onChange(addIdeaNode(syncedDoc, undefined, stage))}>
              + 便利贴
            </button>
            <button
              type="button"
              className="pl-btn pl-btn--ghost"
              disabled={!selectedNode || selectedNode.kind !== "idea"}
              onClick={() => selectedId && onChange(removeGraphNode(syncedDoc, selectedId))}
            >
              删便利贴
            </button>
          </>
        )}
      </div>
      <div className={`pl-graph-canvas${showProgress ? " is-progress" : ""}`}>
        {showProgress ? (
          <ScriptProgressView doc={syncedDoc} selectedId={selectedId} onSelectNode={onSelectNode} />
        ) : (
          <div className="pl-graph-flow-root">
            <ReactFlowProvider>
              <PipelineGraphCanvas
                doc={syncedDoc}
                stage={stage}
                onChange={onChange}
                onSelectNode={onSelectNode}
                selectedId={selectedId}
                fitSignal={fitSignal}
              />
            </ReactFlowProvider>
          </div>
        )}
      </div>
    </div>
  );
}