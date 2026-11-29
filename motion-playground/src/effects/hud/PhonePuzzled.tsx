import { useId } from "react";
import type { EffectDef, EffectProps } from "../types";
import { useCardElapsed, usePlateSpeed } from "./useTimelineTime";
import { useStageGeom } from "../../overlay/StageContext";
import { plateMaxWidth } from "./stageLayout";
import {
  ACCENT_OPTIONS,
  ACCENT_VAR,
  OFFSET_CONTROLS,
  OFFSET_DEFAULTS,
  offsetVars,
  THEME_OPTIONS,
} from "./accent";

export interface PhonePuzzledParams {
  theme: "dark" | "light";
  position: "left" | "right";
  /** 参考节拍总时长(s)，卡片更长时整段分镜等比拉开 */
  beat?: string;
  /** 卡点:琢磨起|起疑|形变问号|结束 */
  times: string;
  accent: string;
  offsetX?: number;
  offsetY?: number;
  __t?: number;
  __start?: number;
  __end?: number;
}

const REF_BEAT = 3.2;
const VB_W = 360;
const VB_H = 520;
const W0 = 300;
const STROKE = 2;
const N = 96;

/** 问号用低饱和莫兰迪，不用荧光强调色 */
const Q_MUTED: Record<string, string> = {
  blue: "#7E93A6",
  alert: "#B98B86",
  orange: "#C0A27C",
  yellow: "#A39A86",
  pink: "#A39098",
};

type Pt = [number, number];

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));

/** 欠阻尼弹簧，dt 秒后趋向 1 */
function springTo1(dt: number, f = 2.4, zeta = 0.78) {
  if (dt <= 0) return 0;
  const w = f * Math.PI * 2;
  const under = 1 - zeta * zeta;
  if (under <= 0.0001) return 1 - Math.exp(-w * dt);
  const wd = w * Math.sqrt(under);
  const e = Math.exp(-zeta * w * dt);
  return 1 - e * (Math.cos(wd * dt) + ((zeta * w) / wd) * Math.sin(wd * dt));
}

/** 形变结束后的一次微小回弹 */
function microBounce(dt: number) {
  if (dt <= 0) return 1;
  return 1 + Math.exp(-dt * 7) * Math.sin(dt * 14) * 0.06;
}

function parsePhaseEnds(raw: string | undefined, fb: number[]) {
  const p = (raw ?? "")
    .split(/\||\//)
    .map((s) => parseFloat(s.trim()))
    .filter(Number.isFinite);
  return fb.map((f, i) => p[i] ?? f);
}

function dist(a: Pt, b: Pt) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function resampleClosed(pts: Pt[], n: number): Pt[] {
  const loop = [...pts, pts[0]];
  const seg: number[] = [];
  let total = 0;
  for (let i = 0; i < loop.length - 1; i++) {
    const d = dist(loop[i], loop[i + 1]);
    seg.push(d);
    total += d;
  }
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    let target = (i / n) * total;
    let acc = 0;
    for (let s = 0; s < seg.length; s++) {
      if (acc + seg[s] >= target || s === seg.length - 1) {
        const t = seg[s] === 0 ? 0 : (target - acc) / seg[s];
        const a = loop[s];
        const b = loop[s + 1];
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        break;
      }
      acc += seg[s];
    }
  }
  return out;
}

function centroid(pts: Pt[]): Pt {
  let x = 0;
  let y = 0;
  for (const p of pts) {
    x += p[0];
    y += p[1];
  }
  return [x / pts.length, y / pts.length];
}

function mapPts(pts: Pt[], fn: (p: Pt) => Pt) {
  return pts.map(fn);
}

function centerPts(pts: Pt[]) {
  const c = centroid(pts);
  return mapPts(pts, (p) => [p[0] - c[0], p[1] - c[1]]);
}

