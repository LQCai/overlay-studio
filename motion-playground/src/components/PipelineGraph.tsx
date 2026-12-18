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
import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  addIdeaNode,
  addRelatesEdge,
  applyNodePositions,
  buildFlowForStage,
  ensureGraph,
  nodeLabel,
  removeGraphNode,
  removeUserEdge,
  type FlowNodeData,
} from "../pipeline/graphModel";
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
    bootedKey.current = keyId;

    const key = viewportStorageKey(projectId, stage);
    const saved = readViewport(key);
    const t = window.setTimeout(() => {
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
}

function PipelineGraphCanvas({
  doc,
  stage,
  onChange,
  onSelectNode,
  selectedId,
}: PipelineGraphCanvasProps) {
  const { fitView } = useReactFlow();
  const vpKey = viewportStorageKey(doc.projectId, stage);
  const { graphNodes, derived, userEdges } = useMemo(
    () => buildFlowForStage(doc, stage),
    [doc, stage],
  );

  const flowNodes: Node<FlowNodeData>[] = useMemo(
    () =>
      graphNodes.map((n) => {
        const data = nodeLabel(doc, n);
        return {
          id: n.id,
          type: "pipeline",
          position: { x: n.x, y: n.y },
          data,
          selected: selectedId === n.id,
          className: selectedId === n.id ? "pl-gnode-wrap is-focus" : "pl-gnode-wrap",
          draggable: true,
        };
      }),
    [doc, graphNodes, selectedId],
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

  useEffect(() => {
    setNodes(flowNodes);
  }, [flowNodes, setNodes]);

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
    (_: React.MouseEvent, node: Node<FlowNodeData>) => {
      const map = new Map(graphNodes.map((n) => [n.id, { x: n.x, y: n.y }]));
      map.set(node.id, node.position);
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
  const syncedDoc = useMemo(() => (doc.graph?.nodes?.length ? doc : ensureGraph(doc)), [doc]);

  useEffect(() => {
    if (!doc.graph?.nodes?.length) onChange(ensureGraph(doc));
  }, [doc.projectId, doc.graph?.nodes?.length, doc, onChange]);

  const selectedNode = syncedDoc.graph?.nodes.find((n) => n.id === selectedId);

  return (
    <div className="pl-graph">
      <div className="pl-graph-toolbar">
        <span className="pl-hint">本步子图 · 点节点在右侧改 · 缩放按步记住</span>
        <span className="pl-flex" />
        <button type="button" className="pl-btn" onClick={() => onChange(addIdeaNode(doc, undefined, stage))}>
          + 便利贴
        </button>
        <button
          type="button"
          className="pl-btn pl-btn--ghost"
          disabled={!selectedNode || selectedNode.kind !== "idea"}
          onClick={() => selectedId && onChange(removeGraphNode(doc, selectedId))}
        >
          删便利贴
        </button>
      </div>
      <div className="pl-graph-canvas">
        <div className="pl-graph-flow-root">
          <ReactFlowProvider>
            <PipelineGraphCanvas
              doc={syncedDoc}
              stage={stage}
              onChange={onChange}
              onSelectNode={onSelectNode}
              selectedId={selectedId}
            />
          </ReactFlowProvider>
        </div>
      </div>
    </div>
  );
}