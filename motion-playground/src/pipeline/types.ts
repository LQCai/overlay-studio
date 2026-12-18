/**
 * 上游内容流水线:选题 → 观点 → 观点证明 → 脚本 → 口播稿 → 字幕对齐 → 编排 → 发布物料 → 复盘。
 *
 * 故意不进 OverlayDoc:编排 JSON 是渲染数据,流水线是它上游的写作过程。混在一起的话,
 * parseOverlay 的白名单要么把阶段字段静默丢掉,要么让导出文件带上一堆跟画面无关的东西。
 *
 * 时间只有一处真相 —— 字幕。这里不存任何秒数,阶段之间只用 id 引用。
 *
 * 「观点」和「观点证明」是按稿件里的用词定的:稿子里写的是「核心观点」「收束观点」「开篇观点」,
 * 没有一处写「立意」。先有观点再找证明,顺序也照选题时的真实习惯排。
 */

import { CONTENT_FORMS, type ContentFormId } from "./content-forms";

export const STAGES = [
  { id: "topic", title: "选题", hint: "这一期讲什么、给谁看" },
  { id: "viewpoint", title: "观点", hint: "一句话观点,和不能说的话" },
  { id: "proof", title: "观点证明", hint: "观点靠什么站住:每条证据支撑哪个说法" },
  { id: "script", title: "脚本", hint: "选框架、排段落" },
  { id: "voiceover", title: "口播稿", hint: "按段落填成能直接念的稿" },
  { id: "subtitle", title: "字幕对齐", hint: "时间以字幕为准,这里只记备注" },
  { id: "arrange", title: "编排", hint: "按段落配卡,这里只记备注" },
  { id: "publish", title: "发布物料", hint: "标题、简介、标签、评论引导" },
  { id: "review", title: "复盘", hint: "播放数据,和下期改什么" },
] as const;

export type StageId = (typeof STAGES)[number]["id"];

/** 前五段是写作,单独一个页面;后四段贴着成片和发布,留在编辑台的抽屉里。 */
export const WRITING_STAGE_IDS: readonly StageId[] = ["topic", "viewpoint", "proof", "script", "voiceover"];
export const DOWNSTREAM_STAGE_IDS: readonly StageId[] = ["subtitle", "arrange", "publish", "review"];

export type GateId = "G1" | "G2" | "G3";
export type { ContentFormId };
export type OpeningType = "result" | "count" | "question" | "negate" | "time-anchor" | "other";
export type EvidenceKind = "official" | "practice" | "observation";
/** dbs-resonate:文稿希望受众完成什么主要动作 */
export const VIEW_GOALS = ["understand", "agree", "relief", "save", "comment", "share", "action"] as const;
export type ViewGoal = (typeof VIEW_GOALS)[number];
/** dbs-hook:开头素材盘点的五类 */
export const MATERIAL_KINDS = ["data", "story", "quote", "authority", "pain"] as const;
export type MaterialKind = (typeof MATERIAL_KINDS)[number];
/** dbs-script-flow:每段的段落功能 */
export const SEGMENT_ROLES = ["opening", "background", "argument", "case", "transition", "climax", "ending"] as const;
export type SegmentRole = (typeof SEGMENT_ROLES)[number];

export const GRAPH_NODE_KINDS = [
  "stage",
  "topic",
  "viewpoint",
  "proofItem",
  "segment",
  "voiceover",
  "idea",
  "branch",
] as const;
export type GraphNodeKind = (typeof GRAPH_NODE_KINDS)[number];

export const GRAPH_EDGE_KINDS = [
  "scriptFlow",
  "supports",
  "relates",
  "pipelineOrder",
  "stageContains",
] as const;
export type GraphEdgeKind = (typeof GRAPH_EDGE_KINDS)[number];

export interface PipelineGraphNode {
  id: string;
  kind: GraphNodeKind;
  /** proofItem / segment 的业务 id */
  ref?: string;
  x: number;
  y: number;
  collapsed?: boolean;
  primary?: boolean;
  /** idea 便利贴正文 */
  text?: string;
}

export interface PipelineGraphEdge {
  id: string;
  source: string;
  target: string;
  kind: GraphEdgeKind;
  /** 用户手画的联想边 */
  user?: boolean;
}

export interface PipelineGraph {
  version: 1;
  nodes: PipelineGraphNode[];
  edges: PipelineGraphEdge[];
}

