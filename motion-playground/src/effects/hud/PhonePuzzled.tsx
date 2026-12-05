import { useId } from "react";
import type { CSSProperties } from "react";
import type { EffectDef, EffectProps } from "../types";
import { useCardElapsed, usePlateSpeed } from "./useTimelineTime";
import { useStageGeom } from "../../overlay/StageContext";
import { plateMaxWidth } from "./stageLayout";
import { pzFullTop, pzFullWidth, pzPad } from "./puzzledKit";
import {
  ACCENT_OPTIONS,
  ACCENT_SWATCH,
  ACCENT_VAR,
  OFFSET_CONTROLS,
  OFFSET_DEFAULTS,
  offsetVars,
  THEME_OPTIONS,
} from "./accent";
import { clamp01, inCubic, lerp, outBack, outCubic, springAt } from "./narrative/kit";

export interface PhonePuzzledParams {
  theme: "dark" | "light";
  position: "left" | "right" | "center";
  /** 眉标,可空 */
  kicker: string;
  /** 底部说明,· 分隔;末段随问号出现并强调,可空 */
  caption: string;
  /** 卡点秒:琢磨|起疑|问号 */
  times: string;
  accent: string;
  /** 目标宽度(px,默认用组件 W0) */
  width?: number;
  /** 铺满可用区:按可用高度反推最大宽度并居中,字号跟着放大 */
  full?: boolean;
  offsetX?: number;
  offsetY?: number;
  __t?: number;
  __start?: number;
  __end?: number;
}

const W0 = 340;
const W_MIN = 260;
const PAD = 18;
const OUT = 0.35;
/** 问号出现后至少停这么久才退场;卡长不够时三个卡点等比前移 */
const HOLD = 0.9;
const CUES = [0.8, 1.7, 2.4];
const VB_W = 304;
const VB_H = 260;
const FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
const OUTLINE = "#141418";

/** 人物用实色块,亮暗底共用一套 */
const C = {
  skin: "#F7D7C0",
  skinShade: "#F2CDB2",
  neck: "#E6B99B",
  hair: "#3A2A22",
  sweater: "#55658C",
  sleeve: "#4A5A80",
  eye: "#1F1D24",
  mouth: "#7A3E33",
  blush: "#FF8A7A",
  phone: "#262832",
  lens: "#363944",
  sweat: "#A8D8FF",
  dot: "#2A2A33",
};

/** 问号中心线;圆点另画在 (0, Q_DOT_Y) */
const Q_D = "M-19 -20 C-19 -40 19 -42 19 -20 C19 -6 2 -4 0 8 L0 13";
const Q_DOT_Y = 33;
/** 问号落点(视窗坐标):气泡、效果线、问号都围着它 */
const QX = 236;
const QY = 52;

type Shape = number[];
/** 表情关键帧:平静 → 琢磨 → 起疑 → 问号 */
const BROW_L: Shape[] = [
  [106, 108, 117, 103, 128, 106],
  [106, 102, 117, 95, 128, 100],
  [106, 103, 117, 96, 128, 101],
  [106, 99, 117, 91, 128, 97],
];
const BROW_R: Shape[] = [
  [152, 106, 163, 103, 174, 108],
  [152, 111, 163, 109, 174, 106],
  [152, 112, 163, 110, 174, 107],
  [152, 103, 163, 97, 174, 101],
];
const MOUTH: Shape[] = [
  [130, 151, 135, 156, 140, 156, 145, 156, 150, 151],
  [132, 153, 137, 155, 141, 155, 145, 155, 149, 152],
  [131, 154, 136, 153, 140, 153, 145, 152, 150, 150],
  [128, 154, 134, 148, 140, 153, 146, 158, 152, 152],
];

const f2 = (v: number) => v.toFixed(2);
const tri = (x: number, w: number) => Math.max(0, 1 - Math.abs(x) / w);

function pose(frames: Shape[], springs: number[]) {
  let cur = frames[0];
  springs.forEach((p, i) => {
    cur = cur.map((v, j) => lerp(v, frames[i + 1][j], p));
  });
  return cur;
}

