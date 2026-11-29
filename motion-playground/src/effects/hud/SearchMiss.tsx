import type { CSSProperties } from "react";
import type { EffectDef, EffectProps } from "../types";
import { useCardElapsed, usePlateSpeed } from "./useTimelineTime";
import { useStageGeom } from "../../overlay/StageContext";
import { plateMaxWidth } from "./stageLayout";
import {
  ACCENT_OPTIONS,
  ACCENT_VAR,
  ACCENT_SWATCH,
  OFFSET_CONTROLS,
  OFFSET_DEFAULTS,
  offsetVars,
  THEME_OPTIONS,
} from "./accent";

export interface SearchMissParams {
  theme: "dark" | "light";
  position: "left" | "right";
  kicker: string;
  query: string;
  /** 结果列表展示名，| 分隔，如 B|C|D */
  resultItems?: string;
  caption: string;
  /** 翻页终点展示，如 99 或 99+ */
  pageMax: string;
  /** 卡点秒:搜索栏|关键词|开始翻页|停在某页|强调未出现 */
  times: string;
  accent: string;
  offsetX?: number;
  offsetY?: number;
  __t?: number;
  __start?: number;
  __end?: number;
}

const W0 = 400;
const OUT = 0.35;
const ROW_H = 58;
const VIEW_H = 168;
const FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
const MONO = '"SF Mono", Menlo, Consolas, monospace';
const DEFAULT_RESULT_LABELS = "B|C|D|E|F|G|H|I|J|K|L";

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const prog = (t: number, s: number, d: number) => (d <= 0 ? 1 : clamp((t - s) / d, 0, 1));
const outC = (p: number) => 1 - Math.pow(1 - p, 3);
const inC = (p: number) => p * p * p;
/** 列表滚动位移：起止慢、中段快（余弦 ease-in-out） */
const easeScroll = (p: number) => {
  const x = clamp(p, 0, 1);
  return 0.5 - 0.5 * Math.cos(Math.PI * x);
};
const outB = (p: number) => {
  const c = 1.4;
  return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2);
};

