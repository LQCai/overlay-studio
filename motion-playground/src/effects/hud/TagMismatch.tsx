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

export interface TagMismatchParams {
  theme: "dark" | "light";
  position: "left" | "right";
  platform: string;
  /** 兼容旧 JSON；优先用 productTags */
  productTag?: string;
  crowdTag?: string;
  /** 多个商品/链接侧标签，| 分隔，最多 4 个 */
  productTags: string;
  /** 多个错配人群标签，| 分隔 */
  crowdTags: string;
  hook: string;
  /** 卡点秒:上标签|下标签|连线|打叉|设问 */
  times: string;
  accent: string;
  offsetX?: number;
  offsetY?: number;
  __t?: number;
  __start?: number;
  __end?: number;
}

const TM = {
  W: 440,
  OUT: 0.35,
  FONT: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
  MONO: '"SF Mono", Menlo, Consolas, monospace',
  MAX_TAGS: 4,
};

const tmClamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const tmProg = (t: number, s: number, d: number) => (d <= 0 ? 1 : tmClamp((t - s) / d, 0, 1));
const tmOutCubic = (p: number) => 1 - Math.pow(1 - p, 3);
const tmInCubic = (p: number) => p * p * p;
const tmOutBack = (p: number, amp = 1.35) => {
  const c3 = amp + 1;
  return 1 + c3 * Math.pow(p - 1, 3) + amp * Math.pow(p - 1, 2);
};
const tmSpring = (p: number) => {
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  return 1 - Math.exp(-6.5 * p) * Math.cos(9 * p);
};
const tmJitter = (t: number, on: number) =>
  on > 0 ? Math.sin(t * 40) * 3 * on + Math.sin(t * 63) * 2 * on : 0;