export interface ProofItem {
  id: string;
  claim: string;
  source: string;
  kind: EvidenceKind;
  /** false = 还没核实。口播里要么别用,要么明说是猜测。 */
  verified: boolean;
}

export interface ScriptSegment {
  id: string;
  /** 绑定的框架槽位 id;空 = 这一段不落在任何槽位上(要在 why 里说明) */
  slotId: string;
  title: string;
  task: string;
  /** 这一段在回答观众心里的哪个问题 */
  question: string;
  /** 讲完这一段,观众会接着问什么 —— 下一段就是来回答它的 */
  nextQuestion: string;
  /** 偏离框架槽位时的理由 */
  why: string;
  /** 段落功能:开场 / 背景铺垫 / 论证 / 案例 / 转场 / 高潮 / 结尾(dbs-script-flow) */
  role?: SegmentRole;
  draft: string;
}

export interface PipelineDoc {
  version: 1;
  projectId?: string;
  topic: {
    title: string;
    /** 内容形式:10 种口播结构里选一种(见 content-forms.ts) */
    contentForm?: ContentFormId;
    /** JTBD 一句:当 {situation},想要 {progress},以便 {outcome} */
    situation: string;
    progress: string;
    outcome: string;
    /** 开头素材盘点的五类(dbs-hook) */
    materials: MaterialKind[];
    note: string;
  };
  viewpoint: { claim: string; goal?: ViewGoal; redlines: string };
  proof: { items: ProofItem[]; gaps: string };
  script: { frameworkId?: string; openingType?: OpeningType; segments: ScriptSegment[] };
  voiceover: { text: string };
  subtitle: { note: string };
  arrange: { note: string };
  publish: { title: string; altTitles: string; description: string; tags: string; commentPrompt: string };
  review: { publishedAt: string; plays: string; notes: string };
  /** 关卡是软提示:跳过要留理由,理由存在这里 */
  gateSkips: Partial<Record<GateId, string>>;
  /** 观点关联图画布:位置、便利贴与用户边;正文仍在各阶段字段里 */
  graph?: PipelineGraph;
  writing?: {
    status?: "draft" | "ready_to_shoot";
    review?: Partial<
      Record<
        | "topic_title"
        | "viewpoint_claim"
        | "viewpoint_review"
        | "proof_verified"
        | "script_flow"
        | "voiceover_readable",
        boolean
      >
    >;
  };
}

