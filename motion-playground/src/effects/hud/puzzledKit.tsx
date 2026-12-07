import type { ReactNode } from "react";
import { useId } from "react";
import { useCardElapsed, usePlateSpeed } from "./useTimelineTime";
import { useStageGeom } from "../../overlay/StageContext";
import type { StageGeom } from "../../overlay/stageGeom";
import { plateMaxWidth } from "./stageLayout";
import { ACCENT_SWATCH, ACCENT_VAR, offsetVars } from "./accent";
import { clamp01, inCubic, lerp, outBack, outCubic, springAt } from "./narrative/kit";

/*
 * PhonePuzzled 族共用件。
 *
 * 这一族卡(phone-puzzled / tag-mismatch / search-miss / bubble-wall / flow-river)
 * 共用同一套语言:
 *   暗底小卡 + 扁平实色插画(不描边) + 双层描边的高潮符号 + 底部两段说明(末段随高潮出现)
 *   + 强调色只给「结果」+ 卡内不加光晕。
 *
 * 插画里的人物是同一副骨架(熊猫帽 + 圆眼镜 + 围巾外套的大头半身),换外套/围巾配色
 * 就是另一个人;道具符合物理(人物举着的手机朝观众那面是背面)。所有画面都是时间 t
 * 的纯函数,不用 CSS transition。
 */

export const PZ_FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
/** 双层描边的打底色:深色粗描在下,强调色细描在上,亮暗底都立得住 */
export const PZ_OUTLINE = "#141418";
export const PZ_PAD = 18;
/** 退场时长(秒) */
export const PZ_OUT = 0.35;

/** 人物用实色块,亮暗底共用一套 */
export const PZC = {
  skin: "#F6CDBB",
  skinShade: "#EDB7A3",
  neck: "#E3A892",
  hair: "#1B1B22",
  /** 外套;袖口暗部沿用 sleeve 这个键(ActionTriple 的手也取它) */
  coat: "#4A3733",
  sleeve: "#3B2B28",
  scarf: "#6E8FA8",
  scarfShade: "#5A7A94",
  hood: "#FFFFFF",
  hoodShade: "#E3ECF3",
  panda: "#1B1E24",
  glasses: "#E9B93C",
  eye: "#1F1D24",
  mouth: "#8A4A44",
  nose: "#E8897F",
  blush: "#F0908A",
  phone: "#262832",
  lens: "#363944",
  sweat: "#A8D8FF",
  dot: "#2A2A33",
};

export const f1 = (v: number) => v.toFixed(1);

/** 这一族卡共有的参数 */
export interface PzBaseParams {
  theme: "dark" | "light";
  position: "left" | "right" | "center";
  /** 眉标,2–4 字,可空 */
  kicker: string;
  /** 底部说明,· 分隔,≤2 段;末段随高潮出现并强调 */
  caption: string;
  accent: string;
  /** 目标宽度(px,默认用组件 W0):配 focus-card 运镜时给一个更大的值,让人物缩进小框后卡片展开 */
  width?: number;
  /**
   * 铺满可用区:忽略 width,按「章节条以下、字幕条以上」的可用高度反推最大宽度并居中,
   * 字号/内边距跟着放大。用于难懂表达的全屏讲解(配 focus-card 把人物缩到角落小窗)。
   */
  full?: boolean;
  offsetX?: number;
  offsetY?: number;
  __t?: number;
  __start?: number;
  __end?: number;
}

/** 卡内时钟:t=已进场秒,ts=按动画速度缩放后的时间,cOut=退场系数 */
export function usePzClock(params: PzBaseParams, playToken: number) {
  const t0 = useCardElapsed(params, playToken);
  const sp = usePlateSpeed();
  const DUR = typeof params.__end === "number" ? Math.max(0, params.__end - (params.__start ?? 0)) : Infinity;
  const t = Math.max(0, Math.min(DUR, t0));
  const ts = t * sp;
  const fin = Number.isFinite(DUR);
  const cOut = fin ? 1 - inCubic((t - (DUR - PZ_OUT / sp)) / (PZ_OUT / sp)) : 1;
  return { t, ts, sp, DUR, fin, cOut };
}

