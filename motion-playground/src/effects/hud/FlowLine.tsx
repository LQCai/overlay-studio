import type { EffectDef, EffectProps } from "../types";
import { useCardElapsed, usePlateSpeed } from "./useTimelineTime";
import { useStageGeom } from "../../overlay/StageContext";
import { OFFSET_CONTROLS, OFFSET_DEFAULTS, offsetVars } from "./accent";

/*
 * 流量线 · 纸底档案风。
 * 一条线贯穿整段讲述,讲到哪里画到哪里:已走过的部分是实线,没走到的部分是淡虚线。
 * 线的粗细 = 当前流量水位(越细越少),线的颜色 = 语义色(蓝=正常 / 陶土=异常 / 鼠尾草绿=修正)。
 * 「断开」是真的断开:留一道缺口,两端各一枚断口竖标,缺口上标 ✕ CUT。
 * 可全片脊梁用,也可用 windows 只在关键节点露面(避免全程常驻变成背景噪音)。
 * 画面是 t 的纯函数(导出用虚拟时间),不使用 CSS transition。
 */

export interface FlowLineParams {
  /** paper=纸底档案风(默认) / ink=墨底 */
  theme: "paper" | "ink";
  /** bottom=字幕上方的窄带(默认,不压脸) / center=画面中部(更抢眼,会压人像胸口) */
  position: "bottom" | "center";
  /** 各段状态名,| 分隔。讲到哪段亮哪段 */
  stages: string;
  /** 各段英文小标签,| 分隔,可空 */
  en?: string;
  /** 各段起始秒,| 分隔,相对卡片 start,踩台词开口 */
  times: string;
  /** 各段流量水位 0–1,| 分隔。决定线的高度与粗细 */
  levels: string;
  /** 各段语义色,| 分隔:blue | clay | sage */
  tones: string;
  /** 缺口范围 "起段-止段"(1 起算,如 "3-4" = 第 3 段起点到第 4 段起点之间断开);空 = 不断 */
  cut?: string;
  /** 可见窗口,相对本卡 start 的秒数对,| 分隔(如 "0-13.7|28.27-36|79.9-83");空 = 全程在场。
      窗口外整卡淡出,但内部时间轴照走 —— 下一个窗口出现时是同一条线走到那里的快照,不重画。 */
  windows?: string;
  offsetX?: number;
  offsetY?: number;
  __t?: number;
  __start?: number;
}

type Tone = "blue" | "clay" | "sage";

const MONO = '"SF Mono", Menlo, Consolas, monospace';
const FONT = 'var(--hud-font, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif)';

const PAL = {
  paper: {
    bg: "#F4F1EC", edge: "rgba(90,90,84,.18)", ink: "#2F302E", ink2: "#5B5C58", ink3: "#8B8B84",
    track: "rgba(90,90,84,.14)", ghost: "rgba(90,90,84,.26)", tick: "rgba(90,90,84,.24)",
    tone: { blue: "#8299A4", clay: "#B0715C", sage: "#7E9179" } as Record<Tone, string>,
  },
  ink: {
    bg: "#1E1A17", edge: "rgba(255,255,255,.10)", ink: "#F4EFE9", ink2: "rgba(244,239,233,.68)", ink3: "rgba(244,239,233,.44)",
    track: "rgba(255,255,255,.12)", ghost: "rgba(255,255,255,.24)", tick: "rgba(255,255,255,.22)",
    tone: { blue: "#A9BEC7", clay: "#C9A596", sage: "#AEBBA9" } as Record<Tone, string>,
  },
};

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const prog = (t: number, a: number, b: number) => (t <= a ? 0 : t >= b ? 1 : (t - a) / (b - a));
const outCubic = (x: number) => 1 - Math.pow(1 - x, 3);
const smooth = (x: number) => x * x * (3 - 2 * x);

const split = (s: string | undefined) => (s ?? "").split("|").map((x) => x.trim());
const nums = (s: string | undefined) => split(s).map(Number).filter((x) => Number.isFinite(x));
const TONES: Tone[] = ["blue", "clay", "sage"];
const toneOf = (s: string | undefined, i: number): Tone => {
  const v = split(s)[i] as Tone;
  return TONES.includes(v) ? v : "blue";
};
const pad2 = (n: number) => String(n).padStart(2, "0");

