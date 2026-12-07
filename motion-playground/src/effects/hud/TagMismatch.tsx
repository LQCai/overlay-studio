import type { EffectDef, EffectProps } from "../types";
import type { PzBaseParams } from "./puzzledKit";
import {
  ACCENT_OPTIONS,
  OFFSET_CONTROLS,
  OFFSET_DEFAULTS,
  THEME_OPTIONS,
} from "./accent";
import {
  Burst,
  PzPlate,
  Person,
  QGlyph,
  XGlyph,
  capSegs,
  f1,
  parseCues,
  usePzClock,
  pzProg,
  BROW_L,
  BROW_R,
  MOUTH,
  pose,
  clamp01,
  inCubic,
  outBack,
  outCubic,
  springAt,
} from "./puzzledKit";

/*
 * 标签错配 · PhonePuzzled 族。
 *
 * 旧版是「上排商品标签 / 下排人群标签 + 错位连线 + 打叉」:标签是抽象的胶囊,连线断没断
 * 要盯着看,「谁被错推、谁看不到」这件事在画面里并不存在。
 *
 * 这版把它画成一张插画:中间一只玻璃杯,被贴上一张黄色「保温杯」标签;左边是想买保温杯的
 * 人(手里拎着保温杯),右边是需要玻璃杯的人(手里拿着玻璃杯)。一拍一个信号 ——
 * 贴错标签 → 左边的人凑近起疑 → 头顶落双层描边的 ✕ → 他缩放收掉 → 右边的人被一道虚线帘子
 * 挡住,头顶落双层描边的 ?。观众看到的是两个人,不是两排胶囊。
 */

export interface TagMismatchParams extends PzBaseParams {
  /** 贴在商品上的错标签 */
  product: string;
  /** 左侧人物头顶的小标签 */
  productLabel: string;
  /** 右侧人物头顶的小标签 */
  crowdLabel: string;
  /** 卡点秒:上场|贴标签|凑近|打叉|设问 */
  times: string;
}

const VB_W = 404;
const VB_H = 240;
const W0 = 520;
const CUES = [0.15, 0.9, 1.8, 2.6, 3.6];

/** 人物落位(视窗坐标) */
const LX = 84;
const RX = 328;
const FOOT = 240;
const PS = 0.56;
/** 高潮符号落点:压在头顶上方的空位,不遮脸 */
const X_POS = { x: 96, y: 80 };
const Q_POS = { x: 356, y: 78 };
/** 高潮符号缩放:帽兜比原来的头大一圈,符号收一点才不压到脸上 */
const GLYPH = 0.8;

function Chip({ x, y, text, sc = 1 }: { x: number; y: number; text: string; sc?: number }) {
  if (!text) return null;
  const w = 22 + text.length * 12.5;
  return (
    <g transform={`translate(${f1(x)} ${f1(y)}) scale(${sc.toFixed(3)})`}>
      <rect width={w} height={22} rx={11} fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.16)" />
      <text x={w / 2} y={15.5} textAnchor="middle" fontSize={11.5} fontWeight={700} fill="#FBF7F0">
        {text}
      </text>
    </g>
  );
}