function parseTimes(raw: string | undefined, fb: number[], sp: number) {
  const p = (raw ?? "")
    .split(/\||\//)
    .map((s) => parseFloat(s.trim()))
    .filter(Number.isFinite);
  return fb.map((f, i) => (p[i] ?? f) * sp);
}

function parseResultLabels(raw: string | undefined) {
  const split = (raw ?? DEFAULT_RESULT_LABELS)
    .split(/[|／/]/)
    .map((s) => s.trim())
    .filter(Boolean);
  return split.length ? split : ["B", "C", "D"];
}

function formatResultName(label: string) {
  if (/^商品/i.test(label)) return label;
  return /^[A-Za-z0-9]$/.test(label) ? `商品${label.toUpperCase()}` : label;
}

function ResultRow({
  name,
  ghost,
  faint,
  ink,
  op,
}: {
  name: string;
  ghost: string;
  faint: string;
  ink: string;
  op: number;
}) {
  const letter = name.replace(/^商品/i, "").slice(0, 1).toUpperCase() || "?";
  return (
    <div style={{ display: "flex", gap: 10, height: ROW_H - 8, marginBottom: 8, opacity: op, alignItems: "center" }}>
      <div
        style={{
          width: 44,
          height: 44,
          borderRadius: 8,
          background: ghost,
          flex: "none",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: MONO,
          fontSize: 15,
          fontWeight: 800,
          color: faint,
        }}
      >
        {letter}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: ink, marginBottom: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {name}
        </div>
        <div style={{ fontSize: 10, color: faint, fontFamily: MONO }}>他人店铺 · 已收录</div>
      </div>
    </div>
  );
}

function SearchMiss({ params, playToken }: EffectProps<SearchMissParams>) {
  const stageG = useStageGeom();
  const { position, kicker, query, resultItems, caption, accent, times, theme, pageMax } = params;
  const resultLabels = parseResultLabels(resultItems);
  const extra = params as SearchMissParams & { scale?: number; __scale?: number };
  const t0 = useCardElapsed(params, playToken);
  const sp = usePlateSpeed();
  const DUR = typeof extra.__end === "number" ? Math.max(0, extra.__end - (extra.__start ?? 0)) : Infinity;
  const t = Math.max(0, Math.min(DUR, t0));
  const ts = t * sp;
  const fin = Number.isFinite(DUR);
  const outAt = fin ? DUR - OUT / sp : Infinity;
  const cOut = 1 - inC(prog(t, outAt, DUR));

  const cardLen = fin ? DUR : 4;
  const [tBar, tQuery, tScroll0, tScroll1, tMiss] = parseTimes(
    times,
    [0.08, 0.35, 0.5, Math.max(1.6, cardLen * 0.72), Math.max(2.0, cardLen * 0.88)],
    sp,
  );
  const tScroll1Clamped = Math.min(tScroll1, fin ? DUR - 0.25 / sp : tScroll1);

  const acc = ACCENT_SWATCH[accent] ?? ACCENT_SWATCH.yellow;
  const accVar = ACCENT_VAR[accent] ?? ACCENT_VAR.yellow;
  const light = theme === "light";
  const ink = light ? "#141418" : "#FBF7F0";
  const faint = light ? "rgba(20,20,24,0.45)" : "rgba(255,255,255,0.42)";
  const plate = light
    ? "linear-gradient(160deg, rgba(255,255,255,0.96), rgba(248,246,242,0.9))"
    : "linear-gradient(160deg, rgba(24,24,30,0.94), rgba(12,12,16,0.88))";
  const ghost = light ? "rgba(20,20,24,0.08)" : "rgba(255,255,255,0.07)";

  const sc = (Number(extra.scale) || 1) * (Number(extra.__scale) || 1);
  const W = Math.round(Math.min(W0, Math.max(300, plateMaxWidth(stageG, position, sc, params.offsetX ?? 0))));

  const barIn = outC(prog(ts, tBar, tBar + 0.4));
  const qIn = outC(prog(ts, tQuery, tQuery + 0.45));
  const scrollSpan = Math.max(tScroll0 + 0.2, tScroll1Clamped) - tScroll0;
  const scrollT = prog(ts, tScroll0, tScroll0 + scrollSpan);
  const scrollP = ts >= tScroll1Clamped ? 1 : easeScroll(scrollT);
  const missIn = outB(prog(ts, tMiss, tMiss + 0.45));
  const scrollLocked = scrollP;
  const groupIn = outC(prog(ts, 0, 0.35)) * (fin ? 1 - prog(t, outAt, DUR) : 1);

  const pageCap = parseInt(String(pageMax).replace(/\D/g, ""), 10) || 99;
  const pageLabel =
    scrollLocked >= 0.92 ? (String(pageMax).includes("+") ? pageMax : `${pageMax}+`) : String(Math.max(1, Math.round(1 + scrollLocked * (pageCap - 1))));

  const rowCount = 12;
  const trackH = rowCount * ROW_H;
  const scrollY = scrollLocked * Math.max(0, trackH - VIEW_H + ROW_H);

  return (
    <div
      className={`hud smx hud-anchor hud-anchor--${position} is-in`}
      style={{ ["--hud-acc" as string]: accVar, ...offsetVars(params), opacity: 1 }}
    >
      <div
        data-fx-role="group"
        style={{
          width: W,
          borderRadius: 16,
          padding: "18px 20px 16px",
          fontFamily: FONT,
          background: plate,
          boxShadow: light ? "0 16px 40px rgba(0,0,0,0.1)" : "0 22px 50px rgba(0,0,0,0.35)",
          opacity: groupIn * cOut,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10, opacity: barIn }}>
          <svg width={40} height={40} viewBox="0 0 46 46">
            <rect x={4} y={4} width={38} height={38} rx={10} fill={`${acc}20`} stroke={faint} />
            <circle cx={21} cy={21} r={8} fill="none" stroke={ink} strokeWidth={2} />
            <path d="M26 26l7 7" stroke={ink} strokeWidth={2.2} strokeLinecap="round" />
          </svg>
          <div
            style={{
              fontFamily: MONO,
              fontSize: 12,
              fontWeight: 700,
              color: scrollLocked > 0.15 ? acc : faint,
              padding: "6px 10px",
              borderRadius: 8,
              border: `1px solid ${scrollLocked > 0.5 ? acc : faint}`,
              background: scrollLocked > 0.5 ? `${acc}18` : "transparent",
              minWidth: 72,
              textAlign: "center",
            }}
          >
            第 {pageLabel} 页
          </div>
        </div>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.2em", color: acc, marginBottom: 10, opacity: barIn }}>
          {kicker}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "10px 12px",
            borderRadius: 12,
            background: light ? "rgba(0,0,0,0.04)" : "rgba(255,255,255,0.08)",
            border: `1px solid ${faint}`,
            opacity: barIn,
            marginBottom: 12,
          }}
        >
          <svg width={18} height={18} viewBox="0 0 18 18">
            <circle cx={8} cy={8} r={5.5} fill="none" stroke={ink} strokeWidth={1.6} />
            <path d="M12 12l4 4" stroke={ink} strokeWidth={1.6} strokeLinecap="round" />
          </svg>
          <span style={{ flex: 1, fontSize: 15, fontWeight: 600, color: ink, opacity: qIn }}>
            {query}
          </span>
        </div>

        <div
          style={{
            position: "relative",
            height: VIEW_H,
            overflow: "hidden",
            borderRadius: 12,
            border: `1px solid ${faint}`,
            background: light ? "rgba(0,0,0,0.02)" : "rgba(255,255,255,0.04)",
            marginBottom: 10,
          }}
        >
          <div
            style={{
              padding: "8px 10px",
              transform: `translateY(${(-scrollY).toFixed(2)}px)`,
              willChange: "transform",
            }}
          >
            {Array.from({ length: rowCount }, (_, i) => {
              const raw = resultLabels[i % resultLabels.length];
              const name = formatResultName(raw);
              return (
                <ResultRow
                  key={`${i}-${raw}`}
                  name={name}
                  ghost={ghost}
                  faint={faint}
                  ink={ink}
                  op={0.55 + 0.45 * ((i + scrollP * 3) % 3) / 2}
                />
              );
            })}
          </div>
          <div
            style={{
              pointerEvents: "none",
              position: "absolute",
              inset: 0,
              background: light
                ? "linear-gradient(180deg, rgba(255,255,255,0.85) 0%, transparent 18%, transparent 72%, rgba(255,255,255,0.92) 100%)"
                : "linear-gradient(180deg, rgba(12,12,16,0.9) 0%, transparent 16%, transparent 74%, rgba(12,12,16,0.95) 100%)",
            }}
          />
          {scrollLocked > 0.08 && (
            <MotionHint color={faint} style={{ left: W - 56, opacity: 0.25 + scrollLocked * 0.45 }} />
          )}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            padding: "10px 12px",
            borderRadius: 10,
            border: `2px dashed ${acc}`,
            background: `${acc}12`,
            opacity: (scrollLocked > 0.85 ? 0.35 + 0.65 * missIn : missIn * 0.3) * cOut,
            transform: `scale(${(0.94 + 0.06 * missIn).toFixed(3)})`,
          }}
        >
          <span style={{ fontSize: 20, fontWeight: 800, color: acc }}>✕</span>
          <span style={{ fontSize: 13, fontWeight: 700, color: ink }}>
            {scrollLocked > 0.85 ? `翻至第 ${pageLabel} 页 · ${caption}` : caption}
          </span>
        </div>
      </div>
    </div>
  );
}