function parseCueTimes(raw: string | undefined, fallback: number[], speed: number): number[] {
  const parts = (raw ?? "")
    .split(/\||\//)
    .map((s) => parseFloat(s.trim()))
    .filter((n) => Number.isFinite(n));
  return fallback.map((f, i) => (parts[i] ?? f) * speed);
}

function tagList(multi: string, single?: string): string[] {
  const from = multi
    .split(/\||\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (from.length) return from.slice(0, TM.MAX_TAGS);
  if (single?.trim()) return [single.trim()];
  return [];
}

/** 商品侧分区标（购物袋 + 盒装商品） */
function ProductZoneIcon({ ink, faint, accent }: { ink: string; faint: string; accent: string }) {
  return (
    <svg width={52} height={52} viewBox="0 0 52 52" aria-hidden>
      <rect x={4} y={6} width={44} height={40} rx={12} fill="rgba(255,255,255,0.06)" stroke={faint} strokeWidth={1} />
      <path
        d="M16 22h20l-2-10H18l-2 10z"
        fill="none"
        stroke={ink}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <path d="M18 18c0-3 2.5-5 5-5h2c2.5 0 5 2 5 5" fill="none" stroke={ink} strokeWidth={2} strokeLinecap="round" />
      <rect x={17} y={22} width={18} height={16} rx={3} fill={`${accent}22`} stroke={accent} strokeWidth={1.8} />
      <path d="M21 27h10M21 31h7" stroke={ink} strokeWidth={1.6} strokeLinecap="round" opacity={0.85} />
      <circle cx={35} cy={34} r={5.5} fill={accent} opacity={0.95} />
      <text x={35} y={36.5} textAnchor="middle" fill="#141418" fontSize={8} fontWeight={800}>
        ¥
      </text>
    </svg>
  );
}

/** 贝塞尔 t 处坐标（连线打叉用） */
function cubicAt(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  t: number,
) {
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  return {
    x: uu * u * x0 + 3 * uu * t * x1 + 3 * u * tt * x2 + tt * t * x3,
    y: uu * u * y0 + 3 * uu * t * y1 + 3 * u * tt * y2 + tt * t * y3,
  };
}

/** 人群侧分区标（多头像簇） */
function CrowdZoneIcon({ ink, faint, acc }: { ink: string; faint: string; acc: string }) {
  return (
    <svg width={52} height={52} viewBox="0 0 52 52" aria-hidden>
      <rect x={4} y={6} width={44} height={40} rx={12} fill={`${acc}18`} stroke={faint} strokeWidth={1} />
      <circle cx={20} cy={22} r={7} fill="none" stroke={ink} strokeWidth={2} />
      <path d="M10 40c2-6 6-9 10-9s8 3 10 9" fill="none" stroke={ink} strokeWidth={2} strokeLinecap="round" />
      <circle cx={34} cy={20} r={6} fill="none" stroke={acc} strokeWidth={2} opacity={0.9} />
      <path d="M26 38c1.5-5 4.5-7.5 8-7.5" fill="none" stroke={acc} strokeWidth={1.8} strokeLinecap="round" opacity={0.85} />
      <circle cx={40} cy={26} r={4.5} fill="none" stroke={ink} strokeWidth={1.6} opacity={0.55} />
    </svg>
  );
}

function TagMismatch({ params, playToken }: EffectProps<TagMismatchParams>) {
  const stageG = useStageGeom();
  const { position, platform, hook, accent, times, theme } = params;
  const products = tagList(params.productTags, params.productTag);
  const crowds = tagList(params.crowdTags, params.crowdTag);

  const extra = params as TagMismatchParams & { scale?: number; __scale?: number };
  const t0 = useCardElapsed(params, playToken);
  const spd = usePlateSpeed();
  const DUR =
    typeof extra.__end === "number" ? Math.max(0, extra.__end - (extra.__start ?? 0)) : Infinity;
  const t = Math.max(0, Math.min(DUR, t0));
  const ts = t * spd;
  const fin = Number.isFinite(DUR);
  const outAt = fin ? DUR - TM.OUT / spd : Infinity;
  const o = fin ? tmProg(t, outAt, DUR) : 0;
  const cOut = 1 - tmInCubic(o);

  const [tProd, tCrowd, tLink, tBreak, tHook] = parseCueTimes(
    times,
    [0.15, 0.55, 1.0, 1.65, 2.35],
    spd,
  );

  const acc = ACCENT_SWATCH[accent] ?? ACCENT_SWATCH.alert;
  const accVar = ACCENT_VAR[accent] ?? ACCENT_VAR.alert;
  const isLight = theme === "light";
  const ink = isLight ? "#141418" : "#FBF7F0";
  const faint = isLight ? "rgba(20,20,24,0.35)" : "rgba(255,255,255,0.35)";
  const plate =
    theme === "light"
      ? "linear-gradient(135deg, rgba(255,255,255,0.96) 0%, rgba(248,246,240,0.9) 100%)"
      : "linear-gradient(135deg, rgba(22,22,28,0.92) 0%, rgba(10,10,14,0.86) 100%)";

  const cardScale = (Number(extra.scale) || 1) * (Number(extra.__scale) || 1);
  const maxW = plateMaxWidth(stageG, position, cardScale, params.offsetX ?? 0);
  const W = Math.round(Math.min(TM.W, Math.max(320, maxW)));
  const innerW = W - 48;

  const platIn = tmOutCubic(tmProg(ts, 0.05, 0.4)) * cOut;
  const breakP = tmSpring(tmProg(ts, tBreak, tBreak + 0.55));
  const breakLocked = ts >= tBreak + 0.55 ? 1 : breakP;
  const breakOn = tmProg(ts, tBreak, tBreak + 0.4) * (1 - tmProg(ts, tBreak + 0.5, tBreak + 1.1));
  const breakShake = tmJitter(ts, breakOn);
  const hookBlur = 10 * (1 - tmOutCubic(tmProg(ts, tHook, tHook + 0.65)));
  const hookIn = tmOutCubic(tmProg(ts, tHook, tHook + 0.6)) * cOut;
  const groupIn = tmOutCubic(tmProg(ts, 0, 0.45)) * (1 - o);

  const okStroke = isLight ? "rgba(20,20,24,0.42)" : "rgba(255,255,255,0.45)";
  const linkStroke = breakLocked > 0.12 ? acc : okStroke;

  // 上排锚点均匀分布；下排故意错位 → 一眼看出「对不上」
  const topXs = products.map((_, i) => {
    const span = innerW - 56;
    return 28 + (span * (i + 0.5)) / Math.max(products.length, 1);
  });
  const bottomXs = crowds.map((_, i) => {
    const span = innerW - 56;
    const shift = products.length >= 2 ? (i % 2 === 0 ? 22 : -18) : 14;
    return 28 + (span * (i + 0.5)) / Math.max(crowds.length, 1) + shift;
  });

  const svgH = 88;
  const yTop = 12;
  const yBot = svgH - 12;

  return (
    <div
      className={`hud tmx hud-anchor hud-anchor--${position} is-in`}
      style={{
        ["--hud-acc" as string]: accVar,
        ...offsetVars(params),
        opacity: 1,
        transformOrigin: position === "right" ? "right center" : "left center",
      }}
    >
      <div
        data-fx-role="group"
        style={{
          position: "relative",
          width: W,
          borderRadius: 18,
          fontFamily: TM.FONT,
          background: plate,
          boxShadow: isLight
            ? "0 20px 48px rgba(0,0,0,0.12), inset 0 0 0 1px rgba(0,0,0,0.06)"
            : "0 24px 56px rgba(0,0,0,0.34), inset 0 0 0 1px rgba(255,255,255,0.08)",
          opacity: groupIn,
          transform: `translate(${breakShake.toFixed(2)}px, ${(breakShake * 0.5).toFixed(2)}px)`,
          overflow: "hidden",
          padding: "22px 24px 20px",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: 18,
            pointerEvents: "none",
            background: `radial-gradient(360px 200px at 10% 0%, ${acc}20, transparent 72%)`,
          }}
        />

        {platform.trim() && (
          <div
            style={{
              fontFamily: TM.MONO,
              fontSize: 12,
              fontWeight: 600,
              letterSpacing: "0.22em",
              color: acc,
              opacity: platIn,
              marginBottom: 12,
            }}
          >
            {platform}
          </div>
        )}

        {/* 上区：链接图标 + 多标签 */}
        <div style={{ display: "flex", gap: 12, alignItems: "flex-start", marginBottom: 6, opacity: cOut }}>
          <div style={{ flex: "none", opacity: platIn, transform: `scale(${0.92 + 0.08 * platIn})` }}>
            <ProductZoneIcon ink={ink} faint={faint} accent={acc} />
          </div>
          <div style={{ flex: 1, display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", minHeight: 52 }}>
            {products.map((label, i) => {
              const pin = tmOutBack(tmProg(ts, tProd + i * 0.12, tProd + i * 0.12 + 0.5), 1.2) * cOut;
              return (
                <span
                  key={`p-${i}`}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    padding: "7px 14px",
                    borderRadius: 999,
                    fontSize: 15,
                    fontWeight: 700,
                    color: ink,
                    background: isLight ? "rgba(20,20,24,0.06)" : "rgba(255,255,255,0.1)",
                    border: `1px solid ${isLight ? "rgba(20,20,24,0.1)" : "rgba(255,255,255,0.14)"}`,
                    opacity: pin,
                    transform: `translateY(${(10 * (1 - pin)).toFixed(2)}px) rotate(${(i % 2 === 0 ? -2 : 2) * pin}deg)`,
                    boxShadow: isLight ? "0 3px 10px rgba(0,0,0,0.06)" : "0 4px 14px rgba(0,0,0,0.22)",
                  }}
                >
                  {label}
                </span>
              );
            })}
          </div>
        </div>

        {/* 中线：错位连线 + 断裂 */}
        <div style={{ position: "relative", height: svgH, margin: "2px 0 6px", opacity: cOut }}>
          <svg width={innerW} height={svgH} style={{ display: "block", overflow: "visible" }}>
            {products.map((_, i) => {
              const j = i % crowds.length;
              const x1 = topXs[i] ?? 40;
              const x2 = bottomXs[j] ?? x1 + 24;
              const dx = x2 - x1;
              const cx1 = x1 + dx * 0.35;
              const cy1 = yTop + 28;
              const cx2 = x2 - dx * 0.35;
              const cy2 = yBot - 28;
              const path = `M ${x1} ${yTop} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${yBot}`;
              const lineP = tmOutCubic(tmProg(ts, tLink + i * 0.08, tLink + i * 0.08 + 0.75));
              const lineDrawn = lineP >= 0.98 || ts >= tLink + 0.85 ? 1 : lineP;
              const dash = 180;
              const mid = cubicAt(x1, yTop, cx1, cy1, cx2, cy2, x2, yBot, 0.5);
              const showLineX = breakLocked > 0.45;
              const xBadge = 0.35 + 0.65 * tmOutBack(tmClamp(breakLocked, 0, 1), 2);
              return (
                <g key={`link-${i}`} opacity={cOut}>
                  <path
                    d={path}
                    fill="none"
                    stroke={linkStroke}
                    strokeWidth={breakLocked > 0.2 ? 2.5 : 2}
                    strokeDasharray={breakLocked > 0.2 ? "6 5" : `${dash}`}
                    strokeDashoffset={breakLocked > 0.2 ? 0 : dash * (1 - lineDrawn)}
                    strokeLinecap="round"
                    opacity={0.25 + 0.75 * lineDrawn}
                  />
                  {showLineX && (
                    <g transform={`translate(${mid.x.toFixed(2)}, ${mid.y.toFixed(2)})`} opacity={xBadge}>
                      <circle
                        r={11}
                        fill={isLight ? "#fff" : "#12121a"}
                        stroke={acc}
                        strokeWidth={2}
                        style={{ filter: `drop-shadow(0 0 8px ${acc}88)` }}
                      />
                      <text textAnchor="middle" dominantBaseline="central" fill={acc} fontSize={13} fontWeight={800}>
                        ✕
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
          {breakLocked > 0.1 && (
            <div
              style={{
                position: "absolute",
                left: "50%",
                top: "50%",
                transform: `translate(-50%, -50%) scale(${tmOutBack(breakLocked, 2).toFixed(3)})`,
                padding: "4px 12px",
                borderRadius: 8,
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: "0.12em",
                color: acc,
                background: isLight ? "rgba(255,255,255,0.92)" : "rgba(12,12,16,0.9)",
                border: `1.5px solid ${acc}`,
                opacity: breakLocked * cOut,
              }}
            >
              不匹配
            </div>
          )}
        </div>

        {/* 下区：人群图标 + 多标签（轻微歪斜） */}
        <div style={{ display: "flex", gap: 12, alignItems: "flex-start", marginBottom: 14, opacity: cOut }}>
          <div style={{ flex: "none", opacity: tmOutCubic(tmProg(ts, tCrowd, tCrowd + 0.5)) }}>
            <CrowdZoneIcon ink={ink} faint={faint} acc={acc} />
          </div>
          <div style={{ flex: 1, display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", minHeight: 52 }}>
            {crowds.map((label, i) => {
              const pin = tmOutBack(tmProg(ts, tCrowd + i * 0.12, tCrowd + i * 0.12 + 0.5), 1.2) * cOut;
              return (
                <span
                  key={`c-${i}`}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    padding: "7px 14px",
                    borderRadius: 999,
                    fontSize: 15,
                    fontWeight: 700,
                    color: ink,
                    background: `color-mix(in srgb, ${acc} 22%, ${isLight ? "#fff" : "#1e1e26"})`,
                    border: `1px solid color-mix(in srgb, ${acc} 50%, transparent)`,
                    opacity: pin,
                    transform: `translateY(${(12 * (1 - pin)).toFixed(2)}px) rotate(${(i % 2 === 0 ? 3 : -3) * pin}deg)`,
                    boxShadow: `0 4px 16px ${acc}33`,
                  }}
                >
                  {label}
                </span>
              );
            })}
          </div>
        </div>

        {/* 设问 */}
        <div
          style={{
            borderRadius: 12,
            padding: "11px 14px",
            background: isLight ? "rgba(20,20,24,0.05)" : "rgba(255,255,255,0.06)",
            border: `1px solid ${faint}`,
            fontSize: 16,
            fontWeight: 700,
            color: ink,
            opacity: hookIn,
            filter: hookBlur > 0.5 ? `blur(${hookBlur.toFixed(2)}px)` : undefined,
            transform: `translateY(${(5 * (1 - hookIn)).toFixed(2)}px)`,
          }}
        >
          {hook.split(/\s*[·•|｜]\s*/).map((part, i, arr) => (
            <span key={i}>
              {i > 0 && <span style={{ color: faint, margin: "0 6px" }}>·</span>}
              <span style={i === arr.length - 1 ? { color: acc } : undefined}>{part}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export const tagMismatchDef: EffectDef<TagMismatchParams> = {
  id: "tag-mismatch",
  name: "TagMismatch",
  description:
    "标签错配 · SVG 分区 + 多枚标签：链接侧与人群侧错位连线断裂 → 设问（片头「乱了怎么办」）",
  tags: ["对撞并置", "玻璃虚化"],
  selfPosition: true,
  defaults: {
    theme: "dark",
    position: "left",
    platform: "闲鱼",
    productTags: "数码|相机|配件",
    crowdTags: "母婴|备孕|童品",
    hook: "乱了 · 怎么办",
    times: "0.15|0.55|1.0|1.65|2.35",
    accent: "yellow",
    ...OFFSET_DEFAULTS,
  },
  controls: [
    { key: "theme", label: "底色(此卡独立生效)", type: "select", options: THEME_OPTIONS },
    {
      key: "position",
      label: "落位",
      type: "select",
      options: [
        { label: "左侧", value: "left" },
        { label: "右侧", value: "right" },
      ],
    },
    { key: "platform", label: "平台名(可空)", type: "text" },
    { key: "productTags", label: "链接侧标签(| 分隔,最多4个)", type: "text" },
    { key: "crowdTags", label: "错配人群标签(| 分隔)", type: "text" },
    { key: "hook", label: "设问(· 分隔强调段)", type: "text" },
    { key: "times", label: "卡点秒:上区|下区|连线|打叉|设问", type: "text" },
    { key: "accent", label: "强调色", type: "select", options: ACCENT_OPTIONS },
    ...OFFSET_CONTROLS,
  ],
  Component: TagMismatch,
};