/** 从 s 秒起、持续 d 秒的 0→1 进度 */
export const pzProg = (t: number, s: number, d: number) => (d <= 0 ? (t >= s ? 1 : 0) : clamp01((t - s) / d));

/** 卡点秒:"|" 或 "/" 分隔,缺的位置用 fallback 补,再按动画速度换算 */
export function parseCues(raw: unknown, fallback: number[], sp = 1) {
  const got = String(raw ?? "")
    .split(/\||\//)
    .map((s) => parseFloat(s.trim()))
    .filter(Number.isFinite);
  const out = fallback.map((fb, i) => Math.max(0, got[i] ?? fb) * sp);
  for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + 0.2 * sp);
  return out;
}

/** 说明文字按 · / | 切段 */
export function splitCaption(raw: unknown) {
  return String(raw ?? "")
    .split(/\s*[·•|｜]\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export interface CapSeg {
  text: string;
  p: number;
  last: boolean;
}

/**
 * 说明各段的出现进度:前面的段跟卡头一起进,最后几段各自踩一个卡点。
 * tailCues[0] = 末段的卡点,tailCues[1] = 倒数第二段……没给到的段按 headP。
 */
export function capSegs(caption: unknown, ts: number, headP: number, tailCues: number[] = []): CapSeg[] {
  const segs = splitCaption(caption);
  const n = segs.length;
  return segs.map((text, i) => {
    const fromEnd = n - 1 - i;
    const cue = tailCues[fromEnd];
    const p = cue == null ? headP : outCubic(pzProg(ts, cue, 0.45));
    return { text, p, last: i === n - 1 };
  });
}

/* ── 扁平人物 ── */

export interface PersonProps {
  /** 脚底中心(视窗坐标) */
  x?: number;
  y?: number;
  s?: number;
  tilt?: number;
  gx?: number;
  gy?: number;
  eyeSy?: number;
  browL?: number[];
  browR?: number[];
  mouth?: number[];
  hold?: "phone" | "thermos" | "cup" | "none";
  /** 外套 / 袖口暗部 / 围巾:换配色就是另一个人 */
  coat?: string;
  coatShade?: string;
  scarf?: string;
  scarfShade?: string;
  /** 汗滴缩放(0 = 不画)与下滑距离 */
  sweat?: number;
  sweatY?: number;
  sweatOp?: number;
  phoneY?: number;
  /** 躯干呼吸缩放(1 = 静止) */
  breath?: number;
  /** 整体再缩放(退场用,以脚底为原点) */
  sc?: number;
  op?: number;
}

/** 表情关键帧:平静 → 琢磨 → 起疑 → 问号(落在刘海和镜框之间) */
export const BROW_L: number[][] = [
  [106, 106, 117, 101, 128, 104],
  [106, 100, 117, 93, 128, 98],
  [106, 101, 117, 94, 128, 99],
  [106, 97, 117, 89, 128, 95],
];
export const BROW_R: number[][] = [
  [152, 104, 163, 101, 174, 106],
  [152, 108, 163, 106, 174, 103],
  [152, 109, 163, 107, 174, 104],
  [152, 101, 163, 95, 174, 99],
];
export const MOUTH: number[][] = [
  [130, 151, 135, 156, 140, 156, 145, 156, 150, 151],
  [132, 153, 137, 155, 141, 155, 145, 155, 149, 152],
  [131, 154, 136, 153, 140, 153, 145, 152, 150, 150],
  [128, 154, 134, 148, 140, 153, 146, 158, 152, 152],
];

/** 几个关键帧按弹簧进度依次叠加(弹簧比关键帧多时,多出来的按最后一帧算) */
export function pose(frames: number[][], springs: number[]) {
  let cur = frames[0];
  springs.forEach((p, i) => {
    const next = frames[Math.min(i + 1, frames.length - 1)];
    cur = cur.map((v, j) => lerp(v, next[j], p));
  });
  return cur;
}

const browD = (a: number[]) => `M${f1(a[0])} ${f1(a[1])} Q${f1(a[2])} ${f1(a[3])} ${f1(a[4])} ${f1(a[5])}`;
const mouthD = (a: number[]) =>
  `M${f1(a[0])} ${f1(a[1])} Q${f1(a[2])} ${f1(a[3])} ${f1(a[4])} ${f1(a[5])} Q${f1(a[6])} ${f1(a[7])} ${f1(a[8])} ${f1(a[9])}`;

/** 帽兜左侧的暗部:外弧贴着帽身,内弧半径更大所以鼓得更少,两弧之间就是月牙 */
const HOOD_SHADE = "M84.8 54.8 A78 78 0 0 0 84.8 165.2 A130 130 0 0 1 84.8 54.8 Z";
/** 白帽兜在浅色底上会糊成一片,描一圈极淡的边把轮廓勾出来 */
const HOOD_EDGE = "rgba(27,30,36,0.14)";

export function Person(p: PersonProps) {
  const s = p.s ?? 1;
  const ax = p.x ?? 140;
  const ay = p.y ?? 262;
  const coat = p.coat ?? PZC.coat;
  const coatShade = p.coatShade ?? PZC.sleeve;
  const scarf = p.scarf ?? PZC.scarf;
  const scarfShade = p.scarfShade ?? PZC.scarfShade;
  const tilt = p.tilt ?? 0;
  const gx = p.gx ?? 0;
  const gy = p.gy ?? 0;
  const es = p.eyeSy ?? 1;
  const bl = p.browL ?? BROW_L[0];
  const br = p.browR ?? BROW_R[0];
  const mo = p.mouth ?? MOUTH[0];
  const hold = p.hold ?? "phone";
  const sc = p.sc ?? 1;
  const headTf = `rotate(${f1(tilt)} 140 172)`;
  const hands = (
    <>
      <rect x={101} y={216} width={26} height={32} rx={12} fill={PZC.skinShade} />
      <rect x={153} y={216} width={26} height={32} rx={12} fill={PZC.skinShade} />
    </>
  );
  let prop: ReactNode = null;
  if (hold === "phone") {
    prop = (
      <g transform={`translate(0 ${f1(p.phoneY ?? 0)})`}>
        <rect x={116} y={190} width={48} height={76} rx={10} fill={PZC.phone} />
        <rect x={116.5} y={190.5} width={47} height={75} rx={9.5} fill="none" stroke="rgba(255,255,255,0.12)" />
        <rect x={123} y={197} width={15} height={19} rx={5} fill={PZC.lens} />
        <circle cx={130.5} cy={202.5} r={2.8} fill="#121318" />
        <circle cx={130.5} cy={210.5} r={2.8} fill="#121318" />
      </g>
    );
  } else if (hold === "thermos") {
    prop = (
      <g>
        <rect x={118} y={186} width={44} height={82} rx={12} fill="#9AA7B4" />
        <rect x={122} y={176} width={36} height={14} rx={6} fill="#7C8894" />
        <rect x={118} y={214} width={44} height={9} fill="#7C8894" />
      </g>
    );
  } else if (hold === "cup") {
    prop = (
      <g>
        <path d="M120 196 L160 196 L156 262 L124 262 Z" fill="#CFE3EE" />
        <path d="M122 224 L158 224 L156 262 L124 262 Z" fill="#8FB8D0" />
      </g>
    );
  }
  // 汗滴落在帽兜外侧:浅蓝压在白帽子上看不见
  const sweat = (p.sweat ?? 0) > 0 && (
    <g
      transform={`translate(50 ${f1(88 + (p.sweatY ?? 0))}) scale(${f1(p.sweat ?? 0)})`}
      opacity={p.sweatOp ?? 1}
    >
      <path d="M0 -9 C3.5 -3.5 6.5 0 6.5 3.5 A6.5 6.5 0 0 1 -6.5 3.5 C-6.5 0 -3.5 -3.5 0 -9 Z" fill={PZC.sweat} />
      <circle cx={-2} cy={2.5} r={1.6} fill="#fff" opacity={0.85} />
    </g>
  );
  return (
    <g
      transform={`translate(${f1(ax - 140 * s)} ${f1(ay - 262 * s)}) scale(${f1(s * sc)})`}
      opacity={p.op ?? 1}
    >
      {/* 帽兜后片:耳朵、帽身、熊猫脸 */}
      <g transform={headTf}>
        <circle cx={92} cy={52} r={24} fill={PZC.panda} />
        <circle cx={188} cy={52} r={24} fill={PZC.panda} />
        <ellipse cx={140} cy={110} rx={78} ry={78} fill={PZC.hood} stroke={HOOD_EDGE} strokeWidth={1.4} />
        <path d={HOOD_SHADE} fill={PZC.hoodShade} />
        <ellipse cx={140} cy={128} rx={61} ry={55} fill={PZC.hoodShade} />
        <ellipse cx={106} cy={58} rx={20} ry={14} transform="rotate(-28 106 58)" fill={PZC.panda} />
        <ellipse cx={174} cy={58} rx={20} ry={14} transform="rotate(28 174 58)" fill={PZC.panda} />
        <ellipse cx={140} cy={70} rx={9} ry={6} fill={PZC.panda} />
      </g>

      {/* 躯干:外套 + 围巾,跟着呼吸一起缩放 */}
      <g transform={`translate(140 262) scale(1 ${f1(p.breath ?? 1)}) translate(-140 -262)`}>
        <path d="M54 262 L57 228 C60 201 94 188 140 188 C186 188 220 201 223 228 L226 262 Z" fill={coat} />
        <rect x={127} y={156} width={26} height={36} rx={10} fill={PZC.neck} />
        <path d="M92 184 C92 166 188 166 188 184 C188 202 166 212 140 212 C114 212 92 202 92 184 Z" fill={scarf} />
        <path
          d="M104 188 C118 200 162 200 176 188"
          fill="none"
          stroke={scarfShade}
          strokeWidth={3}
          strokeLinecap="round"
        />
        <path d="M150 198 L184 198 L180 244 L154 244 Z" fill={scarf} />
        <path
          d="M159 234 v9 M167 234 v9 M175 234 v9"
          fill="none"
          stroke={scarfShade}
          strokeWidth={2.4}
          strokeLinecap="round"
        />
      </g>

      {/* 脸:头发、皮肤、刘海、五官、帽球 */}
      <g transform={headTf}>
        <ellipse cx={140} cy={126} rx={57} ry={48} fill={PZC.hair} />
        <ellipse cx={140} cy={131} rx={48} ry={46} fill={PZC.skin} />
        <path
          d="M90 128 C88 96 108 78 140 78 C172 78 192 96 190 128 C188 108 178 94 166 90 C152 86 128 86 114 90 C102 94 92 108 90 128 Z"
          fill={PZC.hair}
        />
        <g fill="none" stroke={PZC.glasses} strokeWidth={3.4} strokeLinecap="round">
          <circle cx={118} cy={131} r={18} />
          <circle cx={162} cy={131} r={18} />
          <path d="M136 128 Q140 125 144 128" />
          <path d="M100 128 L94 125" />
          <path d="M180 128 L186 125" />
        </g>
        <path d={browD(bl)} fill="none" stroke={PZC.hair} strokeWidth={4.6} strokeLinecap="round" />
        <path d={browD(br)} fill="none" stroke={PZC.hair} strokeWidth={4.6} strokeLinecap="round" />
        {[118, 162].map((x) => (
          <g key={x} transform={`translate(${f1(x + gx)} ${f1(128 + gy)}) scale(1 ${f1(es)})`}>
            <ellipse rx={6} ry={7.4} fill={PZC.eye} />
            <circle cx={2} cy={-2.4} r={1.9} fill="#fff" />
          </g>
        ))}
        <ellipse cx={104} cy={152} rx={9} ry={6} fill={PZC.blush} opacity={0.4} />
        <ellipse cx={176} cy={152} rx={9} ry={6} fill={PZC.blush} opacity={0.4} />
        <ellipse cx={140} cy={142} rx={4} ry={3} fill={PZC.nose} />
        <path
          d={mouthD(mo)}
          fill="none"
          stroke={PZC.mouth}
          strokeWidth={3.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M74 150 C70 168 74 184 84 192" fill="none" stroke={HOOD_EDGE} strokeWidth={8.4} strokeLinecap="round" />
        <path d="M74 150 C70 168 74 184 84 192" fill="none" stroke={PZC.hood} strokeWidth={6} strokeLinecap="round" />
        <circle cx={86} cy={198} r={14} fill={PZC.hood} stroke={HOOD_EDGE} strokeWidth={1.4} />
        {sweat}
      </g>

      <path d="M72 230 C80 246 98 246 112 236" fill="none" stroke={coatShade} strokeWidth={24} strokeLinecap="round" />
      <path d="M208 230 C200 246 182 246 168 236" fill="none" stroke={coatShade} strokeWidth={24} strokeLinecap="round" />
      {prop}
      {hold !== "none" && hands}
    </g>
  );
}

/* ── 双层描边的高潮符号 ── */

const Q_D = "M-19 -20 C-19 -40 19 -42 19 -20 C19 -6 2 -4 0 8 L0 13";
const Q_DOT_Y = 33;

/** 问号:描出 + 圆点回弹 */
export function QGlyph({
  x,
  y,
  rot = 0,
  sc = 1,
  draw = 1,
  dot = 1,
  color,
}: {
  x: number;
  y: number;
  rot?: number;
  sc?: number;
  draw?: number;
  dot?: number;
  color: string;
}) {
  const off = f1(1 - draw);
  return (
    <g transform={`translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)}) scale(${sc.toFixed(3)})`}>
      <path
        d={Q_D}
        pathLength={1}
        strokeDasharray="1 1"
        strokeDashoffset={off}
        fill="none"
        stroke={PZ_OUTLINE}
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
          <circle cy={Q_DOT_Y} r={f1(12 * dot)} fill={PZ_OUTLINE} />
          <circle cy={Q_DOT_Y} r={f1(8 * dot)} fill={color} />
        </>
      )}
    </g>
  );
}

/** 打叉:两笔依次描出 */
export function XGlyph({
  x,
  y,
  rot = 0,
  sc = 1,
  draw = 1,
  color,
}: {
  x: number;
  y: number;
  rot?: number;
  sc?: number;
  draw?: number;
  color: string;
}) {
  const d1 = clamp01(draw * 2);
  const d2 = clamp01(draw * 2 - 1);
  const stroke = (d: string, k: number, w: number, c: string) =>
    k > 0 ? (
      <path
        d={d}
        pathLength={1}
        strokeDasharray="1 1"
        strokeDashoffset={f1(1 - k)}
        fill="none"
        stroke={c}
        strokeWidth={w}
        strokeLinecap="round"
      />
    ) : null;
  return (
    <g transform={`translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)}) scale(${sc.toFixed(3)})`}>
      {stroke("M-17 -17 L17 17", d1, 23, PZ_OUTLINE)}
      {stroke("M17 -17 L-17 17", d2, 23, PZ_OUTLINE)}
      {stroke("M-17 -17 L17 17", d1, 15, color)}
      {stroke("M17 -17 L-17 17", d2, 15, color)}
    </g>
  );
}

/** 对勾:和 ✕ / ? 同款双层描边,给「已完成」的动作用 */
export function CheckGlyph({
  x,
  y,
  sc = 1,
  draw = 1,
  color,
}: {
  x: number;
  y: number;
  sc?: number;
  draw?: number;
  color: string;
}) {
  const d = "M-18 2 L-5 15 L19 -13";
  const stroke = (c: string, w: number, k: number) =>
    k > 0 ? (
      <path
        d={d}
        pathLength={1}
        strokeDasharray="1 1"
        strokeDashoffset={f1(1 - k)}
        fill="none"
        stroke={c}
        strokeWidth={w}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ) : null;
  return (
    <g transform={`translate(${f1(x)} ${f1(y)}) scale(${sc.toFixed(3)})`}>
      {stroke(PZ_OUTLINE, 22, clamp01(draw * 1.4))}
      {stroke(color, 13, clamp01(draw * 1.4 - 0.25))}
    </g>
  );
}

/** 高潮符号落点周围的三道迸发短线 */
export function Burst({ x, y, p, color }: { x: number; y: number; p: number; color: string }) {
  if (p <= 0 || p >= 1) return null;
  return (
    <>
      {[40, 5, -30].map((deg) => {
        const a = (deg * Math.PI) / 180;
        const r0 = 50 + 14 * p;
        const r1 = r0 + 12 * (1 - p);
        return (
          <line
            key={deg}
            x1={f1(x + Math.cos(a) * r0)}
            y1={f1(y - Math.sin(a) * r0)}
            x2={f1(x + Math.cos(a) * r1)}
            y2={f1(y - Math.sin(a) * r1)}
            stroke={color}
            strokeWidth={4.5}
            strokeLinecap="round"
            opacity={f1(1 - p)}
          />
        );
      })}
    </>
  );
}

/** 大数字也走双层描边(深色粗描打底) */
export function BigNum({
  x,
  y,
  size,
  color,
  children,
  anchor = "start",
}: {
  x: number;
  y: number;
  size: number;
  color: string;
  children: ReactNode;
  anchor?: "start" | "middle" | "end";
}) {
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      fontFamily={PZ_FONT}
      fontSize={size}
      fontWeight={800}
      fill={color}
      stroke={PZ_OUTLINE}
      strokeWidth={size * 0.14}
      strokeLinejoin="round"
      paintOrder="stroke"
    >
      {children}
    </text>
  );
}

