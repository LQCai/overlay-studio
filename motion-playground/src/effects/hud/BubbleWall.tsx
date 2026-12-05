import type { EffectDef, EffectProps } from "../types";
import type { PzBaseParams } from "./puzzledKit";
import { ACCENT_OPTIONS, OFFSET_CONTROLS, OFFSET_DEFAULTS, THEME_OPTIONS } from "./accent";
import {
  BigNum,
  BROW_L,
  BROW_R,
  MOUTH,
  Person,
  PzPlate,
  capSegs,
  f1,
  pose,
  usePzClock,
  pzProg,
  clamp01,
  inCubic,
  outBack,
  outCubic,
  springAt,
} from "./puzzledKit";

/*
 * 咨询气泡墙 · PhonePuzzled 族(小卡版)。
 *
 * 画板版是「气泡墙占满主画面 + 84px 大计数」;这版回到族里的小卡尺寸,把同一件事
 * 交给同一副扁平人物:他低头看手机,右边一列聊天气泡逐个变成虚线空壳,左上角的计数
 * 硬跳到 0 —— 归零那一下数字转强调色并走双层描边,人物同时皱眉冒汗。
 *
 * 熄灭不是打叉,是「变成虚线空壳」:留下「这里曾经有人问」的痕迹。
 * 画面是 t 的纯函数(导出用虚拟时间),不使用 CSS transition。
 */

export interface BubbleWallParams extends PzBaseParams {
  /** 气泡文案,| 分隔(2–5 枚) */
  msgs: string;
  /** 各气泡熄灭时刻,| 分隔,相对本卡 start;空 = 均匀 */
  times: string;
  /** 计数单位 */
  unit: string;
}

const VB_W = 364;
const VB_H = 250;
const W0 = 480;
const FADE = 0.34;
const AVATARS = ["#8299A4", "#B0715C", "#7E9179", "#C2A36B", "#8299A4"];

function splitList(raw: unknown) {
  return String(raw ?? "")
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);
}

function nums(raw: unknown) {
  return splitList(raw)
    .map((s) => Number(s))
    .filter((n) => Number.isFinite(n));
}

function Bubble({
  x,
  y,
  w,
  h,
  alive,
  av,
  sc,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  alive: boolean;
  av: string;
  sc: number;
}) {
  return (
    <g transform={`translate(${f1(x)} ${f1(y)}) scale(${sc.toFixed(3)})`}>
      {alive ? (
        <>
          <circle cx={-14} cy={h / 2} r={11} fill={av} />
          <rect width={w} height={h} rx={h / 2} fill="#fff" />
          <path d={`M6 ${h - 4} l-9 9 l3 -11 z`} fill="#fff" />
          <rect x={12} y={h / 2 - 7} width={w * 0.46} height={5} rx={2.5} fill="rgba(20,20,24,0.3)" />
          <rect x={12} y={h / 2 + 2} width={w * 0.28} height={5} rx={2.5} fill="rgba(20,20,24,0.16)" />
        </>
      ) : (
        <g opacity={0.9}>
          <circle
            cx={-14}
            cy={h / 2}
            r={11}
            fill="none"
            stroke="rgba(255,255,255,0.3)"
            strokeWidth={1.6}
            strokeDasharray="4 4"
          />
          <rect
            width={w}
            height={h}
            rx={h / 2}
            fill="none"
            stroke="rgba(255,255,255,0.3)"
            strokeWidth={1.6}
            strokeDasharray="5 5"
          />
          <path
            d={`M6 ${h - 4} l-9 9 l3 -11 z`}
            fill="none"
            stroke="rgba(255,255,255,0.3)"
            strokeWidth={1.6}
            strokeDasharray="4 4"
          />
        </g>
      )}
    </g>
  );
}