function FlowLine({ params, playToken }: EffectProps<FlowLineParams>) {
  const g = useStageGeom();
  const t0 = useCardElapsed(params, playToken);
  const spd = usePlateSpeed();
  const extra = params as FlowLineParams & { scale?: number; __scale?: number; __end?: number };
  const DUR = typeof extra.__end === "number" ? Math.max(0, extra.__end - (params.__start ?? 0)) : Infinity;
  const t = Math.max(0, Math.min(DUR, t0));
  const fin = Number.isFinite(DUR);
  const pal = PAL[params.theme === "ink" ? "ink" : "paper"];

  // ── 内容(全来自参数) ──
  const stages = split(params.stages).filter(Boolean);
  const N = Math.max(1, stages.length);
  const ens = split(params.en);
  const lv = nums(params.levels);
  const levelOf = (i: number) => clamp(lv[i] ?? lv[lv.length - 1] ?? 0.5);
  const at = nums(params.times);
  const segT = (i: number) => (i < at.length ? at[i] : at.length ? at[at.length - 1] + (i - at.length + 1) * 4 : i * 4);
  const toneAt = (i: number) => pal.tone[toneOf(params.tones, Math.min(i, N - 1))];

  // 缺口:第 a 段起点 → 第 b 段起点 之间不画线
  const cutM = /^(\d+)\s*-\s*(\d+)$/.exec((params.cut ?? "").trim());
  const cutA = cutM ? clamp((Number(cutM[1]) - 1) / Math.max(1, N - 1)) : -1;
  const cutB = cutM ? clamp((Number(cutM[2]) - 1) / Math.max(1, N - 1)) : -1;
  const hasCut = cutM != null && cutB > cutA;

  // ── 当前走到哪 ──
  let cur = 0;
  for (let i = 0; i < N; i++) if (t >= segT(i)) cur = i;
  const segStart = segT(cur);
  const segEnd = cur + 1 < N ? segT(cur + 1) : fin ? DUR : segStart + 4;
  const u = clamp(prog(t, segStart, Math.max(segStart + 0.001, segEnd)));
  const xNow = N > 1 ? clamp((cur + u) / (N - 1)) : clamp(u);

  // 水位曲线:锚点间 smoothstep 过渡
  const levelRaw = (x: number) => {
    if (N === 1) return levelOf(0);
    const f = clamp(x) * (N - 1);
    const i = Math.min(N - 2, Math.floor(f));
    const a = levelOf(i), b = levelOf(i + 1);
    return a + (b - a) * smooth(f - i);
  };
  /* 缺口(断流)期间水位钉在缺口起点:断流就是没有流量,不能顺着插值慢慢回升。
     缺口右端点本身仍取插值 —— 线从那里重新接上,右断口标记要和接上的线对齐。 */
  const levelAt = (x: number) =>
    hasCut && x > cutA + 1e-6 && x < cutB - 1e-6 ? levelOf(Math.round(cutA * (N - 1))) : levelRaw(x);
  const stageAt = (x: number) => (N === 1 ? 0 : Math.min(N - 1, Math.round(clamp(x) * (N - 1))));
  const inGap = (x: number) => hasCut && x > cutA + 1e-6 && x < cutB - 1e-6;

  // ── 几何 ──
  const k = Math.min(g.rx, g.ry);
  const s = (Number(extra.scale) || 1) * (Number(extra.__scale) || 1);
  const W = Math.round((g.SW - 2 * g.margin) / Math.max(0.2, s));
  const H = Math.round(196 * k);
  const PAD = Math.round(44 * k);
  const LCOL = Math.round(300 * k);
  const RCOL = Math.round(220 * k);
  const GX0 = PAD + LCOL, GX1 = W - PAD - RCOL;
  const GY0 = Math.round(30 * k), GY1 = H - Math.round(52 * k);
  const X = (x: number) => GX0 + (GX1 - GX0) * x;
  const Y = (x: number) => GY0 + (GY1 - GY0) * (1 - levelAt(x));
  const widthAt = (x: number) => (2 + 5 * levelAt(x)) * k;

  // ── 可见窗口:只在关键节点露面,窗口外整卡淡出;窗口边缘 0.3s 淡入淡出 ──
  const windows = (params.windows ?? "").split("|").map((s) => s.trim().split(/\s*-\s*/).map(Number))
    .filter((p) => p.length === 2 && p.every((v) => Number.isFinite(v))) as [number, number][];
  const FADE = 0.3;
  const winOp = windows.length === 0 ? 1 : Math.max(0, ...windows.map(([a, b]) =>
    Math.min(prog(t, a, a + FADE), 1 - prog(t, Math.max(a, b - FADE), b))));

  // ── 进场 / 退场 / 段切换(全部按 t 算,不用 CSS transition) ──
  const inU = outCubic(prog(t * spd, 0, 0.2));
  const outU = fin ? outCubic(prog(t * spd, DUR - 0.4, DUR)) : 0;
  const op = inU * (1 - outU) * winOp;
  const ty = (1 - inU) * 12 + outU * 8 + (1 - winOp) * 10;
  const sw = outCubic(prog(t * spd, segStart, segStart + 0.18 / spd)); // 段切换:0.18s 硬朗换字
  const breathe = 0.5 + 0.5 * Math.cos(t * Math.PI * 2 / 3.2);

  // ── 线条:按小段切分,每段用自己的粗细与语义色 ──
  const SEG = 90, RUN = 3;
  const runs: { d: string; w: number; c: string; ghost?: boolean }[] = [];
  const pushRange = (a: number, b: number, ghost: boolean) => {
    if (b - a < 1e-4) return;
    const n = Math.max(1, Math.round((b - a) * SEG));
    for (let i = 0; i < n; i += RUN) {
      const x0 = a + (b - a) * (i / n), x1 = a + (b - a) * (Math.min(n, i + RUN) / n);
      const xm = (x0 + x1) / 2;
      const pts: string[] = [];
      for (let j = 0; j <= RUN; j++) {
        const x = x0 + (x1 - x0) * (j / RUN);
        pts.push(`${pts.length ? "L" : "M"}${X(x).toFixed(1)} ${Y(x).toFixed(1)}`);
      }
      runs.push({ d: pts.join(" "), w: ghost ? 1.5 * k : widthAt(xm), c: ghost ? pal.ghost : toneAt(stageAt(xm)), ghost });
    }
  };
  if (hasCut) {
    pushRange(0, Math.min(xNow, cutA), false);
    if (xNow > cutB) pushRange(cutB, xNow, false);
    if (xNow < cutA) pushRange(xNow, cutA, true);
    pushRange(Math.max(xNow, cutB), 1, true);
  } else {
    pushRange(0, xNow, false);
    pushRange(xNow, 1, true);
  }

  const curLevel = levelAt(xNow);
  const curTone = toneAt(cur);
  const showCursor = !inGap(xNow);
  const cutShown = hasCut && xNow >= cutA;

  return (
    <div
      className={`hud hud-anchor hud-anchor--${params.position === "center" ? "center" : "bottom"}`}
      style={{
        ...offsetVars(params),
        opacity: +op.toFixed(3),
        transformOrigin: params.position === "center" ? "50% 50%" : "50% 100%",
      }}
    >
      <div
        data-fx-role="group"
        style={{
          position: "relative", width: W, height: H, borderRadius: Math.round(12 * k),
          background: pal.bg, boxShadow: `inset 0 0 0 1px ${pal.edge}`,
          fontFamily: FONT, color: pal.ink, transform: `translateY(${ty.toFixed(2)}px)`,
        }}
      >
        {/* 左侧语义色条 */}
        <div style={{ position: "absolute", left: 0, top: Math.round(26 * k), bottom: Math.round(26 * k), width: Math.max(3, Math.round(5 * k)), borderRadius: `0 ${3 * k}px ${3 * k}px 0`, background: curTone }} />

        {/* 左栏:编号 + 状态名 + 英文小标签 */}
        <div style={{ position: "absolute", left: PAD, top: Math.round(34 * k), width: LCOL - Math.round(20 * k) }}>
          <div data-small-text="counter" style={{ font: `500 ${Math.round(19 * k)}px/1 ${MONO}`, letterSpacing: `${(0.1 * 19 * k).toFixed(1)}px`, color: pal.ink3 }}>
            #{pad2(cur + 1)} / {pad2(N)}
          </div>
          <div
            data-fx-role="label"
            style={{
              marginTop: Math.round(16 * k), fontSize: Math.round(46 * k), fontWeight: 600, letterSpacing: `${(-0.01 * 46 * k).toFixed(1)}px`,
              lineHeight: 1.1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
              opacity: +sw.toFixed(3), transform: `translateY(${((1 - sw) * 8).toFixed(2)}px)`,
            }}
          >
            {stages[cur]}
          </div>
          {ens[cur] ? (
            <div
              data-small-text="label"
              style={{
                marginTop: Math.round(12 * k), font: `500 ${Math.round(15.5 * k)}px/1 ${MONO}`, letterSpacing: `${(0.16 * 15.5 * k).toFixed(1)}px`,
                color: curTone, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                opacity: +sw.toFixed(3),
              }}
            >
              {ens[cur]}
            </div>
          ) : null}
        </div>

        {/* 中栏:流量线 */}
        <svg width={W} height={H} style={{ position: "absolute", inset: 0, display: "block", overflow: "visible" }} aria-hidden>
          {/* 基准线 + 各段刻度 */}
          <line x1={GX0} y1={GY1} x2={GX1} y2={GY1} stroke={pal.track} strokeWidth={1} />
          {Array.from({ length: N }, (_, i) => {
            const x = N > 1 ? i / (N - 1) : 0;
            const on = i <= cur;
            return (
              <g key={i}>
                <line x1={X(x)} y1={GY1} x2={X(x)} y2={GY1 + 7 * k} stroke={on ? curTone : pal.tick} strokeWidth={1} />
                <text
                  x={X(x)} y={GY1 + 26 * k} textAnchor={i === 0 ? "start" : i === N - 1 ? "end" : "middle"}
                  style={{ font: `500 ${Math.round(14 * k)}px/1 ${MONO}`, letterSpacing: `${(0.08 * 14 * k).toFixed(1)}px` }}
                  fill={on ? pal.ink2 : pal.ink3}
                >
                  {pad2(i + 1)}
                </text>
              </g>
            );
          })}

          {/* 线:已走实线 / 未走虚线 */}
          {runs.map((r, i) => (
            <path
              key={i} d={r.d} fill="none" stroke={r.c} strokeWidth={r.w} strokeLinecap="round"
              strokeDasharray={r.ghost ? `${3 * k} ${6 * k}` : undefined} opacity={r.ghost ? 1 : 0.96}
            />
          ))}

          {/* 断口:两枚竖标 + ✕ CUT。缺口期间做低频呼吸 —— 断流段可能长达几十秒,
              完全静止的卡在成片里像卡死;呼吸只动竖标高度与标记透明度,不抢口播 */}
          {cutShown && (() => {
            const ax = X(cutA), ay = Y(cutA), bx = X(cutB), by = Y(cutB);
            const c = pal.tone.clay;
            const k2 = outCubic(prog(t * spd, segT(stageAt(cutA)), segT(stageAt(cutA)) + 0.3 / spd));
            const cutPulse = 0.5 + 0.5 * Math.cos((t * Math.PI * 2) / 2.4);
            const hgt = (20 + 5 * cutPulse) * k * k2;
            return (
              <g>
                <line x1={ax + 9 * k} y1={ay - hgt} x2={ax + 9 * k} y2={ay + hgt} stroke={c} strokeWidth={3 * k} strokeLinecap="round" />
                <line x1={bx - 9 * k} y1={by - hgt} x2={bx - 9 * k} y2={by + hgt} stroke={c} strokeWidth={3 * k} strokeLinecap="round" opacity={0.45} />
                <text
                  x={(ax + bx) / 2} y={(ay + by) / 2 - 30 * k} textAnchor="middle" fill={c} opacity={k2 * (0.6 + 0.4 * cutPulse)}
                  style={{ font: `500 ${Math.round(15 * k)}px/1 ${MONO}`, letterSpacing: `${(0.14 * 15 * k).toFixed(1)}px` }}
                >
                  ✕ CUT
                </text>
              </g>
            );
          })()}

          {/* 游标:线断了就不画(没有"当前位置"可言) */}
          {showCursor && (
            <g>
              <circle cx={X(xNow)} cy={Y(xNow)} r={(10 + 5 * breathe) * k} fill={curTone} opacity={0.16} />
              <circle cx={X(xNow)} cy={Y(xNow)} r={7 * k} fill={curTone} />
              <circle cx={X(xNow)} cy={Y(xNow)} r={7 * k} fill="none" stroke={pal.bg} strokeWidth={2 * k} />
            </g>
          )}
        </svg>

        {/* 右栏:水位条 + 百分比 */}
        <div style={{ position: "absolute", right: PAD, top: Math.round(34 * k), width: RCOL - Math.round(24 * k) }}>
          <div data-small-text="label" style={{ font: `500 ${Math.round(15 * k)}px/1 ${MONO}`, letterSpacing: `${(0.16 * 15 * k).toFixed(1)}px`, color: pal.ink3 }}>
            LEVEL
          </div>
          <div style={{ marginTop: Math.round(16 * k), height: Math.max(4, Math.round(8 * k)), borderRadius: Math.round(4 * k), background: pal.track, overflow: "hidden" }}>
            <div style={{ width: `${(curLevel * 100).toFixed(1)}%`, height: "100%", borderRadius: Math.round(4 * k), background: curTone }} />
          </div>
          <div
            data-fx-role="reading"
            style={{ marginTop: Math.round(18 * k), fontSize: Math.round(34 * k), fontWeight: 600, letterSpacing: `${(-0.01 * 34 * k).toFixed(1)}px`, lineHeight: 1, color: pal.ink, fontVariantNumeric: "tabular-nums" }}
          >
            {Math.round(curLevel * 100)}<span style={{ fontSize: Math.round(20 * k), fontWeight: 500, color: pal.ink3, marginLeft: Math.round(4 * k) }}>%</span>
          </div>
          <div data-small-text="label" style={{ marginTop: Math.round(12 * k), font: `500 ${Math.round(14.5 * k)}px/1 ${MONO}`, letterSpacing: `${(0.12 * 14.5 * k).toFixed(1)}px`, color: pal.ink3, whiteSpace: "nowrap" }}>
            {curLevel <= 0.001 ? "NO TRAFFIC" : `STAGE ${pad2(cur + 1)}`}
          </div>
        </div>
      </div>
    </div>
  );
}

