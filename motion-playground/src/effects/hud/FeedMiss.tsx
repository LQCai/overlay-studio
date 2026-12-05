import { useId } from "react";
import type { EffectDef, EffectProps } from "../types";
import type { PzBaseParams } from "./puzzledKit";
import { ACCENT_OPTIONS, ACCENT_SWATCH, OFFSET_CONTROLS, OFFSET_DEFAULTS, THEME_OPTIONS } from "./accent";
import {
  BROW_L,
  BROW_R,
  MOUTH,
  Burst,
  Person,
  PzPlate,
  XGlyph,
  capSegs,
  clamp01,
  f1,
  inCubic,
  outBack,
  outCubic,
  parseCues,
  pose,
  pzProg,
  springAt,
  usePzClock,
} from "./puzzledKit";

/*
 * 推荐流错配 · PhonePuzzled 族。
 *
 * 旧版是 HTML 拼的一张卡:四个灰格子,其中一个是虚线框加个字体 ✕。字太小、格子太灰,
 * 「推给了不需要的人」这件事完全靠读底部那行字。
 *
 * 这版把它画成一张插画:左边是买家手机里的推荐流,卡片一直往上滑;你的商品带着强调色
 * 落进这条流里(它被推到了这个人面前);右边拿着手机的人先是凑近看,随后皱眉、冒汗、
 * 摇头,你的商品那一格变成虚线空壳并落一枚双层描边的 ✕ —— 推是推到了,人不对。
 */

export interface FeedMissParams extends PzBaseParams {
  /** 你的商品名(落在推荐流里的那一格) */
  product: string;
  /** 卡点秒:进流|滑动|你的商品落位|划掉 */
  times: string;
}

const W0 = 470;
const W_MIN = 320;
const VB_W = 430;
const VB_H = 250;
const CUES = [0.1, 0.6, 2.8, 4.5];

/** 手机与屏幕 */
const PHONE = { x: 16, y: 14, w: 178, h: 222 };
const SCR = { x: 24, y: 24, w: 162, h: 202 };
/** 瀑布流两列 */
const COL_X = [31, 113];
const COL_W = 72;
/** 滑动总距离 */
const SCROLL = 110;
/** 推荐流里的卡片(feed 坐标):c=列,y=顶,h=高 */
const FEED = [
  { c: 0, y: 30, h: 86 },
  { c: 1, y: 30, h: 148 },
  { c: 0, y: 124, h: 104 },
  { c: 1, y: 186, h: 96 },
  { c: 0, y: 236, h: 88 },
  { c: 1, y: 290, h: 90 },
  { c: 0, y: 332, h: 92 },
];
/** 你的商品落在哪一格(盖住同一位置的那张普通卡片) */
const MINE = { x: COL_X[1], y: 186, w: COL_W, h: 96 };
const MINE_CX = MINE.x + MINE.w / 2;
const MINE_CY = MINE.y + MINE.h / 2;

const easeScroll = (p: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(p));

