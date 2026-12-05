import { useId } from "react";
import type { ReactNode } from "react";
import type { EffectDef, EffectProps } from "../types";
import type { PzBaseParams } from "./puzzledKit";
import { ACCENT_OPTIONS, ACCENT_SWATCH, OFFSET_CONTROLS, OFFSET_DEFAULTS, THEME_OPTIONS } from "./accent";
import {
  Burst,
  CheckGlyph,
  PzPlate,
  PZC,
  QGlyph,
  capSegs,
  clamp01,
  f1,
  outBack,
  outCubic,
  parseCues,
  pzProg,
  springAt,
  usePzClock,
} from "./puzzledKit";

/*
 * 行为反馈三连 · PhonePuzzled 族。
 *
 * 「点不点、问不问、买不买」是抽象口播,画面不能只是把这句话再打一遍。
 * 这张卡把它翻译成三个看得见的用户动作:
 *   ① 点开浏览 —— 一只手伸进画面,指尖点在商品图上,波纹散开,页面往下滑
 *   ② 发起咨询 —— 聊天气泡弹出来,右上角落一枚双层描边的 ?
 *   ③ 完成购买 —— 购物袋上落一枚双层描边的 ✓
 *
 * 上一版是三个空面板各放一个小图标:图标太小、手指像根棒棒糖、购物袋是块脏褐色,
 * 面板框还把画面切成了三格。这版去掉面板,三个大物件直接站在同一块底上,
 * 当前动作放大亮起、其余退暗,底部只有一行标签和一条随卡点滑过去的强调线。
 */

export interface ActionTripleParams extends PzBaseParams {
  /** 三段动作名,| 分隔 */
  labels: string;
  /** 卡点秒:点开|咨询|购买 */
  times: string;
}

const W0 = 580;
const W_MIN = 380;
const VB_W = 580;
const VB_H = 250;
const CUES = [0.2, 1.2, 2.2];

/** 三个动作的中心 x 与物件中心 y */
const CX = [98, 290, 482];
const CY = 98;
const LABEL_Y = 205;
const BAR_Y = 216;
/** ① 的指尖落点(相对物件中心) */
const TAP = { x: 14, y: -34 };

/** 伸进画面点屏幕的手:指尖在原点、朝上,整只手绕指尖转过来。
 *  袖口只画一小截 —— 手臂拉长会变成一条横贯画面的蓝杠,盖过手机还压住标签。 */
function Hand({ tipX, tipY, rot, sc = 1 }: { tipX: number; tipY: number; rot: number; sc?: number }) {
  return (
    <g transform={`translate(${f1(tipX)} ${f1(tipY)}) rotate(${f1(rot)}) scale(${sc.toFixed(3)})`}>
      <rect x={-22} y={54} width={44} height={30} rx={9} fill={PZC.sleeve} />
      <rect x={-22} y={54} width={44} height={11} rx={5} fill="#3F4E72" />
      {/* 手掌 + 蜷起的另外几根手指 */}
      <rect x={-20} y={28} width={40} height={38} rx={15} fill={PZC.skin} />
      <rect x={5} y={20} width={15} height={24} rx={7.5} fill={PZC.skinShade} />
      {/* 拇指 */}
      <rect x={-31} y={34} width={14} height={26} rx={7} fill={PZC.skinShade} transform="rotate(-26 -24 46)" />
      {/* 食指 */}
      <rect x={-6.5} y={0} width={13} height={44} rx={6.5} fill={PZC.skin} />
    </g>
  );
}