/** 让问号轮廓的点序贴近气泡，避免形变时扭转 */
function bestAlign(src: Pt[], dst: Pt[]) {
  const bases = [dst, [...dst].reverse()];
  let best = dst;
  let bestCost = Infinity;
  for (const base of bases) {
    for (let shift = 0; shift < base.length; shift++) {
      let cost = 0;
      for (let i = 0; i < base.length; i += 2) {
        const p = base[(i + shift) % base.length];
        cost += (src[i][0] - p[0]) ** 2 + (src[i][1] - p[1]) ** 2;
      }
      if (cost < bestCost) {
        bestCost = cost;
        best = [...base.slice(shift), ...base.slice(0, shift)];
      }
    }
  }
  return best;
}

function roundRectPoints(w: number, h: number, r: number, n: number): Pt[] {
  const hw = w / 2;
  const hh = h / 2;
  const rr = Math.min(r, hw, hh);
  const samples: Pt[] = [];
  const steps = 12;
  const pushArc = (cx: number, cy: number, a0: number, a1: number) => {
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      const a = a0 + (a1 - a0) * t;
      samples.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
  };
  const pushLine = (x0: number, y0: number, x1: number, y1: number) => {
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      samples.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
    }
  };
  pushLine(-hw + rr, -hh, hw - rr, -hh);
  pushArc(hw - rr, -hh + rr, -Math.PI / 2, 0);
  pushLine(hw, -hh + rr, hw, hh - rr);
  pushArc(hw - rr, hh - rr, 0, Math.PI / 2);
  pushLine(hw - rr, hh, -hw + rr, hh);
  pushArc(-hw + rr, hh - rr, Math.PI / 2, Math.PI);
  pushLine(-hw, hh - rr, -hw, -hh + rr);
  pushArc(-hw + rr, -hh + rr, Math.PI, Math.PI * 1.5);
  return resampleClosed(samples, n);
}

function polar(r: number, deg: number): Pt {
  const a = (deg * Math.PI) / 180;
  return [Math.cos(a) * r, -Math.sin(a) * r];
}

function arcPts(r: number, deg0: number, deg1: number, steps: number): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i <= steps; i++) pts.push(polar(r, deg0 + ((deg1 - deg0) * i) / steps));
  return pts;
}

/** 半圆端盖，从 a 扫到 b */
function semiCap(a: Pt, b: Pt, steps: number): Pt[] {
  const cx = (a[0] + b[0]) / 2;
  const cy = (a[1] + b[1]) / 2;
  const rad = Math.hypot(a[0] - cx, a[1] - cy);
  const a0 = Math.atan2(a[1] - cy, a[0] - cx);
  const pts: Pt[] = [];
  for (let i = 1; i < steps; i++) {
    const ang = a0 + Math.PI * (i / steps);
    pts.push([cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad]);
  }
  return pts;
}

/** 粗线条问号：外弧 + 竖干 + 内弧，单环偶奇填充留出钩里的孔 */
function questionOutline(): Pt[] {
  const rO = 34;
  const rI = 18;
  const a0 = 200;
  const a1 = -15;
  const outer = arcPts(rO, a0, a1, 32);
  const oEnd = outer[outer.length - 1];
  const iTop = polar(rI, a1);
  const stemO: Pt = [oEnd[0], oEnd[1] + 38];
  const stemI: Pt = [iTop[0], iTop[1] + 38];
  const inner = arcPts(rI, a1, a0, 32);
  return [
    ...outer,
    stemO,
    ...semiCap(stemO, stemI, 8),
    stemI,
    ...inner,
    ...semiCap(inner[inner.length - 1], outer[0], 8),
  ];
}

const BUBBLE_PTS = centerPts(roundRectPoints(118, 76, 26, N));
const QUESTION_PTS = bestAlign(BUBBLE_PTS, centerPts(resampleClosed(questionOutline(), N)));

function ptsToPath(pts: Pt[]) {
  return `${pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(" ")} Z`;
}

function lerpPts(a: Pt[], b: Pt[], t: number) {
  return a.map((p, i) => [p[0] + (b[i][0] - p[0]) * t, p[1] + (b[i][1] - p[1]) * t] as Pt);
}