function FeedMiss({ params, playToken }: EffectProps<FeedMissParams>) {
  const uid = useId().replace(/[^\w-]/g, "");
  const { ts, sp, cOut } = usePzClock(params, playToken);
  const [cIn, cScroll, cLand, cX] = parseCues(params.times, CUES, sp);
  const acc = ACCENT_SWATCH[params.accent] ?? ACCENT_SWATCH.yellow;

  const groupIn = outCubic(ts / 0.4);
  const feedIn = outCubic(pzProg(ts, cIn, 0.45));
  const scrollP = easeScroll(pzProg(ts, cScroll, Math.max(0.4, cLand - cScroll - 0.25)));
  const landP = pzProg(ts, cLand, 0.5);
  const landOp = clamp01(landP / 0.16);
  const landSc = 1 + 0.42 * (1 - outBack(landP, 2.2));
  const xT = ts - cX;
  /** 被划掉:整格退成虚线空壳 */
  const ghost = outCubic(pzProg(ts, cX, 0.42));

  /* 右边的人:看流 → 凑近 → 看到你的商品 → 皱眉冒汗摇头 */
  const s1 = springAt(ts - cScroll, 14, 8);
  const s2 = springAt(ts - cLand, 14, 8);
  const s3 = springAt(ts - cX, 13, 6);
  const browL = pose(BROW_L, [s1, s2, s3]);
  const browR = pose(BROW_R, [s1, s2, s3]);
  const mouth = pose(MOUTH, [s1, s2, s3]);
  const shake = xT > 0 ? Math.sin(xT * 11) * 5 * Math.max(0, 1 - xT / 0.9) : 0;
  const sweatT = ts - cX - 0.12;
  const sweat = sweatT <= 0 ? 0 : outCubic(sweatT / 0.18) * (1 - inCubic((sweatT - 1.3) / 0.35));
  const sweatY = sweatT <= 0 ? 0 : outCubic(sweatT / 1.2) * 16;

  const product = String(params.product ?? "").slice(0, 7);
  const segs = capSegs(params.caption, ts, outCubic(pzProg(ts, 0.25, 0.4)), [cX]);

  return (
    <PzPlate
      params={params}
      W0={W0}
      W_MIN={W_MIN}
      vbW={VB_W}
      vbH={VB_H}
      op={groupIn * cOut}
      ty={10 * (1 - groupIn) + 6 * (1 - cOut)}
      growP={outCubic(pzProg(ts, 0.05, 0.95))}
      disc={false}
      segs={segs}
    >
      <defs>
        <clipPath id={`${uid}-scr`}>
          <rect x={SCR.x} y={SCR.y} width={SCR.w} height={SCR.h} rx={13} />
        </clipPath>
      </defs>

      {/* 买家的手机:推荐流界面特写 */}
      <g opacity={feedIn} transform={`translate(0 ${f1(14 * (1 - feedIn))})`}>
        <rect x={PHONE.x} y={PHONE.y} width={PHONE.w} height={PHONE.h} rx={20} fill="#33363F" />
        <rect
          x={PHONE.x + 0.5}
          y={PHONE.y + 0.5}
          width={PHONE.w - 1}
          height={PHONE.h - 1}
          rx={19.5}
          fill="none"
          stroke="rgba(255,255,255,0.16)"
        />
        <rect x={SCR.x} y={SCR.y} width={SCR.w} height={SCR.h} rx={13} fill="#1B1C24" />
        <g clipPath={`url(#${uid}-scr)`}>
          <g transform={`translate(0 ${f1(-SCROLL * scrollP)})`}>
            {FEED.map(({ c, y, h }, i) => (
              <g key={i} transform={`translate(${COL_X[c]} ${y})`}>
                <rect width={COL_W} height={h} rx={8} fill="rgba(255,255,255,0.09)" />
                <rect x={5} y={5} width={COL_W - 10} height={Math.round(h * 0.62)} rx={5} fill="rgba(255,255,255,0.14)" />
                <rect x={5} y={h - 16} width={Math.round(COL_W * 0.58)} height={5} rx={2.5} fill="rgba(255,255,255,0.17)" />
                <rect x={5} y={h - 8} width={Math.round(COL_W * 0.34)} height={4} rx={2} fill="rgba(255,255,255,0.1)" />
              </g>
            ))}

            {/* 你的商品:带着强调色落进这条流里 */}
            {landOp > 0 && (
              <g
                opacity={f1(landOp)}
                transform={`translate(${MINE_CX} ${MINE_CY}) scale(${landSc.toFixed(3)}) translate(${-MINE_CX} ${-MINE_CY})`}
              >
                <g opacity={f1(1 - ghost)}>
                  <rect x={MINE.x} y={MINE.y} width={MINE.w} height={MINE.h} rx={8} fill="#2A2C36" stroke={acc} strokeWidth={2.4} />
                  <rect x={MINE.x + 6} y={MINE.y + 6} width={MINE.w - 12} height={54} rx={6} fill="#CFE3EE" />
                  <path d="M139 204 L159 204 L156 234 L142 234 Z" fill="#8FB8D0" />
                  <rect x={MINE.x + 4} y={MINE.y + 4} width={36} height={19} rx={6} fill={acc} />
                  <text
                    x={MINE.x + 22}
                    y={MINE.y + 17.5}
                    textAnchor="middle"
                    fontFamily='"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif'
                    fontSize={11.5}
                    fontWeight={800}
                    fill="#141418"
                  >
                    你的
                  </text>
                  <text
                    x={MINE_CX}
                    y={MINE.y + 82}
                    textAnchor="middle"
                    fontFamily='"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif'
                    fontSize={11.5}
                    fontWeight={700}
                    fill="rgba(255,255,255,0.86)"
                  >
                    {product}
                  </text>
                </g>
                {/* 被划掉之后:和气泡墙同一套「虚线空壳」 */}
                <g opacity={f1(ghost)}>
                  <rect
                    x={MINE.x}
                    y={MINE.y}
                    width={MINE.w}
                    height={MINE.h}
                    rx={8}
                    fill="rgba(255,255,255,0.035)"
                    stroke="rgba(255,255,255,0.42)"
                    strokeWidth={1.8}
                    strokeDasharray="6 6"
                  />
                  <rect
                    x={MINE.x + 6}
                    y={MINE.y + 6}
                    width={MINE.w - 12}
                    height={58}
                    rx={6}
                    fill="none"
                    stroke="rgba(255,255,255,0.26)"
                    strokeWidth={1.6}
                    strokeDasharray="4 4"
                  />
                  <text
                    x={MINE_CX}
                    y={MINE.y + 82}
                    textAnchor="middle"
                    fontFamily='"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif'
                    fontSize={11.5}
                    fontWeight={700}
                    fill="rgba(255,255,255,0.4)"
                  >
                    {product}
                  </text>
                </g>
              </g>
            )}
          </g>
          {/* 顶部「推荐」栏:固定在屏顶,卡片从它下面滑过去 */}
          <rect x={SCR.x} y={SCR.y} width={SCR.w} height={25} fill="#1B1C24" />
          <text
            x={SCR.x + 13}
            y={SCR.y + 17}
            fontFamily='"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif'
            fontSize={11.5}
            fontWeight={800}
            fill="#FBF7F0"
          >
            推荐
          </text>
          <rect x={SCR.x + 13} y={SCR.y + 20.5} width={23} height={2.5} rx={1.25} fill="#FBF7F0" />
          <rect x={SCR.x + 50} y={SCR.y + 10} width={28} height={5} rx={2.5} fill="rgba(255,255,255,0.16)" />
        </g>
      </g>

      {/* 高潮:推到了不对的人面前 → 那一格落双层描边 ✕ */}
      {xT > 0 && (
        <g transform={`translate(${MINE_CX} ${f1(MINE_CY - SCROLL)}) scale(0.62)`}>
          <Burst x={0} y={0} p={clamp01((xT - 0.04) / 0.38)} color={acc} />
          <XGlyph
            x={0}
            y={Math.sin(Math.max(0, xT - 0.5) * 3.6) * 3}
            rot={-18 * (1 - springAt(xT, 15, 6)) + Math.sin(Math.max(0, xT - 0.5) * 2.4) * 2.5}
            sc={0.5 + 0.5 * outBack(xT / 0.42, 2.2)}
            draw={outCubic(xT / 0.34)}
            color={acc}
          />
        </g>
      )}

      {/* 拿着手机的买家 */}
      <Person
        x={328}
        y={274}
        s={0.96}
        hold="phone"
        hair="#5A3A2A"
        sweater="#7E9179"
        sleeve="#6B7E67"
        tilt={-4 - 2 * s1 + 3 * s2 + shake}
        gx={-5 + 1.5 * s2}
        gy={2 + 2 * s1}
        eyeSy={1 - 0.3 * s3}
        browL={browL}
        browR={browR}
        mouth={mouth}
        sweat={sweat}
        sweatY={sweatY}
      />
    </PzPlate>
  );
}