function ActionTriple({ params, playToken }: EffectProps<ActionTripleParams>) {
  const uid = useId().replace(/[^\w-]/g, "");
  const { ts, sp, cOut } = usePzClock(params, playToken);
  const cues = parseCues(params.times, CUES, sp);
  const [cTap, cAsk, cBuy] = cues;
  const acc = ACCENT_SWATCH[params.accent] ?? ACCENT_SWATCH.yellow;
  const light = params.theme === "light";
  const disc = light ? "rgba(20,20,24,0.045)" : "rgba(255,255,255,0.055)";
  const dim = light ? "rgba(20,20,24,0.55)" : "rgba(255,255,255,0.55)";

  const labels = String(params.labels ?? "")
    .split(/[|｜/]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);
  while (labels.length < 3) labels.push("");

  /** 每段:卡点后亮起,下一段开始时退暗 */
  const active = cues.map((c, i) => {
    const p = outCubic(pzProg(ts, c - 0.08, 0.42));
    const next = i < 2 ? cues[i + 1] : Infinity;
    return p * (1 - outCubic(pzProg(ts, next, 0.3)));
  });
  /** 卡点那一下的弹性:0 → 过冲 → 回到 0 */
  const bump = cues.map((c) => outBack(pzProg(ts, c, 0.45), 2.4) - 1);
  const enter = CX.map((_, i) => outCubic(pzProg(ts, 0.04 + i * 0.09, 0.42)));
  const headP = outCubic(pzProg(ts, 0.12, 0.4));
  const segs = capSegs(params.caption, ts, headP, [cBuy, cAsk]);

  const station = (i: number, children: ReactNode) => {
    const a = active[i];
    const sc = (0.92 + 0.08 * a) * (1 + 0.5 * bump[i]);
    return (
      <g key={i} opacity={f1(enter[i] * (0.52 + 0.48 * a))}>
        <circle cx={CX[i]} cy={CY} r={88} fill={disc} opacity={f1(a)} />
        <g transform={`translate(${CX[i]} ${CY}) scale(${sc.toFixed(3)})`}>{children}</g>
        <text
          x={CX[i]}
          y={LABEL_Y}
          textAnchor="middle"
          fontFamily='"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif'
          fontSize={19}
          fontWeight={700}
          fill={a > 0.5 ? acc : dim}
        >
          {labels[i]}
        </text>
        <rect x={f1(CX[i] - 19 * a)} y={BAR_Y} width={f1(38 * a)} height={4} rx={2} fill={acc} opacity={f1(a)} />
      </g>
    );
  };

  /* ① 点开浏览:手机 + 商品图 + 指尖波纹,点完页面往下滑 */
  const tapP = pzProg(ts, cTap - 0.04, 0.62);
  const openP = outCubic(pzProg(ts, cTap + 0.14, 0.55));
  const reach = clamp01(outBack(pzProg(ts, cTap - 0.3, 0.34), 1.4));
  const lift = outCubic(pzProg(ts, cTap + 0.6, 0.5));
  const tap = (
    <g>
      <rect x={-46} y={-82} width={92} height={164} rx={18} fill="#33363F" />
      <rect x={-45.5} y={-81.5} width={91} height={163} rx={17.5} fill="none" stroke="rgba(255,255,255,0.16)" />
      <rect x={-40} y={-74} width={80} height={148} rx={12} fill="#1B1C24" />
      <g clipPath={`url(#${uid}-scr)`}>
        <g transform={`translate(0 ${f1(-22 * openP)})`}>
          {/* 商品图 */}
          <rect x={-32} y={-64} width={64} height={56} rx={8} fill="#CFE3EE" />
          <path d="M-9 -48 L9 -48 L6 -18 L-6 -18 Z" fill="#8FB8D0" />
          <rect x={-32} y={0} width={48} height={6} rx={3} fill="rgba(255,255,255,0.3)" />
          <rect x={-32} y={12} width={34} height={6} rx={3} fill="rgba(255,255,255,0.16)" />
          <rect x={-32} y={28} width={28} height={13} rx={6.5} fill="rgba(255,255,255,0.14)" />
          {/* 下滑后露出来的下一屏 */}
          <rect x={-32} y={54} width={64} height={44} rx={8} fill="rgba(255,255,255,0.09)" />
          <rect x={-32} y={106} width={44} height={6} rx={3} fill="rgba(255,255,255,0.2)" />
        </g>
      </g>
      {tapP > 0 && tapP < 1 && (
        <>
          <circle cx={TAP.x} cy={TAP.y} r={f1(8 + 30 * tapP)} fill="none" stroke={acc} strokeWidth={3} opacity={f1(1 - tapP)} />
          {tapP > 0.25 && (
            <circle
              cx={TAP.x}
              cy={TAP.y}
              r={f1(6 + 26 * clamp01((tapP - 0.25) / 0.75))}
              fill="none"
              stroke={acc}
              strokeWidth={2}
              opacity={f1(0.7 * (1 - clamp01((tapP - 0.25) / 0.75)))}
            />
          )}
        </>
      )}
      <Hand tipX={TAP.x + 7 * (1 - reach) + 6 * lift} tipY={TAP.y + 11 * (1 - reach) + 10 * lift} rot={-30} sc={1.06} />
    </g>
  );

  /* ② 发起咨询:聊天气泡 + 右上角双层描边 ? */
  const askT = ts - cAsk;
  const ask = (
    <g>
      <rect x={-68} y={-52} width={136} height={92} rx={30} fill="#FBF7F0" />
      <path d="M-44 38 L-44 62 L-16 40 Z" fill="#FBF7F0" />
      {[-28, 0, 28].map((dx, i) => (
        <circle
          key={dx}
          cx={dx}
          cy={f1(-6 - 6 * Math.max(0, Math.sin(ts * 7 - i * 0.9)))}
          r={7.5}
          fill={PZC.dot}
          opacity={f1(0.5 + 0.5 * Math.max(0, Math.sin(ts * 7 - i * 0.9)))}
        />
      ))}
      {askT > 0 && (
        <g transform="translate(56 -56) scale(0.7)">
          <Burst x={0} y={0} p={clamp01((askT - 0.04) / 0.38)} color={acc} />
          <QGlyph
            x={0}
            y={Math.sin(Math.max(0, askT - 0.5) * 3.6) * 2.2}
            rot={8 - 16 * (1 - springAt(askT, 15, 6))}
            sc={0.5 + 0.5 * outBack(askT / 0.42, 2.2)}
            draw={outCubic(askT / 0.34)}
            dot={askT <= 0.24 ? 0 : outBack((askT - 0.24) / 0.3, 2.6)}
            color={acc}
          />
        </g>
      )}
    </g>
  );

  /* ③ 完成购买:购物袋 + 双层描边 ✓ */
  const buyT = ts - cBuy;
  const buy = (
    <g>
      <path d="M-24 -38 Q-24 -66 0 -66 Q24 -66 24 -38" fill="none" stroke="#7C8894" strokeWidth={7} strokeLinecap="round" />
      <path d="M-46 -38 L46 -38 L40 66 Q39 74 31 74 L-31 74 Q-39 74 -40 66 Z" fill="#9AA7B4" />
      <rect x={-46} y={-38} width={92} height={14} rx={5} fill="#7C8894" />
      {buyT > 0 && (
        <g transform="translate(0 24) scale(0.95)">
          <Burst x={0} y={0} p={clamp01((buyT - 0.04) / 0.38)} color={acc} />
          <CheckGlyph x={0} y={0} sc={0.6 + 0.4 * outBack(buyT / 0.42, 2.2)} draw={outCubic(buyT / 0.4)} color={acc} />
        </g>
      )}
    </g>
  );

  const groupIn = outCubic(ts / 0.4);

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
          <rect x={-40} y={-74} width={80} height={148} rx={12} />
        </clipPath>
      </defs>
      {station(0, tap)}
      {station(1, ask)}
      {station(2, buy)}
    </PzPlate>
  );
}

