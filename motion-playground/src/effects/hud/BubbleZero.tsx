import type { EffectDef, EffectProps } from "../types";
import { useCardElapsed, usePlateSpeed } from "./useTimelineTime";
import { useStageGeom } from "../../overlay/StageContext";
import { OFFSET_CONTROLS, OFFSET_DEFAULTS, offsetVars } from "./accent";

/*
 * 咨询气泡归零 · 开场钩子。
 * N 枚咨询气泡逐个熄灭,计数器硬跳递减到 0 —— 「眼看着从有到无」,不是一句"咨询归零"。
 * 数字不平滑滚动:每灭一枚,数字跳一格(克制、有限帧感);归零那一下数字转陶土色并轻震。
 * 画面是 t 的纯函数(导出用虚拟时间),不使用 CSS transition。
 */

export interface BubbleZeroParams {
  /** paper=纸底档案风(默认) / ink=墨底 */
  theme: "paper" | "ink";
  /** bottom=字幕上方窄带(不压脸) / center=画面中部(更抢眼) */
  position: "bottom" | "center";
  /** 咨询气泡数量(2–8) */
  count?: number;
  /** 每枚气泡熄灭的时刻,| 分隔,相对本卡 start;空 = 均匀铺在卡时长内 */
  times?: string;
  /** 左栏主标签,如"咨询" */
  label?: string;
  /** 左栏英文小标签,如"INQUIRIES → 0" */
  en?: string;
  /** 计数单位,如"条" */
  unit?: string;
  offsetX?: number;
  offsetY?: number;
  __t?: number;
  __start?: number;
}

const MONO = '"SF Mono", Menlo, Consolas, monospace';
const FONT = 'var(--hud-font, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif)';

const PAL = {
  paper: {
    bg: "#F4F1EC", edge: "rgba(90,90,84,.18)", ink: "#2F302E", ink2: "#5B5C58", ink3: "#8B8B84",
    bubble: "#8299A4", bubbleFill: "rgba(130,153,164,.14)", ghost: "rgba(90,90,84,.20)",
    live: "#8299A4", dead: "#B0715C",
  },
  ink: {
    bg: "#1E1A17", edge: "rgba(255,255,255,.10)", ink: "#F4EFE9", ink2: "rgba(244,239,233,.68)", ink3: "rgba(244,239,233,.44)",
    bubble: "#A9BEC7", bubbleFill: "rgba(169,190,199,.16)", ghost: "rgba(255,255,255,.20)",
    live: "#A9BEC7", dead: "#C9A596",
  },
};

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const prog = (t: number, a: number, b: number) => (t <= a ? 0 : t >= b ? 1 : (t - a) / (b - a));
const outCubic = (x: number) => 1 - Math.pow(1 - x, 3);
const nums = (s: string | undefined) => (s ?? "").split("|").map((x) => Number(x.trim())).filter((x) => Number.isFinite(x));
const pad2 = (n: number) => String(n).padStart(2, "0");

