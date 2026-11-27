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

export interface FeedMissParams {
  theme: "dark" | "light";
  position: "left" | "right";
  kicker: string;
  product: string;
  caption: string;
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
const FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const prog = (t: number, s: number, d: number) => (d <= 0 ? 1 : clamp((t - s) / d, 0, 1));
const outC = (p: number) => 1 - Math.pow(1 - p, 3);
const inC = (p: number) => p * p * p;
const spring = (p: number) =>
  p <= 0 ? 0 : p >= 1 ? 1 : 1 - Math.exp(-6 * p) * Math.cos(9 * p);

function parseTimes(raw: string | undefined, fb: number[], sp: number) {
  const p = (raw ?? "")
    .split(/\||\//)
    .map((s) => parseFloat(s.trim()))
    .filter(Number.isFinite);
  return fb.map((f, i) => (p[i] ?? f) * sp);
}

function FeedMiss({ params, playToken }: EffectProps<FeedMissParams>) {
  const stageG = useStageGeom();
  const { position, kicker, product, caption, accent, times, theme } = params;
  const extra = params as FeedMissParams & { scale?: number; __scale?: number };
  const t0 = useCardElapsed(params, playToken);
  const sp = usePlateSpeed();
  const DUR = typeof extra.__end === "number" ? Math.max(0, extra.__end - (extra.__start ?? 0)) : Infinity;
  const t = Math.max(0, Math.min(DUR, t0));
  const ts = t * sp;
  const fin = Number.isFinite(DUR);
  const outAt = fin ? DUR - OUT / sp : Infinity;
  const cOut = 1 - inC(prog(t, outAt, DUR));
  const [tFeed, tScroll, tGap, tX] = parseTimes(times, [0.1, 0.5, 1.0, 1.45], sp);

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
  const cell = (W - 52) / 2;

  const feedIn = outC(prog(ts, tFeed, tFeed + 0.45));
  const scrollP = outC(prog(ts, tScroll, tScroll + 0.7));
  const gapIn = spring(prog(ts, tGap, tGap + 0.55));
  const xIn = outC(prog(ts, tX, tX + 0.45));
  const groupIn = outC(prog(ts, 0, 0.4)) * (fin ? 1 - prog(t, outAt, DUR) : 1);
  const drift = scrollP * 14;

  const slots = [
    { ok: true, i: 0 },
    { ok: true, i: 1 },
    { ok: false, i: 2 },
    { ok: true, i: 3 },
  ];

  return (
    <div
      className={`hud fmx hud-anchor hud-anchor--${position} is-in`}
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
        <svg width={46} height={46} viewBox="0 0 46 46" style={{ marginBottom: 8, opacity: feedIn }}>
          <rect x={4} y={4} width={38} height={38} rx={10} fill={`${acc}20`} stroke={faint} />
          <rect x={12} y={10} width={10} height={12} rx={3} fill="none" stroke={ink} strokeWidth={1.6} />
          <rect x={24} y={10} width={10} height={12} rx={3} fill="none" stroke={ink} strokeWidth={1.6} />
          <rect x={12} y={26} width={10} height={12} rx={3} fill="none" stroke={ink} strokeWidth={1.6} opacity={0.5} />
          <rect x={24} y={26} width={10} height={12} rx={3} stroke={acc} strokeWidth={1.8} strokeDasharray="3 2" fill={`${acc}15`} />
        </svg>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.2em", color: acc, marginBottom: 10, opacity: feedIn }}>
          {kicker}
        </div>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 10,
            transform: `translateY(${(-drift).toFixed(1)}px)`,
            opacity: feedIn * cOut,
          }}
        >
          {slots.map(({ ok, i }) => {
            const pin = outC(prog(ts, tFeed + i * 0.08, tFeed + i * 0.08 + 0.45));
            if (!ok) {
              return (
                <div
                  key={i}
                  style={{
                    width: cell,
                    height: cell * 1.15,
                    borderRadius: 10,
                    border: `2px dashed ${acc}`,
                    background: `${acc}10`,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    opacity: gapIn * pin * cOut,
                    transform: `scale(${(0.9 + 0.1 * gapIn).toFixed(3)})`,
                  }}
                >
                  <span style={{ fontSize: 20, fontWeight: 800, color: acc }}>✕</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: ink, textAlign: "center", padding: "0 6px" }}>
                    {product}
                  </span>
                  <span style={{ fontSize: 11, color: faint }}>{caption}</span>
                </div>
              );
            }
            return (
              <div
                key={i}
                style={{
                  width: cell,
                  height: cell * 1.15,
                  borderRadius: 10,
                  background: ghost,
                  border: `1px solid ${faint}`,
                  opacity: pin * 0.85 * cOut,
                  padding: 8,
                }}
              >
                <div style={{ height: "58%", borderRadius: 6, background: light ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.1)" }} />
                <div style={{ height: 8, marginTop: 8, borderRadius: 4, background: ghost, width: "80%" }} />
              </div>
            );
          })}
        </div>

        <div
          style={{
            marginTop: 12,
            fontSize: 14,
            fontWeight: 700,
            color: acc,
            opacity: xIn * cOut,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <span style={{ fontSize: 16 }}>✕</span>
          {caption}
        </div>
      </div>
    </div>
  );
}

export const feedMissDef: EffectDef<FeedMissParams> = {
  id: "feed-miss",
  name: "FeedMiss",
  description: "推荐流缺位 · 首页瀑布流里你的商品格虚线空槽 + 打叉",
  tags: ["扫过点亮", "玻璃虚化"],
  selfPosition: true,
  defaults: {
    theme: "dark",
    position: "right",
    kicker: "首页推荐",
    product: "你的宝贝",
    caption: "刷不到你的链接",
    times: "0.1|0.5|1.0|1.45",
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
    { key: "product", label: "空槽商品名", type: "text" },
    { key: "caption", label: "底部说明", type: "text" },
    { key: "times", label: "卡点:feed|滑动|空槽|强调", type: "text" },
    { key: "accent", label: "强调色", type: "select", options: ACCENT_OPTIONS },
    ...OFFSET_CONTROLS,
  ],
  Component: FeedMiss,
};