function TagMismatch({ params, playToken }: EffectProps<TagMismatchParams>) {
  const { ts, sp, cOut } = usePzClock(params, playToken);
  const [cIn, cTag, cLean, cX, cQ] = parseCues(params.times, CUES, sp);
  const acc = "#ffe600";

  const groupIn = outCubic(ts / 0.4);
  const enter = springAt(ts - cIn, 15, 8.5);
  const tagP = pzProg(ts, cTag, 0.36);
  const tagIn = outBack(tagP, 2.2);
  const s1 = springAt(ts - cLean, 14, 8);
  const xT = ts - cX;
  const leftOut = 1 - inCubic(pzProg(ts, cX + 0.45, 0.35));
  const qT = ts - cQ - 0.12;
  const veilP = outCubic(pzProg(ts, cQ, 0.45));
  const qS = springAt(qT, 14, 8);

  const leftBrowL = pose(BROW_L, [s1, s1]);
  const leftBrowR = pose(BROW_R, [s1, s1]);
  const leftMouth = pose(MOUTH, [s1, s1]);
  const rightBrowL = pose(BROW_L, [0, 0, 0, qS]);
  const rightBrowR = pose(BROW_R, [0, 0, 0, qS]);
  const rightMouth = pose(MOUTH, [0, 0, 0, qS]);

  const segs = capSegs(params.caption, ts, outCubic(pzProg(ts, 0.25, 0.4)), [cQ, cX]);

  return (
    <PzPlate
      params={params}
      W0={W0}
      W_MIN={320}
      vbW={VB_W}
      vbH={VB_H}
      op={groupIn * cOut}
      ty={10 * (1 - groupIn) + 6 * (1 - cOut)}
      segs={segs}
      growP={outCubic(pzProg(ts, 0.05, 0.95))}
    >
      {/* 左:想买保温杯的人 —— 打叉后缩放收掉(不做半透明淡出) */}
      {leftOut > 0.01 && (
        <g opacity={clamp01(leftOut * 1.4)}>
          <Person
            x={LX}
            y={FOOT}
            s={PS}
            sc={leftOut}
            hold="thermos"
            tilt={4 - 11 * s1}
            gx={3 + 3 * s1}
            gy={2 + 3 * s1}
            eyeSy={1 - 0.38 * s1}
            browL={leftBrowL}
            browR={leftBrowR}
            mouth={leftMouth}
            sweat={clamp01((ts - cLean) / 0.15) * (1 - inCubic(pzProg(ts, cLean + 1.3, 0.35)))}
            sweatY={outCubic(pzProg(ts, cLean, 1.2)) * 16}
          />
          <Chip x={22} y={12} text={params.productLabel} sc={leftOut} />
        </g>
      )}

      {/* 右:需要玻璃杯的人 —— 设问时被虚线帘子挡住 */}
      <Person
        x={RX}
        y={FOOT}
        s={PS}
        hold="cup"
        coat="#3E4A5E"
        coatShade="#313C4E"
        scarf="#C8795E"
        scarfShade="#B0654C"
        tilt={8 * qS}
        gx={-4}
        gy={-4 * qS}
        browL={rightBrowL}
        browR={rightBrowR}
        mouth={rightMouth}
      />
      {veilP > 0 && (
        <rect
          x={272}
          y={64}
          width={118}
          height={176 * veilP}
          rx={12}
          fill="rgba(12,12,16,0.66)"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth={1.6}
          strokeDasharray="6 6"
        />
      )}
      <Chip x={288} y={12} text={params.crowdLabel} />

      {/* 商品:一只玻璃杯 */}
      <g transform={`translate(0 ${f1(16 * (1 - enter))})`} opacity={clamp01(enter * 1.5)}>
        <path d="M180 118 L224 118 L218 198 L186 198 Z" fill="#CFE3EE" />
        <path d="M183 152 L221 152 L218 198 L186 198 Z" fill="#8FB8D0" />
        <rect x={177} y={112} width={50} height={9} rx={4.5} fill="#E6F1F7" />
        <rect x={190} y={128} width={5} height={56} rx={2.5} fill="#fff" opacity={0.5} />
      </g>

      {/* 贴错的标签:从大到小「啪」地贴上去 */}
      {tagP > 0 && (
        <g
          transform={`translate(212 96) rotate(${f1(-16 + 8 * tagIn)}) scale(${(1.7 - 0.7 * tagIn).toFixed(3)})`}
          opacity={clamp01(tagP * 3)}
        >
          <path d="M0 13 L-16 26" stroke="rgba(255,255,255,0.35)" strokeWidth={1.6} fill="none" />
          <rect width={76} height={26} rx={6} fill={acc} />
          <circle cx={9} cy={13} r={2.6} fill="#141418" />
          <text x={44} y={18} textAnchor="middle" fontSize={13} fontWeight={800} fill="#141418">
            {params.product}
          </text>
        </g>
      )}

      {/* 高潮一:不符合需求 → 双层描边 ✕;左侧人物退场时一起缩放收掉 */}
      {xT > 0 && leftOut > 0.01 && (
        <>
          <Burst x={X_POS.x} y={X_POS.y} p={clamp01((xT - 0.04) / 0.38)} color={acc} />
          <XGlyph
            x={X_POS.x}
            y={X_POS.y + Math.sin(Math.max(0, xT - 0.5) * 3.6) * 2.2}
            rot={-18 * (1 - springAt(xT, 15, 6)) + Math.sin(Math.max(0, xT - 0.5) * 2.4) * 2.5}
            sc={(0.5 + 0.5 * outBack(xT / 0.42, 2.2)) * leftOut * GLYPH}
            draw={outCubic(xT / 0.34)}
            color={acc}
          />
        </>
      )}

      {/* 高潮二:需要的看不到 → 双层描边 ? */}
      {qT > 0 && (
        <>
          <Burst x={Q_POS.x} y={Q_POS.y} p={clamp01((qT - 0.04) / 0.38)} color={acc} />
          <QGlyph
            x={Q_POS.x}
            y={Q_POS.y + Math.sin(Math.max(0, qT - 0.5) * 3.6) * 2.2}
            rot={-18 * (1 - springAt(qT, 15, 6)) + Math.sin(Math.max(0, qT - 0.5) * 2.4) * 2.5}
            sc={(0.5 + 0.5 * outBack(qT / 0.42, 2.2)) * GLYPH}
            draw={outCubic(qT / 0.34)}
            dot={qT <= 0.24 ? 0 : outBack((qT - 0.24) / 0.3, 2.6)}
            color={acc}
          />
        </>
      )}
    </PzPlate>
  );
}

export const tagMismatchDef: EffectDef<TagMismatchParams> = {
  id: "tag-mismatch",
  name: "TagMismatch",
  description:
    "标签错配 · 扁平插画:玻璃杯被贴上错标签,想买保温杯的人头顶落 ✕,需要玻璃杯的人被帘子挡住落 ?(片头「乱了怎么办」)",
  tags: ["生长描画", "对撞并置"],
  selfPosition: true,
  defaults: {
    theme: "dark",
    position: "left",
    kicker: "人群乱",
    product: "错标签",
    productLabel: "想买的人",
    crowdLabel: "需要的人",
    caption: "对不上 · 怎么办",
    times: "0.15|0.9|1.8|2.6|3.6",
    accent: "yellow",
    width: 0,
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
    { key: "kicker", label: "眉标(2–4 字,可空)", type: "text" },
    { key: "product", label: "贴错的标签文字", type: "text" },
    { key: "productLabel", label: "左侧人物小标签", type: "text" },
    { key: "crowdLabel", label: "右侧人物小标签", type: "text" },
    { key: "caption", label: "底部说明(· 分隔,末段随高潮出现)", type: "text" },
    { key: "times", label: "卡点秒:上场|贴标签|凑近|打叉|设问", type: "text" },
    { key: "accent", label: "强调色", type: "select", options: ACCENT_OPTIONS },
    { key: "width", label: "目标宽度(px,配 focus-card 展开用;0 = 默认)", type: "range", min: 260, max: 1000, step: 10, unit: "px" },
    { key: "full", label: "铺满可用区(全屏讲解;配 focus-card 把人物缩到角落小窗)", type: "toggle" },
    ...OFFSET_CONTROLS,
  ],
  Component: TagMismatch,
};