function BubbleZero({ params, playToken }: EffectProps<BubbleZeroParams>) {
  const g = useStageGeom();
  const t0 = useCardElapsed(params, playToken);
  const spd = usePlateSpeed();
  const extra = params as BubbleZeroParams & { __end?: number; scale?: number; __scale?: number };
  const DUR = typeof extra.__end === "number" ? Math.max(0, extra.__end - (params.__start ?? 0)) : Infinity;
  const t = Math.max(0, Math.min(Number.isFinite(DUR) ? DUR : Infinity, t0)) * spd;
  const pal = PAL[params.theme === "ink" ? "ink" : "paper"];

  const n = Math.round(clamp(Number(params.count) || 5, 2, 8));
  const label = params.label ?? "咨询";
  const en = params.en ?? "INQUIRIES → 0";
  const unit = params.unit ?? "条";

  // 每枚气泡的熄灭时刻(相对本卡 start,秒)——未给则均匀铺在卡时长内
  const given = nums(params.times);
  const times = Array.from({ length: n }, (_, i) => {
    if (given[i] != null) return given[i];
    if (given.length) return given[given.length - 1] + (i - given.length + 1) * 0.45;
    return Number.isFinite(DUR) ? (DUR * (i + 1)) / (n + 0.4) : 0.5 + i * 0.45;
  });

  // 已熄灭数 / 当前读数。熄灭过程 0.3s:气泡从实到虚、打叉,数字在过程过半时跳
  const FADE = 0.3;
  const extinguished = times.map((ts) => prog(t, ts, ts + FADE)); // 每枚 0→1
  const deadCount = extinguished.filter((v) => v >= 0.5).length;
  const reading = Math.max(0, n - deadCount);
  const readingColor = reading === 0 ? pal.dead : pal.live;

  // 归零那一下:数字转红 + 轻震,之后低频呼吸(卡可能停 1–2 秒)
  const lastT = times[n - 1];
  const zeroU = clamp(prog(t, lastT + FADE * 0.5, lastT + FADE * 0.5 + 0.25));
  const shake = zeroU < 1 ? Math.sin(zeroU * Math.PI * 5) * (1 - zeroU) * 7 : 0;
  const breathe = 0.5 + 0.5 * Math.cos(((t - lastT - FADE) * Math.PI * 2) / 3.0);

  // ── 几何 ──
  const k = Math.min(g.rx, g.ry);
  const s = (Number(extra.scale) || 1) * (Number(extra.__scale) || 1);
  const W = Math.round((g.SW - 2 * g.margin) / Math.max(0.2, s));
  const H = Math.round(196 * k);
  const PAD = Math.round(44 * k);
  const LCOL = Math.round(250 * k);
  const RCOL = Math.round(280 * k);
  const GX0 = PAD + LCOL, GX1 = W - PAD - RCOL;
  const bGap = 12 * k;
  const bW = Math.min(88 * k, (GX1 - GX0 - bGap * (n - 1)) / n);
  const bH = 62 * k;
  const bY = H / 2 - bH / 2;

  // ── 进场 / 退场 ──
  const inU = outCubic(prog(t, 0, 0.2));
  const outU = Number.isFinite(DUR) ? outCubic(prog(t, DUR - 0.4, DUR)) : 0;
  const op = inU * (1 - outU);
  const ty = (1 - inU) * 12 + outU * 8;

  return (
    <div
      className={`hud hud-anchor hud-anchor--${params.position === "center" ? "center" : "bottom"}`}
      style={{ ...offsetVars(params), opacity: +op.toFixed(3), transformOrigin: params.position === "center" ? "50% 50%" : "50% 100%" }}
    >
      <div
        data-fx-role="group"
        style={{
          position: "relative", width: W, height: H, borderRadius: Math.round(12 * k),
          background: pal.bg, boxShadow: `inset 0 0 0 1px ${pal.edge}`,
          fontFamily: FONT, color: pal.ink, transform: `translateY(${ty.toFixed(2)}px)`,
        }}
      >
        {/* 左侧语义色条:归零时转陶土 */}
        <div style={{ position: "absolute", left: 0, top: Math.round(26 * k), bottom: Math.round(26 * k), width: Math.max(3, Math.round(5 * k)), borderRadius: `0 ${3 * k}px ${3 * k}px 0`, background: readingColor }} />

        {/* 左栏:主标签 + 英文小标签 */}
        <div style={{ position: "absolute", left: PAD, top: Math.round(34 * k), width: LCOL - Math.round(20 * k) }}>
          <div data-small-text="counter" style={{ font: `500 ${Math.round(19 * k)}px/1 ${MONO}`, letterSpacing: `${(0.1 * 19 * k).toFixed(1)}px`, color: pal.ink3 }}>
            #01 / INQUIRY
          </div>
          <div data-fx-role="label" style={{ marginTop: Math.round(16 * k), fontSize: Math.round(46 * k), fontWeight: 600, letterSpacing: `${(-0.01 * 46 * k).toFixed(1)}px`, lineHeight: 1.1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {label}
          </div>
          {en ? (
            <div data-small-text="label" style={{ marginTop: Math.round(12 * k), font: `500 ${Math.round(15.5 * k)}px/1 ${MONO}`, letterSpacing: `${(0.16 * 15.5 * k).toFixed(1)}px`, color: pal.ink3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {en}
            </div>
          ) : null}
        </div>

        {/* 中栏:气泡逐个熄灭 */}
        <svg width={W} height={H} style={{ position: "absolute", inset: 0, display: "block", overflow: "visible" }} aria-hidden>
          {Array.from({ length: n }, (_, i) => {
            const x = GX0 + i * (bW + bGap);
            const e = extinguished[i];        // 0=亮, 1=灭
            const tail = 10 * k;
            const p = outCubic(e);
            // 气泡:亮时填充蓝、描边实;灭时填充透明、描边虚淡、打 ✕
            const fill = `rgba(${readingColor === pal.dead ? "176,113,92" : "130,153,164"},${(0.14 * (1 - p)).toFixed(3)})`;
            const stroke = e < 0.5 ? pal.bubble : pal.ghost;
            const path = `M${x} ${bY} H${x + bW - tail} L${x + bW} ${bY + bH * 0.28} V${bY + bH} H${x} Z`;
            return (
              <g key={i}>
                <path d={path} fill={fill} stroke={stroke} strokeWidth={(1.6 - 0.6 * p) * k}
                  strokeDasharray={e > 0.5 ? `${4 * k} ${4 * k}` : undefined}
                  opacity={(1 - 0.45 * p).toFixed(3)} />
                <circle cx={x + bW / 2} cy={bY + bH / 2} r={3.4 * k} fill={stroke} opacity={(1 - p).toFixed(3)} />
                {e > 0.05 ? (
                  <g stroke={pal.dead} strokeWidth={2.4 * k} strokeLinecap="round" opacity={(outCubic(prog(e, 0.35, 1)) * 0.9).toFixed(3)}>
                    <line x1={x + bW * 0.32} y1={bY + bH * 0.32} x2={x + bW * 0.68} y2={bY + bH * 0.68} />
                    <line x1={x + bW * 0.68} y1={bY + bH * 0.32} x2={x + bW * 0.32} y2={bY + bH * 0.68} />
                  </g>
                ) : null}
              </g>
            );
          })}
          {/* 箭头:从气泡排指向计数 */}
          <path d={`M${GX1 + 4 * k} ${H / 2} L${GX1 + 26 * k} ${H / 2}`} stroke={pal.ghost} strokeWidth={1.4 * k} strokeDasharray={`${3 * k} ${4 * k}`} />
          <path d={`M${GX1 + 26 * k} ${H / 2 - 5 * k} L${GX1 + 32 * k} ${H / 2} L${GX1 + 26 * k} ${H / 2 + 5 * k}`} fill={pal.ghost} />
        </svg>

        {/* 右栏:硬跳计数 + 单位 */}
        <div style={{ position: "absolute", right: PAD, top: Math.round(30 * k), width: RCOL - Math.round(20 * k), textAlign: "right" }}>
          <div data-small-text="label" style={{ font: `500 ${Math.round(15 * k)}px/1 ${MONO}`, letterSpacing: `${(0.16 * 15 * k).toFixed(1)}px`, color: pal.ink3 }}>
            COUNT
          </div>
          <div
            data-fx-role="reading"
            style={{
              marginTop: Math.round(2 * k), fontSize: Math.round(96 * k), fontWeight: 700, lineHeight: 1.1,
              color: readingColor, fontVariantNumeric: "tabular-nums",
              transform: `translateY(${shake.toFixed(2)}px) scale(${(1 + (reading === 0 ? 0.06 * breathe * (1 - zeroU) : 0)).toFixed(3)})`,
              textShadow: reading === 0 ? `0 0 ${(10 + 12 * breathe).toFixed(1)}px ${pal.dead}44` : "none",
            }}
          >
            {pad2(reading)}<span style={{ fontSize: Math.round(24 * k), fontWeight: 500, color: pal.ink3, marginLeft: Math.round(6 * k) }}>{unit}</span>
          </div>
          <div data-small-text="label" style={{ marginTop: Math.round(4 * k), font: `500 ${Math.round(14.5 * k)}px/1 ${MONO}`, letterSpacing: `${(0.12 * 14.5 * k).toFixed(1)}px`, color: pal.ink3, whiteSpace: "nowrap" }}>
            {reading === 0 ? "ALL GONE · 0" : `INQUIRIES · ${pad2(reading)}`}
          </div>
        </div>
      </div>
    </div>
  );
}

export const bubbleZeroDef: EffectDef<BubbleZeroParams> = {
  id: "bubble-zero",
  name: "BubbleZero",
  description: "咨询气泡归零 · N 枚气泡逐个熄灭 + 计数硬跳到 0,开场钩子",
  tags: ["聚散飞行", "滚动计数"],
  selfPosition: true,
  defaults: {
    theme: "paper",
    position: "bottom",
    count: 5,
    times: "0.4|0.8|1.2|1.6|2.0",
    label: "咨询",
    en: "INQUIRIES → 0",
    unit: "条",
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
    { key: "count", label: "气泡数量(2–8)", type: "range", min: 2, max: 8, step: 1 },
    { key: "times", label: "各气泡熄灭时刻(秒,| 分隔,相对本卡 start;空=均匀)", type: "text" },
    { key: "label", label: "主标签", type: "text" },
    { key: "en", label: "英文小标签", type: "text" },
    { key: "unit", label: "计数单位", type: "text" },
    ...OFFSET_CONTROLS,
  ],
  Component: BubbleZero,
};
