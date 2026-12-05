import { useId } from "react";
import type { EffectDef, EffectProps } from "../types";
import type { PzBaseParams } from "./puzzledKit";
import { ACCENT_OPTIONS, OFFSET_CONTROLS, OFFSET_DEFAULTS, THEME_OPTIONS } from "./accent";
import {
  Burst,
  PzPlate,
  PZC,
  XGlyph,
  capSegs,
  f1,
  parseCues,
  usePzClock,
  pzProg,
  clamp01,
  outBack,
  outCubic,
  springAt,
} from "./puzzledKit";

/*
 * 搜索触达失败 · PhonePuzzled 族。
 *
 * 旧版是一张「真实感」的结果列表:列表滚到第 99+ 页,底部一条虚线框写「商品A未出现」。
 * 问题是「没出现」这件事要靠读文字才知道,画面本身只是列表在滚。
 *
 * 这版把它画成一张插画:左边一部手机,搜索栏里是搜索词,结果一条条往下滚;
 * 右边一直空着一个虚线位置,写着你的商品 —— 它始终没被填上。翻到 99+ 页时,
 * 页码角标转黄,空位上落一枚双层描边的 ✕。观众看到的是「那个位置一直是空的」。
 */

export interface SearchMissParams extends PzBaseParams {
  /** 搜索词 */
  query: string;
  /** 你的商品名(虚线空位上的字) */
  mine: string;
  /** 翻页终点,如 99+ */
  pageMax: string;
  /** 卡点秒:搜索栏|输入词|开始翻|翻到深页|强调 */
  times: string;
}

const VB_W = 364;
const VB_H = 250;
const W0 = 480;
const CUES = [0.08, 0.4, 1.0, 3.2, 3.8];

/** 列表:一屏 5 条,共 12 条,行距 34 */
const ROWS = 12;
const VIS = 5;
const PITCH = 34;
const ROW_Y0 = 70;

const easeScroll = (p: number) => {
  const x = clamp01(p);
  return 0.5 - 0.5 * Math.cos(Math.PI * x);
};