/* ── 同族底板 ── */

/** 铺满模式:上留白 = 章节条下沿 + 呼吸;下留白 = 底部双语字幕区 */
const PZ_FULL_TOP_PAD = 20;
const PZ_FULL_BOTTOM = 150;

/** 内边距跟着卡宽走(18–28px) */
export const pzPad = (W: number) => Math.max(18, Math.min(28, Math.round(W / 45)));

/** 铺满时那条可用带子:上沿、可用高度、垂直中线 */
export function pzFullBand(g: StageGeom, oy: number) {
  const top = g.anchorTop + 48 + PZ_FULL_TOP_PAD;
  const availH = Math.max(240, g.SH - top - PZ_FULL_BOTTOM - 2 * Math.abs(oy));
  return { top, availH, center: top + (g.SH - top - PZ_FULL_BOTTOM) / 2 };
}

export const pzFullTop = (g: StageGeom, oy: number) => Math.round(pzFullBand(g, oy).center);

/**
 * 铺满模式的卡宽:由可用高度反推(插画视窗比例固定,高度才是真正的瓶颈),
 * 再用横向可用宽封顶。字号/内边距跟着宽度走,所以这里要迭代几次收敛。
 */
export function pzFullWidth(
  g: StageGeom,
  vbW: number,
  vbH: number,
  maxW: number,
  hasKicker: boolean,
  hasCap: boolean,
  oy: number,
) {
  const { availH } = pzFullBand(g, oy);
  let W = maxW;
  for (let i = 0; i < 6; i++) {
    const pad = pzPad(W);
    const kickerH = hasKicker ? Math.max(12, Math.min(26, Math.round(W / 48))) + 12 : 0;
    const capH = hasCap ? 12 + Math.round(Math.max(16, Math.min(40, Math.round(W / 34))) * 1.35 * 1.15) : 0;
    const fixed = pad + kickerH + capH + Math.round(pad * 0.9);
    const innerH = Math.max(80, availH - fixed);
    W = Math.min(maxW, Math.round((innerH * vbW) / vbH) + pad * 2);
  }
  return W;
}