const BUBBLE_D = ptsToPath(BUBBLE_PTS);
const QUESTION_D = ptsToPath(QUESTION_PTS);
const Q_DOT_Y = Math.max(...QUESTION_PTS.map((p) => p[1])) + 16;

function PhonePuzzled({ params, playToken }: EffectProps<PhonePuzzledParams>) {
  const stageG = useStageGeom();
  const clipId = useId().replace(/:/g, "");
  const { position, accent, times, theme } = params;
  const beatSec = Math.max(1.6, parseFloat(String(params.beat ?? REF_BEAT)) || REF_BEAT);
  const extra = params as PhonePuzzledParams & { scale?: number; __scale?: number };
  const t0 = useCardElapsed(params, playToken);
  const sp = usePlateSpeed();
  const DUR = typeof extra.__end === "number" ? Math.max(0, extra.__end - (extra.__start ?? 0)) : Infinity;
  const t = Math.max(0, Math.min(DUR, t0));
  const ts = t * sp;
  const fin = Number.isFinite(DUR);
  const cardLen = fin ? DUR : beatSec;
  const timeScale = cardLen / beatSec;
  const tt = ts / timeScale;

  const [tThink, tDoubt, tMorph] = parsePhaseEnds(times, [0.8, 1.8, 2.6]);
  const paper = theme === "dark" ? "#F6F3EE" : "#FFFFFF";
  const ink = "#6A645E";
  const hair = "#E4DED6";
  const sage = "#E4E8E1";
  const skin = "#FFFdfb";
  const bubbleFill = "#F7F5F2";
  const bubbleLine = "#D0CBC4";
  const ripple = "#C3BEB6";
  const qColor = Q_MUTED[accent] ?? ink;

  const sc = (Number(extra.scale) || 1) * (Number(extra.__scale) || 1);
  const W = Math.round(Math.min(W0, Math.max(220, plateMaxWidth(stageG, position, sc, params.offsetX ?? 0))));
  const H = Math.round((W * VB_H) / VB_W);

  const fadeIn = clamp(springTo1(Math.min(ts, 0.4), 3, 0.9), 0, 1);
  const storyEndReal = beatSec * timeScale;
  const fadeOut =
    fin && DUR > storyEndReal + 0.2 ? 1 - clamp((t - (DUR - 0.22 / sp)) / (0.22 / sp), 0, 1) : 1;

  const thinkIn = clamp(springTo1(tt - tThink, 1.6, 0.9), 0, 1);
  const doubtIn = clamp(springTo1(tt - tDoubt, 1.7, 0.88), 0, 1);
  const ripIn = tt < tThink ? 0 : thinkIn;
  const ripOut = tt < tDoubt ? 0 : doubtIn;
  const ripOp = tt < tThink ? 0 : tt < tDoubt ? ripIn : ripIn * (1 - ripOut);
  const ripRise = tt < tThink ? 0 : clamp(springTo1(tt - tThink, 0.55, 0.96), 0, 1) * 16;

  const headTilt = Math.sin(tt * 0.85) * 0.45 + (tt < tThink ? 0 : thinkIn * 3.1);
  const eyePlay = tt < tThink || tt >= tDoubt ? 0 : Math.sin((tt - tThink) * 6.2) * thinkIn * (1 - clamp(springTo1(tt - (tDoubt - 0.28), 2.4, 0.9), 0, 1));
  const brow = tt < tDoubt ? 0 : doubtIn;

  const morphK = clamp(springTo1(tt - tMorph, 2.4, 0.78), 0, 1);
  const morphD = ptsToPath(lerpPts(BUBBLE_PTS, QUESTION_PTS, morphK));
  const settled = tt >= tMorph + 0.32 && morphK > 0.97;
  const bounceDt = settled ? tt - (tMorph + 0.32) : 0;
  const bounce = microBounce(bounceDt);
  const qOn = settled ? 1 : 0;

  const screenOp = 0.9 + 0.1 * (0.5 + 0.5 * Math.sin(tt * 4.8));

  const mouthY = 268 - thinkIn * 3 + doubtIn * 2;
  const mouthOpen = doubtIn;

  return (
    <div
      className={`hud pzld hud-anchor hud-anchor--${position} is-in`}
      style={{ ["--hud-acc" as string]: ACCENT_VAR[accent] ?? ACCENT_VAR.yellow, ...offsetVars(params), opacity: 1 }}
    >
      <div
        data-fx-role="group"
        style={{
          width: W,
          height: H,
          borderRadius: 18,
          background: paper,
          overflow: "hidden",
          opacity: fadeIn * fadeOut,
        }}
      >
        <svg width={W} height={H} viewBox={`0 0 ${VB_W} ${VB_H}`} style={{ display: "block" }} aria-hidden>
          <rect width={VB_W} height={VB_H} fill={paper} />

          {/* 图层1：身体（不动） */}
          <g data-fx-role="character" fill="none" stroke={ink} strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round">
            <path d="M86 372 C98 332 132 314 168 314 C204 314 238 332 252 372 L240 508 L98 508 Z" fill={sage} />
            <path d="M146 292 L148 326 Q168 336 188 326 L190 292" fill={skin} />
            <path d="M104 384 C112 412 122 430 134 422" />
            <path d="M232 384 C224 412 214 430 202 422" />
          </g>

          {/* 图层2：手机，只闪屏幕 */}
          <g data-fx-role="phone" transform="translate(130 328)">
            <rect width="76" height="126" rx="14" fill={paper} stroke={ink} strokeWidth={STROKE} />
            <rect x="28" y="8" width="20" height="4" rx="2" fill={bubbleLine} />
            <g opacity={screenOp}>
              <rect x="8" y="18" width="60" height="94" rx="7" fill="#E8E3DB" />
              <rect x="14" y="28" width="34" height="5" rx="2" fill="#FFFdfb" />
              <rect x="14" y="40" width="46" height="4" rx="2" fill="#FFFdfb" opacity={0.7} />
              <rect x="14" y="50" width="26" height="4" rx="2" fill="#FFFdfb" opacity={0.55} />
              <rect x="14" y="64" width="46" height="28" rx="4" fill="#FFFdfb" opacity={0.45} />
            </g>
          </g>

          {/* 手指搭在手机边缘，属于人物，压在手机之上 */}
          <g data-fx-role="character" fill={skin} stroke={ink} strokeWidth={STROKE} strokeLinejoin="round">
            <rect x="116" y="352" width="16" height="30" rx="8" />
            <rect x="114" y="382" width="16" height="26" rx="8" />
            <rect x="204" y="348" width="16" height="32" rx="8" />
            <rect x="206" y="380" width="16" height="24" rx="8" />
          </g>

          {/* 图层1：头，只做极缓侧倾 */}
          <g data-fx-role="character" transform={`rotate(${headTilt.toFixed(3)} 168 300)`}>
            <ellipse cx="168" cy="228" rx="54" ry="60" fill={skin} stroke={ink} strokeWidth={STROKE} />
            <path d="M118 228 Q108 242 120 256" fill="none" stroke={ink} strokeWidth={STROKE} strokeLinecap="round" />
            <path
              d="M120 210 C118 164 168 148 214 176 C220 188 214 212 206 224 C190 196 142 192 126 218 Z"
              fill={hair}
              stroke={ink}
              strokeWidth={STROKE}
              strokeLinejoin="round"
            />
            <path
              d={`M132 208 Q146 ${202 - brow * 2} ${156 + brow} ${214 + brow * 5}`}
              fill="none"
              stroke={ink}
              strokeWidth={STROKE}
              strokeLinecap="round"
            />
            <path
              d={`M${180 - brow} ${214 + brow * 5} Q190 ${202 - brow * 2} 206 208`}
              fill="none"
              stroke={ink}
              strokeWidth={STROKE}
              strokeLinecap="round"
            />
            <ellipse cx="148" cy="234" rx="6.5" ry="8" fill={paper} stroke={ink} strokeWidth={STROKE} />
            <ellipse cx="188" cy="236" rx="6.5" ry="8" fill={paper} stroke={ink} strokeWidth={STROKE} />
            <circle cx={149 + eyePlay * 1.4} cy={238} r="2.15" fill={ink} />
            <circle cx={189 + eyePlay * 1.4} cy={240} r="2.15" fill={ink} />
            <path d="M166 246 L164 258" fill="none" stroke={ink} strokeWidth={STROKE} strokeLinecap="round" />
            <path
              d={`M150 266 Q168 ${mouthY} 186 266`}
              fill="none"
              stroke={ink}
              strokeWidth={STROKE}
              strokeLinecap="round"
              opacity={1 - mouthOpen * 0.85}
            />
            <ellipse
              cx="168"
              cy="268"
              rx={5 + mouthOpen * 2}
              ry={2.2 + mouthOpen * 2.4}
              fill={ink}
              opacity={mouthOpen}
            />
          </g>

          {/* 气泡原点：头顶偏右 */}
          <g transform="translate(262 104)">
            <defs>
              <clipPath id={clipId}>
                <path d={BUBBLE_D} />
              </clipPath>
            </defs>

            {/* 图层4：泡内波纹 */}
            <g
              data-fx-role="bubble-ripples"
              clipPath={`url(#${clipId})`}
              opacity={ripOp}
              transform={`translate(0 ${(-ripRise).toFixed(2)})`}
              fill="none"
              stroke={ripple}
              strokeWidth={STROKE}
              strokeLinecap="round"
            >
              <path d="M-42 -8 C-22 -18 -4 0 16 -10 C30 -16 42 -4 50 2" />
              <path d="M-46 8 C-20 -2 4 16 28 6 C40 2 48 12 54 16" opacity={0.8} />
              <path d="M-32 22 C-10 12 14 28 36 16" opacity={0.55} />
            </g>

            {/* 图层3：思考泡路径形变为问号 */}
            <g data-fx-role="bubble-shell" opacity={1 - qOn}>
              <path d={morphD} fill={bubbleFill} stroke={bubbleLine} strokeWidth={STROKE} strokeLinejoin="round" fillRule="evenodd" />
              <circle cx="-34" cy="46" r="7" fill={bubbleFill} stroke={bubbleLine} strokeWidth={STROKE} opacity={1 - morphK} />
              <circle cx="-46" cy="58" r="4" fill={bubbleFill} stroke={bubbleLine} strokeWidth={STROKE} opacity={1 - morphK} />
            </g>

            {/* 图层5：问号，形变结束后回弹 */}
            <g data-fx-role="question" opacity={qOn} transform={`scale(${bounce.toFixed(4)})`}>
              <path d={QUESTION_D} fill={paper} stroke={qColor} strokeWidth={STROKE} strokeLinejoin="round" fillRule="evenodd" />
              <circle cx="2" cy={Q_DOT_Y} r="5" fill="none" stroke={qColor} strokeWidth={STROKE + 0.5} />
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
}

export const phonePuzzledDef: EffectDef<PhonePuzzledParams> = {
  id: "phone-puzzled",
  name: "PhonePuzzled",
  description: "轻漫线稿 · 看手机→空泡起波纹→渐疑→泡形变成问号并轻弹",
  tags: ["人物锚定", "矢量分镜"],
  selfPosition: true,
  defaults: {
    theme: "light",
    position: "left",
    beat: "3.2",
    times: "0.8|1.8|2.6|3.2",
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
    { key: "beat", label: "参考节拍时长(s)", type: "text" },
    { key: "times", label: "卡点:琢磨|起疑|形变|结束", type: "text" },
    { key: "accent", label: "问号强调色", type: "select", options: ACCENT_OPTIONS },
    ...OFFSET_CONTROLS,
  ],
  Component: PhonePuzzled,
};