const browD = (a: Shape) => `M${f2(a[0])} ${f2(a[1])} Q${f2(a[2])} ${f2(a[3])} ${f2(a[4])} ${f2(a[5])}`;
const mouthD = (a: Shape) =>
  `M${f2(a[0])} ${f2(a[1])} Q${f2(a[2])} ${f2(a[3])} ${f2(a[4])} ${f2(a[5])} Q${f2(a[6])} ${f2(a[7])} ${f2(a[8])} ${f2(a[9])}`;

function parseCues(raw: unknown) {
  const got = String(raw ?? "")
    .split(/\||\//)
    .map((s) => parseFloat(s.trim()))
    .filter(Number.isFinite);
  const out = CUES.map((fb, i) => Math.max(0, got[i] ?? fb));
  for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + 0.2);
  return out;
}

function splitCaption(raw: unknown) {
  return String(raw ?? "")
    .split(/\s*[·•|｜]\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 两层描边:深色粗描打底、强调色细描在上,亮暗底都立得住 */
function QuestionGlyph({ draw, dot, color }: { draw: number; dot: number; color: string }) {
  const off = f2(1 - draw);
  return (
    <>
      <path
        d={Q_D}
        pathLength={1}
        strokeDasharray="1 1"
        strokeDashoffset={off}
        fill="none"
        stroke={OUTLINE}
        strokeWidth={23}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={Q_D}
        pathLength={1}
        strokeDasharray="1 1"
        strokeDashoffset={off}
        fill="none"
        stroke={color}
        strokeWidth={15}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {dot > 0 && (
        <>
          <circle cy={Q_DOT_Y} r={f2(12 * dot)} fill={OUTLINE} />
          <circle cy={Q_DOT_Y} r={f2(8 * dot)} fill={color} />
        </>
      )}
    </>
  );
}

function PhonePuzzled({ params, playToken }: EffectProps<PhonePuzzledParams>) {
  const stageG = useStageGeom();
  const uid = useId().replace(/[^\w-]/g, "");
  const { accent, theme } = params;
  const full = params.full === true;
  // 铺满模式强制居中:左右锚点会被人脸线夹住,只有居中才拿得到整幅可用宽
  const position = full ? "center" : params.position;
  const extra = params as PhonePuzzledParams & { scale?: number; __scale?: number };
  const t0 = useCardElapsed(params, playToken);
  const sp = usePlateSpeed();
  const DUR = typeof extra.__end === "number" ? Math.max(0, extra.__end - (extra.__start ?? 0)) : Infinity;
  const t = Math.max(0, Math.min(DUR, t0));
  const ts = t * sp;
  const fin = Number.isFinite(DUR);
  const cOut = fin ? 1 - inCubic((t - (DUR - OUT / sp)) / (OUT / sp)) : 1;

  const cuesRaw = parseCues(params.times);
  const room = fin ? DUR - (OUT + HOLD) / sp : Infinity;
  const squeeze = cuesRaw[2] > room ? Math.max(0.3, room / cuesRaw[2]) : 1;
  const [c1, c2, c3] = cuesRaw.map((c) => c * squeeze * sp);

  const acc = ACCENT_SWATCH[accent] ?? ACCENT_SWATCH.yellow;
  const accVar = ACCENT_VAR[accent] ?? ACCENT_VAR.yellow;
  const light = theme === "light";
  const ink = light ? "#141418" : "#FBF7F0";
  const faint = light ? "rgba(20,20,24,0.45)" : "rgba(255,255,255,0.42)";
  const plate = light
    ? "linear-gradient(160deg, rgba(255,255,255,0.96), rgba(248,246,242,0.9))"
    : "linear-gradient(160deg, rgba(24,24,30,0.94), rgba(12,12,16,0.88))";
  const winFill = light ? "rgba(20,20,24,0.035)" : "rgba(255,255,255,0.035)";
  const winLine = light ? "rgba(20,20,24,0.07)" : "rgba(255,255,255,0.08)";
  const disc = light ? "rgba(20,20,24,0.04)" : "rgba(255,255,255,0.05)";
  const bubbleLine = light ? "rgba(20,20,24,0.12)" : "none";

  const sc = (Number(extra.scale) || 1) * (Number(extra.__scale) || 1);
  const oy = Number(params.offsetY) || 0;
  const maxW = plateMaxWidth(stageG, position, sc, params.offsetX ?? 0);
  const kicker = String(params.kicker ?? "").trim();
  const segs = splitCaption(params.caption);
  const W = full
    ? pzFullWidth(stageG, VB_W, VB_H, Math.max(W_MIN, maxW), !!kicker, segs.length > 0, oy)
    : Math.round(Math.min(W0, Math.max(W_MIN, maxW)));
  const pad = full ? pzPad(W) : PAD;
  const innerW = W - pad * 2;
  const innerH = Math.round((innerW * VB_H) / VB_W);
  const capFont = Math.max(16, Math.min(full ? 40 : 16, Math.round(W / 34)));
  const kickerFont = Math.max(12, Math.min(full ? 26 : 12, Math.round(W / 48)));
  const fullTop = full ? pzFullTop(stageG, oy) : undefined;

  const groupIn = outCubic(ts / 0.4);
  const enter = springAt(ts, 15, 8.5);

  const s1 = springAt(ts - c1, 14, 8);
  const s2 = springAt(ts - c2, 14, 8);
  const s3 = springAt(ts - c3, 13, 6);
  const q = ts - c3;

  const tilt = Math.sin(ts * 2.2) * 0.8 - 6 * s1 + 3 * s2 + 12 * s3;
  const gazeX = -3 * s1 + 3 * s2 + 3 * s3;
  const gazeY = 4 - 7 * s1 + 6 * s2 - 5 * s3;
  const idle = q > 1.2 ? (q - 1.2) % 2.8 : -1;
  const blink = Math.max(
    tri(ts - Math.max(0.5, c1 - 0.3), 0.09),
    tri(ts - (c2 + 0.3), 0.09),
    idle >= 0 ? tri(idle - 0.09, 0.09) : 0,
  );
  const eyeSy = (1 - 0.38 * s1 + 0.18 * s2 + 0.35 * s3) * (1 - 0.9 * blink);
  const browL = pose(BROW_L, [s1, s2, s3]);
  const browR = pose(BROW_R, [s1, s2, s3]);
  const mouth = pose(MOUTH, [s1, s2, s3]);

  const sw = ts - c2;
  const sweatOp = sw <= 0 ? 0 : clamp01(sw / 0.15);
  /** 汗滴滑到底后缩没而不是淡出:半透明浅蓝压在暗底上会变成一团灰 */
  const sweatSc = 1 - inCubic((sw - 1.3) / 0.35);
  const sweatY = outCubic(sw / 1.2) * 16;

  const scrolling = 1 - clamp01(s1);
  const glow = 0.85 + 0.15 * Math.sin(ts * 9) * scrolling;
  const phoneY = Math.sin(ts * 5) * 1.2 * scrolling;
  const breath = 1 + 0.01 * Math.sin(ts * 2.6);

  const bubIn = ts < c1 ? 0 : outBack((ts - c1) / 0.36, 1.8);
  const bubPop = clamp01(q / 0.16);
  const bubOp = clamp01((ts - c1) / 0.12) * (1 - bubPop);
  const bubSc = bubIn * (1 + 0.35 * bubPop);

  const qDraw = outCubic(q / 0.34);
  const qDot = q <= 0.24 ? 0 : outBack((q - 0.24) / 0.3, 2.6);
  const qScale = 0.5 + 0.5 * outBack(q / 0.42, 2.2);
  const settle = Math.max(0, q - 0.5);
  const qRot = -18 * (1 - springAt(q, 15, 6)) + Math.sin(settle * 2.4) * 2.5;
  const qBob = Math.sin(settle * 3.6) * 2.2;
  const sat = [0.12, 0.2].map((d) => (q <= d ? 0 : outBack((q - d) / 0.36, 2.4)));
  const satWig = Math.sin(Math.max(0, q - 0.12) * 4.2) * 6;
  const burst = clamp01((q - 0.04) / 0.38);

  const headIn = outCubic((ts - 0.25) / 0.4);
  const tailIn = outCubic((q - 0.12) / 0.45);
  const accentText: CSSProperties = light
    ? { color: ink, background: `linear-gradient(transparent 58%, ${acc}8C 58%)`, padding: "0 2px" }
    : { color: acc };

  return (
    <div
      className={`hud pzld hud-anchor hud-anchor--${position} is-in`}
      style={{
        ["--hud-acc" as string]: accVar,
        ...offsetVars(params),
        opacity: 1,
        transformOrigin: position === "right" ? "right center" : position === "center" ? "center center" : "left center",
        ...(fullTop !== undefined ? { top: fullTop, left: "50%", ["--anchor-tf" as string]: "translate(-50%, -50%)" } : {}),
      }}
    >
      <div
        data-fx-role="group"
        style={{
          width: W,
          borderRadius: full ? 24 : 16,
          padding: `${pad}px ${pad}px ${full ? Math.round(pad * 0.9) : 16}px`,
          fontFamily: FONT,
          background: plate,
          boxShadow: light
            ? "0 16px 40px rgba(0,0,0,0.1), inset 0 0 0 1px rgba(0,0,0,0.05)"
            : "0 22px 50px rgba(0,0,0,0.35), inset 0 0 0 1px rgba(255,255,255,0.08)",
          opacity: groupIn * cOut,
          transform: `translateY(${f2(10 * (1 - groupIn) + 6 * (1 - cOut))}px)`,
        }}
      >
        {kicker && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: kickerFont,
              fontWeight: 700,
              lineHeight: 1,
              letterSpacing: "0.2em",
              color: light ? "rgba(20,20,24,0.62)" : acc,
              marginBottom: 12,
            }}
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                flex: "none",
                background: acc,
                boxShadow: light ? "0 0 0 1px rgba(0,0,0,0.15)" : undefined,
              }}
            />
            {kicker}
          </div>
        )}

        <svg
          width={innerW}
          height={innerH}
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          style={{ display: "block", overflow: "visible" }}
          aria-hidden
        >
          <defs>
            <clipPath id={`${uid}-win`}>
              <rect width={VB_W} height={VB_H} rx={14} />
            </clipPath>
            <radialGradient id={`${uid}-glow`}>
              <stop offset="0" stopColor="#d6ecff" stopOpacity={0.6} />
              <stop offset="1" stopColor="#d6ecff" stopOpacity={0} />
            </radialGradient>
          </defs>
          <rect width={VB_W} height={VB_H} rx={14} fill={winFill} stroke={winLine} />

          <g clipPath={`url(#${uid}-win)`}>
            <circle cx={140} cy={124} r={96} fill={disc} />
            <g transform={`translate(0 ${f2(40 * (1 - enter))})`}>
              <g transform={`translate(140 262) scale(1 ${f2(breath)}) translate(-140 -262)`}>
                <path
                  d="M54 262 L57 228 C60 201 94 188 140 188 C186 188 220 201 223 228 L226 262 Z"
                  fill={C.sweater}
                />
                <path
                  d="M122 189 Q140 204 158 189"
                  fill="none"
                  stroke="rgba(0,0,0,0.2)"
                  strokeWidth={3}
                  strokeLinecap="round"
                />
              </g>
              <rect x={127} y={156} width={26} height={36} rx={10} fill={C.neck} />

              <g transform={`rotate(${f2(tilt)} 140 172)`}>
                <circle cx={86} cy={124} r={10} fill={C.skinShade} />
                <circle cx={194} cy={124} r={10} fill={C.skinShade} />
                <circle cx={140} cy={118} r={56} fill={C.skin} />
                <path
                  d="M84 124 C78 80 106 54 142 54 C181 54 205 82 197 122 C193 104 185 94 172 86 C158 96 126 98 100 94 C93 102 88 112 84 124 Z"
                  fill={C.hair}
                />
                <path
                  d="M112 66 Q128 59 148 60"
                  fill="none"
                  stroke="rgba(255,255,255,0.18)"
                  strokeWidth={4}
                  strokeLinecap="round"
                />
                <path d={browD(browL)} fill="none" stroke={C.hair} strokeWidth={5} strokeLinecap="round" />
                <path d={browD(browR)} fill="none" stroke={C.hair} strokeWidth={5} strokeLinecap="round" />
                {[118, 162].map((x) => (
                  <g key={x} transform={`translate(${f2(x + gazeX)} ${f2(128 + gazeY)}) scale(1 ${f2(eyeSy)})`}>
                    <ellipse rx={5.6} ry={6.6} fill={C.eye} />
                    <circle cx={1.8} cy={-2.2} r={1.7} fill="#fff" />
                  </g>
                ))}
                <ellipse cx={104} cy={145} rx={9} ry={6} fill={C.blush} opacity={0.32} />
                <ellipse cx={176} cy={145} rx={9} ry={6} fill={C.blush} opacity={0.32} />
                <path
                  d={mouthD(mouth)}
                  fill="none"
                  stroke={C.mouth}
                  strokeWidth={3.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {sweatOp > 0 && sweatSc > 0 && (
                  <g transform={`translate(82 ${f2(80 + sweatY)}) scale(${f2(sweatSc)})`} opacity={f2(sweatOp)}>
                    <path
                      d="M0 -9 C3.5 -3.5 6.5 0 6.5 3.5 A6.5 6.5 0 0 1 -6.5 3.5 C-6.5 0 -3.5 -3.5 0 -9 Z"
                      fill={C.sweat}
                    />
                    <circle cx={-2} cy={2.5} r={1.6} fill="#fff" opacity={0.85} />
                  </g>
                )}
              </g>

              <ellipse
                cx={140}
                cy={184}
                rx={34}
                ry={10}
                fill={`url(#${uid}-glow)`}
                opacity={f2((light ? 0.3 : 0.55) * glow)}
              />
              <path
                d="M72 230 C80 246 98 246 112 236"
                fill="none"
                stroke={C.sleeve}
                strokeWidth={24}
                strokeLinecap="round"
              />
              <path
                d="M208 230 C200 246 182 246 168 236"
                fill="none"
                stroke={C.sleeve}
                strokeWidth={24}
                strokeLinecap="round"
              />
              <g transform={`translate(0 ${f2(phoneY)})`}>
                <rect x={116} y={190} width={48} height={76} rx={10} fill={C.phone} />
                <rect
                  x={116.5}
                  y={190.5}
                  width={47}
                  height={75}
                  rx={9.5}
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                />
                <rect x={123} y={197} width={15} height={19} rx={5} fill={C.lens} />
                <circle cx={130.5} cy={202.5} r={2.8} fill="#121318" />
                <circle cx={130.5} cy={210.5} r={2.8} fill="#121318" />
                <rect x={119} y={189} width={42} height={2} rx={1} fill="#dbeeff" opacity={f2(0.8 * glow)} />
              </g>
              <rect x={101} y={216} width={26} height={32} rx={12} fill={C.skinShade} />
              <rect x={153} y={216} width={26} height={32} rx={12} fill={C.skinShade} />
            </g>
          </g>

          {bubOp > 0 && (
            <g opacity={f2(bubOp)}>
              <circle cx={192} cy={74} r={f2(3.5 * bubIn)} fill="#fff" stroke={bubbleLine} />
              <circle cx={204} cy={63} r={f2(5.5 * bubIn)} fill="#fff" stroke={bubbleLine} />
              <g transform={`translate(${QX} ${QY - 10}) scale(${f2(bubSc)})`}>
                <rect x={-33} y={-18} width={66} height={36} rx={18} fill="#fff" stroke={bubbleLine} />
                {[-16, 0, 16].map((x, i) => (
                  <circle
                    key={x}
                    cx={x}
                    cy={f2(-4 * Math.max(0, Math.sin(ts * 9 - i * 0.9)))}
                    r={4.2}
                    fill={C.dot}
                  />
                ))}
              </g>
            </g>
          )}

          {q > 0 && (
            <>
              {burst < 1 &&
                q > 0.04 &&
                [40, 5, -30].map((deg) => {
                  const a = (deg * Math.PI) / 180;
                  const r0 = 50 + 14 * burst;
                  const r1 = r0 + 12 * (1 - burst);
                  return (
                    <line
                      key={deg}
                      x1={f2(QX + Math.cos(a) * r0)}
                      y1={f2(QY - Math.sin(a) * r0)}
                      x2={f2(QX + Math.cos(a) * r1)}
                      y2={f2(QY - Math.sin(a) * r1)}
                      stroke={acc}
                      strokeWidth={4.5}
                      strokeLinecap="round"
                      opacity={f2(1 - burst)}
                    />
                  );
                })}
              {sat[0] > 0 && (
                <g transform={`translate(196 24) rotate(${f2(-14 - satWig)}) scale(${f2(0.36 * sat[0])})`} opacity={0.8}>
                  <QuestionGlyph draw={1} dot={1} color={acc} />
                </g>
              )}
              {sat[1] > 0 && (
                <g transform={`translate(282 108) rotate(${f2(16 + satWig)}) scale(${f2(0.34 * sat[1])})`} opacity={0.8}>
                  <QuestionGlyph draw={1} dot={1} color={acc} />
                </g>
              )}
              <g transform={`translate(${QX} ${f2(QY + 8 + qBob)}) rotate(${f2(qRot)}) scale(${f2(qScale)})`}>
                <QuestionGlyph draw={qDraw} dot={qDot} color={acc} />
              </g>
            </>
          )}
        </svg>

        {segs.length > 0 && (
          <div
            style={{
              marginTop: 12,
              display: "flex",
              flexWrap: "wrap",
              alignItems: "baseline",
              fontSize: capFont,
              fontWeight: 700,
              lineHeight: 1.35,
              color: ink,
            }}
          >
            {segs.map((seg, i) => {
              const last = i === segs.length - 1;
              const p = last ? tailIn : headIn;
              const sepP = i === segs.length - 2 ? tailIn : 1;
              return (
                <span
                  key={i}
                  style={{
                    display: "inline-block",
                    opacity: p,
                    transform: `translateY(${f2(6 * (1 - p))}px)`,
                    filter: last && p < 0.99 ? `blur(${f2(5 * (1 - p))}px)` : undefined,
                  }}
                >
                  <span style={last ? accentText : undefined}>{seg}</span>
                  {!last && <span style={{ color: faint, margin: "0 6px", opacity: sepP }}>·</span>}
                </span>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export const phonePuzzledDef: EffectDef<PhonePuzzledParams> = {
  id: "phone-puzzled",
  name: "PhonePuzzled",
  description: "看手机渐疑 · 扁平人物低头看手机→···琢磨→冒汗起疑→粗问号描出弹跳",
  tags: ["生长描画"],
  selfPosition: true,
  defaults: {
    theme: "dark",
    position: "left",
    kicker: "想不通",
    caption: "看了半天 · 为什么？",
    times: "0.8|1.7|2.4",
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
        { label: "右侧", value: "right" }, { label: "居中", value: "center" },
      ],
    },
    { key: "kicker", label: "眉标(可空)", type: "text" },
    { key: "caption", label: "底部说明(· 分隔,末段随问号出现,可空)", type: "text" },
    { key: "times", label: "卡点秒:琢磨|起疑|问号", type: "text" },
    { key: "accent", label: "问号强调色", type: "select", options: ACCENT_OPTIONS },
    { key: "full", label: "铺满可用区(全屏讲解;配 focus-card 把人物缩到角落小窗)", type: "toggle" },
    ...OFFSET_CONTROLS,
  ],
  Component: PhonePuzzled,
};