export interface PzPlateProps {
  params: PzBaseParams;
  /** 理想宽度与最小宽度 */
  W0: number;
  W_MIN?: number;
  /** 插画视窗(设计稿坐标) */
  vbW: number;
  vbH: number;
  /** 整卡透明度与纵向位移 */
  op: number;
  ty: number;
  /** 眉标出现进度 */
  kickerP?: number;
  segs: CapSeg[];
  /** 宽度展开进度(0→1):focus-card 片段里从默认宽长到 params.width */
  growP?: number;
  /** 视窗里那枚居中圆盘:多格/多主体的构图关掉,自己画 */
  disc?: boolean;
  children: ReactNode;
}

/** 暗底小卡:眉标 + 圆角插画视窗 + 底部说明 */
export function PzPlate({
  params,
  W0,
  W_MIN = 260,
  vbW,
  vbH,
  op,
  ty,
  kickerP = 1,
  segs,
  growP = 1,
  disc: showDisc = true,
  children,
}: PzPlateProps) {
  const stageG = useStageGeom();
  const uid = useId().replace(/[^\w-]/g, "");
  const full = params.full === true;
  // 铺满模式强制居中:左右锚点会被人脸线夹住,只有居中才拿得到整幅可用宽
  const position = full ? "center" : params.position;
  const accent = params.accent;
  const theme = params.theme;
  const extra = params as PzBaseParams & { scale?: number; __scale?: number };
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
  const kicker = String(params.kicker ?? "").trim();

  const sc = (Number(extra.scale) || 1) * (Number(extra.__scale) || 1);
  const maxW = plateMaxWidth(stageG, position, sc, params.offsetX ?? 0);
  const baseW = Math.min(W0, Math.max(W_MIN, maxW));
  const oy = Number(params.offsetY) || 0;
  const targetW = full
    ? pzFullWidth(stageG, vbW, vbH, Math.max(W_MIN, maxW), !!kicker, segs.length > 0, oy)
    : Math.min(Math.round(Number(params.width) || W0), Math.max(W_MIN, maxW));
  const grow = typeof growP === "number" ? clamp01(growP) : 1;
  const W = Math.round(baseW + (targetW - baseW) * grow);
  // 铺满时内边距跟着放大,不然 1100px 的卡还留着 18px 的窄边,像被放大的小卡
  const pad = full ? pzPad(W) : PZ_PAD;
  const innerW = W - pad * 2;
  const innerH = Math.round((innerW * vbH) / vbW);
  // 宽卡(配 focus-card 运镜展开时)的说明跟着长大,不然 780px 卡上还是 16px 小字
  const capFont = Math.max(16, Math.min(full ? 40 : 22, Math.round(W / 34)));
  const kickerFont = Math.max(12, Math.min(full ? 26 : 16, Math.round(W / 48)));
  // 铺满:垂直方向在「章节条以下、字幕条以上」这条带子里居中,而不是整幅画面居中
  const fullTop = full ? pzFullTop(stageG, oy) : undefined;

  const accentText = light
    ? { color: ink, background: `linear-gradient(transparent 58%, ${acc}8C 58%)`, padding: "0 2px" }
    : { color: acc };

  return (
    <div
      className={`hud pz hud-anchor hud-anchor--${position} is-in`}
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
          fontFamily: PZ_FONT,
          background: plate,
          boxShadow: light
            ? "0 16px 40px rgba(0,0,0,0.1), inset 0 0 0 1px rgba(0,0,0,0.05)"
            : "0 22px 50px rgba(0,0,0,0.35), inset 0 0 0 1px rgba(255,255,255,0.08)",
          opacity: op,
          transform: `translateY(${f1(ty)}px)`,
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
              opacity: kickerP,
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
          viewBox={`0 0 ${vbW} ${vbH}`}
          style={{ display: "block", overflow: "visible" }}
          aria-hidden
        >
          <defs>
            <clipPath id={`${uid}-win`}>
              <rect width={vbW} height={vbH} rx={14} />
            </clipPath>
          </defs>
          <rect width={vbW} height={vbH} rx={14} fill={winFill} stroke={winLine} />
          <g clipPath={`url(#${uid}-win)`}>
            {showDisc && (
              <circle cx={vbW / 2} cy={vbH * 0.5} r={Math.min(vbW, vbH) * 0.38} fill={disc} />
            )}
            {children}
          </g>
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
            {segs.map((seg, i) => (
              <span
                key={i}
                style={{
                  display: "inline-block",
                  opacity: seg.p,
                  transform: `translateY(${f1(6 * (1 - seg.p))}px)`,
                  filter: seg.last && seg.p < 0.99 ? `blur(${f1(5 * (1 - seg.p))}px)` : undefined,
                }}
              >
                <span style={seg.last ? accentText : undefined}>{seg.text}</span>
                {!seg.last && <span style={{ color: faint, margin: "0 6px", opacity: seg.p }}>·</span>}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export { clamp01, inCubic, lerp, outBack, outCubic, springAt };