function SearchMiss({ params, playToken }: EffectProps<SearchMissParams>) {
  const uid = useId().replace(/[^\w-]/g, "");
  const { ts, sp, cOut } = usePzClock(params, playToken);
  const [cBar, cQuery, cScroll0, cScroll1, cMiss] = parseCues(params.times, CUES, sp);
  const acc = "#ffe600";

  const groupIn = outCubic(ts / 0.4);
  const barIn = outCubic(pzProg(ts, cBar, 0.4));
  const qP = pzProg(ts, cQuery, 0.5);
  const query = String(params.query ?? "");
  const typed = query.slice(0, Math.ceil(query.length * qP));
  const scrollP = ts >= cScroll1 ? 1 : easeScroll(pzProg(ts, cScroll0, Math.max(0.2, cScroll1 - cScroll0)));
  const scrollY = scrollP * (ROWS - VIS) * PITCH;
  const deep = scrollP >= 0.98;
  const xT = ts - cMiss;

  const pageCap = parseInt(String(params.pageMax ?? "99").replace(/\D/g, ""), 10) || 99;
  const pageLabel = deep
    ? String(params.pageMax ?? "99+")
    : String(Math.max(1, Math.round(1 + scrollP * (pageCap - 1))));

  const segs = capSegs(params.caption, ts, outCubic(pzProg(ts, 0.25, 0.4)), [cMiss, cScroll1]);

  return (
    <PzPlate
      params={params}
      W0={W0}
      W_MIN={300}
      vbW={VB_W}
      vbH={VB_H}
      op={groupIn * cOut}
      ty={10 * (1 - groupIn) + 6 * (1 - cOut)}
      segs={segs}
      growP={outCubic(pzProg(ts, 0.05, 0.95))}
    >
      <defs>
        <clipPath id={`${uid}-list`}>
          <rect x={46} y={64} width={116} height={158} rx={10} />
        </clipPath>
      </defs>

      {/* 手机:界面特写,正面朝观众 */}
      <g transform={`translate(0 ${f1(12 * (1 - barIn))})`} opacity={barIn}>
        <rect x={36} y={12} width={136} height={226} rx={20} fill={PZC.phone} />
        <rect x={36.5} y={12.5} width={135} height={225} rx={19.5} fill="none" stroke="rgba(255,255,255,0.12)" />
        <rect x={44} y={24} width={120} height={202} rx={13} fill="#17181E" />
        <rect x={52} y={34} width={104} height={24} rx={12} fill="rgba(255,255,255,0.1)" />
        <circle cx={66} cy={46} r={5} fill="none" stroke="#FBF7F0" strokeWidth={1.6} />
        <path d="M70 50 l4 4" stroke="#FBF7F0" strokeWidth={1.6} strokeLinecap="round" />
        <text x={78} y={50} fontSize={11} fontWeight={700} fill="#FBF7F0">
          {typed}
        </text>
        <g clipPath={`url(#${uid}-list)`}>
          {Array.from({ length: ROWS }, (_, i) => (
            <g key={i} transform={`translate(56 ${f1(ROW_Y0 + i * PITCH - scrollY)})`}>
              <rect width={22} height={22} rx={6} fill="rgba(255,255,255,0.13)" />
              <rect x={30} y={3} width={i % 2 ? 52 : 60} height={5} rx={2.5} fill="rgba(255,255,255,0.3)" />
              <rect x={30} y={13} width={i % 3 ? 34 : 40} height={5} rx={2.5} fill="rgba(255,255,255,0.16)" />
            </g>
          ))}
        </g>
      </g>

      {/* 翻页方向提示:只在滚的时候出现 */}
      {scrollP > 0.02 && scrollP < 0.99 && (
        <g opacity={0.55}>
          <path d="M150 74 v96" stroke="#FBF7F0" strokeWidth={2} strokeDasharray="4 7" strokeLinecap="round" />
          <path
            d="M145 164 l5 9 l5 -9"
            stroke="#FBF7F0"
            strokeWidth={2}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* 你的商品:一个一直空着的位置 */}
      <g transform="translate(206 92)" opacity={barIn}>
        <rect
          width={132}
          height={100}
          rx={14}
          fill="none"
          stroke="rgba(255,255,255,0.3)"
          strokeWidth={1.8}
          strokeDasharray="6 6"
        />
        <path
          d="M54 30 L78 30 L74 66 L58 66 Z"
          fill="none"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth={1.8}
          strokeDasharray="4 4"
        />
        <text x={66} y={86} textAnchor="middle" fontSize={11.5} fontWeight={700} fill="rgba(255,255,255,0.45)">
          {params.mine}
        </text>
      </g>

      {/* 页码角标:翻到深页才转强调色 */}
      <g transform="translate(262 22)" opacity={barIn}>
        <rect
          width={76}
          height={26}
          rx={8}
          fill={deep ? `${acc}1F` : "none"}
          stroke={deep ? acc : "rgba(255,255,255,0.35)"}
          strokeWidth={deep ? 1.6 : 1}
        />
        <text
          x={38}
          y={17.5}
          textAnchor="middle"
          fontSize={12}
          fontWeight={800}
          fill={deep ? acc : "rgba(255,255,255,0.55)"}
        >
          {deep ? `${pageLabel} 页` : `第 ${pageLabel} 页`}
        </text>
      </g>

      {/* 高潮:翻到 99+ 页仍无己方 → 空位上落双层描边 ✕ */}
      {xT > 0 && (
        <>
          <Burst x={272} y={132} p={clamp01((xT - 0.04) / 0.38)} color={acc} />
          <XGlyph
            x={272}
            y={132 + Math.sin(Math.max(0, xT - 0.5) * 3.6) * 2.2}
            rot={-18 * (1 - springAt(xT, 15, 6)) + Math.sin(Math.max(0, xT - 0.5) * 2.4) * 2.5}
            sc={0.5 + 0.5 * outBack(xT / 0.42, 2.2)}
            draw={outCubic(xT / 0.34)}
            color={acc}
          />
        </>
      )}
    </PzPlate>
  );
}

export const searchMissDef: EffectDef<SearchMissParams> = {
  id: "search-miss",
  name: "SearchMiss",
  description: "搜索触达失败 · 手机界面特写:结果滚到 99+ 页,你的商品那个位置一直是空的,最后落 ✕",
  tags: ["滚动计数", "生长描画"],
  selfPosition: true,
  defaults: {
    theme: "dark",
    position: "left",
    kicker: "搜索",
    query: "商品A",
    mine: "你的商品A",
    pageMax: "99+",
    caption: "搜不到 · 怎么办",
    times: "0.08|0.4|1.0|3.2|3.8",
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
    { key: "query", label: "搜索词", type: "text" },
    { key: "mine", label: "你的商品名(空位上的字)", type: "text" },
    { key: "pageMax", label: "翻页终点(如 99+)", type: "text" },
    { key: "caption", label: "底部说明(· 分隔,末段随高潮出现)", type: "text" },
    { key: "times", label: "卡点秒:搜索栏|输入词|开始翻|翻到深页|强调", type: "text" },
    { key: "accent", label: "强调色", type: "select", options: ACCENT_OPTIONS },
    { key: "width", label: "目标宽度(px,配 focus-card 展开用;0 = 默认)", type: "range", min: 260, max: 1000, step: 10, unit: "px" },
    { key: "full", label: "铺满可用区(全屏讲解;配 focus-card 把人物缩到角落小窗)", type: "toggle" },
    ...OFFSET_CONTROLS,
  ],
  Component: SearchMiss,
};