export const flowLineDef: EffectDef<FlowLineParams> = {
  id: "flow-line",
  name: "FlowLine",
  description: "流量线 · 一条线贯穿整段,讲到哪画到哪;粗细=水位,颜色=语义,断开是真的断开",
  tags: ["生长描画", "逐条落位"],
  selfPosition: true,
  defaults: {
    theme: "paper",
    position: "bottom",
    stages: "状态一|状态二|状态三|状态四",
    en: "STAGE ONE|STAGE TWO|STAGE THREE|STAGE FOUR",
    times: "0|4|8|12",
    levels: "0.9|0.5|0.2|0.7",
    tones: "blue|clay|clay|sage",
    cut: "",
    windows: "",
    ...OFFSET_DEFAULTS,
  },
  controls: [
    {
      key: "theme", label: "底色", type: "select",
      options: [{ label: "纸底(档案风)", value: "paper" }, { label: "墨底", value: "ink" }],
    },
    {
      key: "position", label: "落位", type: "select",
      options: [{ label: "字幕上方窄带(不压脸)", value: "bottom" }, { label: "画面中部(更抢眼)", value: "center" }],
    },
    { key: "stages", label: "各段状态名(| 分隔)", type: "text" },
    { key: "en", label: "各段英文小标签(| 分隔,可空)", type: "text" },
    { key: "times", label: "各段起始秒(| 分隔,相对本卡 start,踩台词)", type: "text" },
    { key: "levels", label: "各段水位 0–1(| 分隔,决定线的高度与粗细)", type: "text" },
    { key: "tones", label: "各段语义色(| 分隔:blue / clay / sage)", type: "text" },
    { key: "cut", label: "缺口范围(如 3-4 = 第 3 段到第 4 段之间断开;空 = 不断)", type: "text" },
    { key: "windows", label: "可见窗口(秒,相对本卡 start;如 0-6|28-36|80-83;空 = 全程在场)", type: "text" },
    ...OFFSET_CONTROLS,
  ],
  Component: FlowLine,
};