/** 滚动提示箭头（纯 SVG 小组件） */
function MotionHint({ style, color }: { style: CSSProperties; color: string }) {
  return (
    <svg width={20} height={VIEW_H} style={{ position: "absolute", top: 0, color, ...style }} aria-hidden>
      <path d="M10 24v90" stroke="currentColor" strokeWidth={2} strokeDasharray="4 6" strokeLinecap="round" />
      <path d="M10 118l-5-8M10 118l5-8" stroke="currentColor" strokeWidth={2} strokeLinecap="round" fill="none" />
    </svg>
  );
}

export const searchMissDef: EffectDef<SearchMissParams> = {
  id: "search-miss",
  name: "SearchMiss",
  description: "搜索触达失败 · 搜商品A只见他人B/C/D连翻多页仍无己方",
  tags: ["扫过点亮", "滚动计数"],
  selfPosition: true,
  defaults: {
    theme: "dark",
    position: "left",
    kicker: "搜索",
    query: "商品A",
    resultItems: DEFAULT_RESULT_LABELS,
    caption: "商品A未出现",
    pageMax: "99+",
    times: "0.08|0.35|0.5|2.0|2.35",
    accent: "yellow",
    ...OFFSET_DEFAULTS,
  },
  controls: [
    { key: "theme", label: "底色", type: "select", options: THEME_OPTIONS },
    {
      key: "position",
      label: "落位",
      type: "select",
      options: [
        { label: "左侧", value: "left" },
        { label: "右侧", value: "right" },
      ],
    },
    { key: "kicker", label: "分区眉标", type: "text" },
    { key: "query", label: "搜索词", type: "text" },
    { key: "resultItems", label: "结果列表名(|分隔)", type: "text" },
    { key: "caption", label: "未找到说明", type: "text" },
    { key: "pageMax", label: "翻页终点(如 99+)", type: "text" },
    { key: "times", label: "卡点:栏|词|开始翻|翻到深页|强调", type: "text" },
    { key: "accent", label: "强调色", type: "select", options: ACCENT_OPTIONS },
    ...OFFSET_CONTROLS,
  ],
  Component: SearchMiss,
};