export const feedMissDef: EffectDef<FeedMissParams> = {
  id: "feed-miss",
  name: "FeedMiss",
  description: "推荐流错配 · 你的商品落进买家推荐流,人却皱眉摇头,那一格退成虚线空壳落 ✕",
  tags: ["生长描画"],
  selfPosition: true,
  defaults: {
    theme: "dark",
    position: "right",
    kicker: "推荐",
    product: "你的商品",
    caption: "推到了 · 人不对",
    times: "0.1|0.6|2.8|4.5",
    accent: "yellow",
    width: 0,
    ...OFFSET_DEFAULTS,
  },
  controls: [
    { key: "theme", label: "底色", type: "select", options: THEME_OPTIONS },
    { key: "position", label: "落位", type: "select", options: [{ label: "左侧", value: "left" }, { label: "右侧", value: "right" }, { label: "居中", value: "center" }] },
    { key: "kicker", label: "眉标(2–4 字,可空)", type: "text" },
    { key: "product", label: "你的商品名(落在推荐流里的那一格)", type: "text" },
    { key: "caption", label: "底部说明(· 分隔,末段随高潮出现)", type: "text" },
    { key: "times", label: "卡点秒:进流|滑动|你的商品落位|划掉", type: "text" },
    { key: "accent", label: "强调色", type: "select", options: ACCENT_OPTIONS },
    { key: "width", label: "目标宽度(px,配 focus-card 展开用;0 = 默认)", type: "range", min: 260, max: 1000, step: 10, unit: "px" },
    { key: "full", label: "铺满可用区(全屏讲解;配 focus-card 把人物缩到角落小窗)", type: "toggle" },
    ...OFFSET_CONTROLS,
  ],
  Component: FeedMiss,
};