export const actionTripleDef: EffectDef<ActionTripleParams> = {
  id: "action-triple",
  name: "ActionTriple",
  description: "行为反馈三连 · 点开浏览 / 发起咨询 / 完成购买逐段亮起",
  tags: ["生长描画"],
  selfPosition: true,
  defaults: {
    theme: "dark",
    position: "right",
    kicker: "用户动作",
    labels: "点了|问了|买了",
    caption: "点一下 · 问一句 · 买一件",
    times: "0.2|1.2|2.2",
    accent: "yellow",
    width: 0,
    ...OFFSET_DEFAULTS,
  },
  controls: [
    { key: "theme", label: "底色", type: "select", options: THEME_OPTIONS },
    { key: "position", label: "落位", type: "select", options: [{ label: "左侧", value: "left" }, { label: "右侧", value: "right" }, { label: "居中", value: "center" }] },
    { key: "kicker", label: "眉标(可空)", type: "text" },
    { key: "labels", label: "三段动作名(| 分隔,最多 3 段)", type: "text" },
    { key: "caption", label: "底部说明(· 分隔,末两段踩卡点)", type: "text" },
    { key: "times", label: "卡点秒:点开|咨询|购买", type: "text" },
    { key: "accent", label: "强调色", type: "select", options: ACCENT_OPTIONS },
    { key: "width", label: "目标宽度(px,配 focus-card 展开用;0 = 默认)", type: "range", min: 260, max: 1000, step: 10, unit: "px" },
    { key: "full", label: "铺满可用区(全屏讲解;配 focus-card 把人物缩到角落小窗)", type: "toggle" },
    ...OFFSET_CONTROLS,
  ],
  Component: ActionTriple,
};