export function newId(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

export function emptyPipeline(projectId?: string): PipelineDoc {
  return {
    version: 1,
    projectId,
    topic: { title: "", situation: "", progress: "", outcome: "", materials: [], note: "" },
    viewpoint: { claim: "", redlines: "" },
    proof: { items: [], gaps: "" },
    script: { segments: [] },
    voiceover: { text: "" },
    subtitle: { note: "" },
    arrange: { note: "" },
    publish: { title: "", altTitles: "", description: "", tags: "", commentPrompt: "" },
    review: { publishedAt: "", plays: "", notes: "" },
    gateSkips: {},
  };
}

const text = (v: unknown) => (typeof v === "string" ? v : "");

function oneOf<T extends string>(v: unknown, list: readonly T[]): T | undefined {
  return typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : undefined;
}

/**
 * 校验 + 规范化:白名单重建,认不出的字段丢掉、坏掉的条目跳过,整份不作废。
 * 跟 parseOverlay 同一个脾气 —— 一条写坏了不该让人看到「导入失败」四个字。
 */
export function parsePipeline(raw: unknown): { doc?: PipelineDoc; error?: string } {
  let o: unknown;
  try {
    o = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch (e) {
    return { error: `JSON 解析失败: ${e}` };
  }
  if (!o || typeof o !== "object" || Array.isArray(o)) return { error: "这不是一份流水线文件" };
  const src = o as Record<string, any>;
  const doc = emptyPipeline(typeof src.projectId === "string" && src.projectId ? src.projectId : undefined);

  const topic = src.topic ?? {};
  doc.topic = {
    title: text(topic.title),
    contentForm: oneOf(
      topic.contentForm,
      CONTENT_FORMS.map((f) => f.id),
    ),
    situation: text(topic.situation),
    progress: text(topic.progress),
    outcome: text(topic.outcome),
    materials: Array.isArray(topic.materials)
      ? MATERIAL_KINDS.filter((m) => topic.materials.includes(m))
      : [],
    note: text(topic.note),
  };

  const proof = src.proof ?? {};
  doc.proof = {
    items: (Array.isArray(proof.items) ? proof.items : [])
      .filter((it: unknown) => it && typeof it === "object")
      .map((it: any, i: number) => ({
        id: text(it.id) || `ev-${i + 1}`,
        claim: text(it.claim),
        source: text(it.source),
        kind: oneOf(it.kind, ["official", "practice", "observation"] as const) ?? "observation",
        verified: it.verified === true,
      })),
    gaps: text(proof.gaps),
  };

  const viewpoint = src.viewpoint ?? {};
  doc.viewpoint = {
    claim: text(viewpoint.claim),
    goal: oneOf(viewpoint.goal, VIEW_GOALS),
    redlines: text(viewpoint.redlines),
  };

  const script = src.script ?? {};
  doc.script = {
    frameworkId: text(script.frameworkId) || undefined,
    openingType: oneOf(script.openingType, [
      "result",
      "count",
      "question",
      "negate",
      "time-anchor",
      "other",
    ] as const),
    segments: (Array.isArray(script.segments) ? script.segments : [])
      .filter((s: unknown) => s && typeof s === "object")
      .map((s: any, i: number) => ({
        id: text(s.id) || `seg-${i + 1}`,
        slotId: text(s.slotId),
        title: text(s.title),
        task: text(s.task),
        question: text(s.question),
        nextQuestion: text(s.nextQuestion),
        why: text(s.why),
        role: oneOf(s.role, SEGMENT_ROLES),
        draft: text(s.draft),
      })),
  };

  doc.voiceover = { text: text(src.voiceover?.text) };
  doc.subtitle = { note: text(src.subtitle?.note) };
  doc.arrange = { note: text(src.arrange?.note) };

  const publish = src.publish ?? {};
  doc.publish = {
    title: text(publish.title),
    altTitles: text(publish.altTitles),
    description: text(publish.description),
    tags: text(publish.tags),
    commentPrompt: text(publish.commentPrompt),
  };

  const review = src.review ?? {};
  doc.review = {
    publishedAt: text(review.publishedAt),
    plays: text(review.plays),
    notes: text(review.notes),
  };

  const skips = src.gateSkips ?? {};
  doc.gateSkips = {};
  for (const id of ["G1", "G2", "G3"] as const) {
    const reason = text(skips[id]);
    if (reason) doc.gateSkips[id] = reason;
  }

  const graphRaw = src.graph;
  if (graphRaw && typeof graphRaw === "object" && !Array.isArray(graphRaw)) {
    const g = graphRaw as Record<string, unknown>;
    const nodes = Array.isArray(g.nodes)
      ? g.nodes
          .filter((n: unknown) => n && typeof n === "object")
          .map((n: any) => ({
            id: text(n.id),
            kind: oneOf(n.kind, GRAPH_NODE_KINDS) ?? "idea",
            ref: text(n.ref) || undefined,
            x: typeof n.x === "number" && Number.isFinite(n.x) ? n.x : 0,
            y: typeof n.y === "number" && Number.isFinite(n.y) ? n.y : 0,
            collapsed: n.collapsed === true,
            primary: n.primary === true,
            text: text(n.text) || undefined,
          }))
          .filter((n) => n.id)
      : [];
    const edges = Array.isArray(g.edges)
      ? g.edges
          .filter((e: unknown) => e && typeof e === "object")
          .map((e: any, i: number) => ({
            id: text(e.id) || `ge-${i + 1}`,
            source: text(e.source),
            target: text(e.target),
            kind: oneOf(e.kind, GRAPH_EDGE_KINDS) ?? "relates",
            user: e.user === true,
          }))
          .filter((e) => e.source && e.target)
      : [];
    if (nodes.length > 0 || edges.length > 0) {
      doc.graph = { version: 1, nodes, edges: edges.filter((e) => e.user) };
    }
  }

  const writing = src.writing;
  if (writing && typeof writing === "object" && !Array.isArray(writing)) {
    const w = writing as Record<string, unknown>;
    const status = oneOf(w.status, ["draft", "ready_to_shoot"] as const);
    const review: NonNullable<PipelineDoc["writing"]>["review"] = {};
    const rev = w.review;
    if (rev && typeof rev === "object" && !Array.isArray(rev)) {
      for (const key of [
        "topic_title",
        "viewpoint_claim",
        "viewpoint_review",
        "proof_verified",
        "script_flow",
        "voiceover_readable",
      ] as const) {
        if (rev[key] === true) review[key] = true;
        if (rev[key] === false) review[key] = false;
      }
    }
    doc.writing = { status: status ?? "draft", review };
  }

  return { doc };
}