function BubbleWall({ params, playToken }: EffectProps<BubbleWallParams>) {
  const { ts, sp, cOut } = usePzClock(params, playToken);
  const acc = "#ffe600";

  const msgs = splitList(params.msgs).slice(0, 5);
  const n = Math.max(1, msgs.length);
  const unit = String(params.unit ?? "条").trim() || "条";
  const given = nums(params.times);
  const times = Array.from({ length: n }, (_, i) => {
    if (given[i] != null) return given[i] * sp;
    if (given.length) return (given[given.length - 1] + (i - given.length + 1) * 0.3) * sp;
    return (1.2 + i * 0.3) * sp;
  });
  const lastT = times[n - 1];

  const groupIn = outCubic(ts / 0.4);
  const ext = times.map((at) => pzProg(ts, at, FADE));
  const dead = ext.filter((v) => v >= 0.5).length;
  const reading = Math.max(0, n - dead);
  const zeroU = clamp01(pzProg(ts, lastT + FADE * 0.5, 0.25));
  const shake = zeroU < 1 ? Math.sin(zeroU * Math.PI * 5) * (1 - zeroU) * 6 : 0;
  const sad = springAt(ts - lastT - FADE * 0.5, 14, 8);

  const browL = pose(BROW_L, [0, 0, 0, sad]);
  const browR = pose(BROW_R, [0, 0, 0, sad]);
  const mouth = pose(MOUTH, [0, 0, 0, sad]);

  const segs = capSegs(params.caption, ts, outCubic(pzProg(ts, 0.25, 0.4)), [lastT + FADE * 0.5]);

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
      {/* 聊天气泡:一列,逐个熄成虚线空壳 */}
      {msgs.map((_, i) => {
        const e = ext[i] ?? 0;
        const pop = outBack(pzProg(ts, 0.1 + i * 0.09, 0.34), 2);
        const alive = e < 0.5;
        const x = i % 2 ? 236 : 196;
        const w = 88 + ((i * 37) % 20);
        return (
          <Bubble
            key={i}
            x={x}
            y={16 + i * 34}
            w={w}
            h={28}
            alive={alive}
            av={AVATARS[i % AVATARS.length]}
            sc={pop * (1 + 0.1 * Math.sin(clamp01(e) * Math.PI))}
          />
        );
      })}

      {/* 人物:低头看手机,归零时皱眉冒汗 */}
      <Person
        x={126}
        y={250}
        s={0.86}
        hold="phone"
        tilt={4 - 7 * sad}
        gx={2 * sad}
        gy={4 - 7 * sad}
        eyeSy={1 - 0.3 * sad}
        browL={browL}
        browR={browR}
        mouth={mouth}
        sweat={clamp01((ts - lastT - FADE * 0.5) / 0.15) * (1 - inCubic(pzProg(ts, lastT + 1.8, 0.35)))}
        sweatY={outCubic(pzProg(ts, lastT, 1.2)) * 16}
      />

      {/* 计数:归零那一下转强调色 + 双层描边 + 轻震 */}
      <g transform={`translate(${f1(shake)} 0)`}>
        {reading === 0 ? (
          <>
            <BigNum x={18} y={54} size={52} color={acc}>
              0
            </BigNum>
            <text x={52} y={54} fontSize={15} fontWeight={800} fill={acc}>
              {unit}
            </text>
          </>
        ) : (
          <text x={18} y={52} fontSize={44} fontWeight={800} fill="#FBF7F0">
            {reading}
            <tspan fontSize={15} dx={4} fill="rgba(255,255,255,0.5)">
              {unit}
            </tspan>
          </text>
        )}
      </g>
    </PzPlate>
  );
}

export const bubbleWallDef: EffectDef<BubbleWallParams> = {
  id: "bubble-wall",
  name: "BubbleWall",
  description: "咨询气泡墙 · 小卡:人物看手机,一列聊天气泡逐个熄成虚线空壳,计数硬跳到 0",
  tags: ["聚散飞行", "滚动计数"],
  selfPosition: true,
  defaults: {
    theme: "dark",
    position: "right",
    kicker: "咨询",
    msgs: "在吗？|多少钱|还有货吗|能便宜点吗|包邮吗",
    times: "1.2|1.4|1.6|1.8|2.0",
    unit: "条",
    caption: "还有人问 · 归零",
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
    { key: "msgs", label: "气泡文案(| 分隔,2–5 枚)", type: "text" },
    { key: "times", label: "各气泡熄灭时刻(秒,| 分隔,相对本卡 start;空=均匀)", type: "text" },
    { key: "unit", label: "计数单位", type: "text" },
    { key: "caption", label: "底部说明(· 分隔,末段随归零出现)", type: "text" },
    { key: "accent", label: "强调色", type: "select", options: ACCENT_OPTIONS },
    { key: "width", label: "目标宽度(px,配 focus-card 展开用;0 = 默认)", type: "range", min: 260, max: 1000, step: 10, unit: "px" },
    { key: "full", label: "铺满可用区(全屏讲解;配 focus-card 把人物缩到角落小窗)", type: "toggle" },
    ...OFFSET_CONTROLS,
  ],
  Component: BubbleWall,
};
