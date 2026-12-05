import type { EffectDef, EffectProps } from "../types";
import type { PzBaseParams } from "./puzzledKit";
import { ACCENT_OPTIONS, OFFSET_CONTROLS, OFFSET_DEFAULTS, THEME_OPTIONS } from "./accent";
import {
  BigNum,
  Burst,
  PzPlate,
  XGlyph,
  capSegs,
  f1,
  usePzClock,
  pzProg,
  clamp01,
  inCubic,
  outBack,
  outCubic,
  springAt,
} from "./puzzledKit";

/*
 * 流量河 · PhonePuzzled 族(小卡版)。
 *
 * 画板版是「河占满主画面 + 54px 状态标题」;这版回到族里的小卡尺寸,只留三件事:
 * 一条扁平河带(粗细 = 水位)、断流处一枚阀门、一枚双层描边的 ✕。
 *
 * 断流是真的断成两截:缺口里什么都不画,左线头几根散丝,右半截留一圈虚线轮廓
 * (「河本该流到那里」);阀门关闭时落 ✕,重连后阀门转开、河从缺口另一侧接上、✕ 缩放收掉。
 *
 * 可见窗口 windows:窗口外整卡淡出,但内部时间轴照走 —— 下一个窗口出现时是同一条河
 * 走到那里的快照,不重画。画面是 t 的纯函数,不使用 CSS transition。
 */

export interface FlowRiverParams extends PzBaseParams {
  /** 各段流量水位 0–1,| 分隔。决定河带的粗细 */
  levels: string;
  /** 各段起始秒,| 分隔,相对本卡 start,踩台词开口 */
  times: string;
  /** 缺口范围 "起段-止段"(1 起算,如 "5-6" = 第 5 段起点到第 6 段起点之间断开);空 = 不断 */
  cut?: string;
  /** 可见窗口,相对本卡 start 的秒数对,| 分隔;空 = 全程在场 */
  windows?: string;
  /** 横轴两端标注,| 分隔(2 枚) */
  axis?: string;
  /** 水位读数单位 */
  unit?: string;
  /** 说明末段出现的卡点秒(相对本卡 start);空 = 断流时刻,无断流则随卡头 */
  capAt?: string;
}

const VB_W = 404;
const VB_H = 240;
const W0 = 520;
/** 河带中线与半宽范围(设计稿 px) */
const RY = 142;
const HW_MIN = 5;
const HW_MAX = 24;
const BLUE = "#8299A4";
const SAGE = "#7E9179";

const split = (s: unknown) =>
  String(s ?? "")
    .split("|")
    .map((x) => x.trim());
const nums = (s: unknown) =>
  split(s)
    .map((x) => Number(x))
    .filter((x) => Number.isFinite(x));
const smooth = (x: number) => x * x * (3 - 2 * x);

function FlowRiver({ params, playToken }: EffectProps<FlowRiverParams>) {
  const { t, ts, sp, DUR, fin, cOut } = usePzClock(params, playToken);
  const acc = "#ffe600";

  // ── 内容 ──
  const lv = nums(params.levels);
  const N = Math.max(1, lv.length);
  const levelOf = (i: number) => clamp01(lv[i] ?? lv[lv.length - 1] ?? 0.5);
  const at = nums(params.times);
  const segT = (i: number) =>
    i < at.length ? at[i] : at.length ? at[at.length - 1] + (i - at.length + 1) * 4 : i * 4;
  const axis = split(params.axis).filter(Boolean);
  const unit = String(params.unit ?? "%").trim() || "%";

  const cutM = /^(\d+)\s*-\s*(\d+)$/.exec(String(params.cut ?? "").trim());
  const cutA = cutM ? clamp01((Number(cutM[1]) - 1) / Math.max(1, N - 1)) : -1;
  const cutB = cutM ? clamp01((Number(cutM[2]) - 1) / Math.max(1, N - 1)) : -1;
  const hasCut = cutM != null && cutB > cutA;

  // ── 当前走到哪 ──
  let cur = 0;
  for (let i = 0; i < N; i++) if (t >= segT(i)) cur = i;
  const segStart = segT(cur);
  const segEnd = cur + 1 < N ? segT(cur + 1) : fin ? DUR : segStart + 4;
  const u = clamp01((t - segStart) / Math.max(0.001, segEnd - segStart));
  const xNow = N > 1 ? clamp01((cur + u) / (N - 1)) : clamp01(u);

  const levelRaw = (x: number) => {
    if (N === 1) return levelOf(0);
    const f = clamp01(x) * (N - 1);
    const i = Math.min(N - 2, Math.floor(f));
    return levelOf(i) + (levelOf(i + 1) - levelOf(i)) * smooth(f - i);
  };
  /** 缺口(断流)期间水位钉在缺口起点:断流就是没有流量,不能顺着插值慢慢回升 */
  const levelAt = (x: number) =>
    hasCut && x > cutA + 1e-6 && x < cutB - 1e-6 ? levelOf(Math.round(cutA * (N - 1))) : levelRaw(x);
  const stageAt = (x: number) => (N === 1 ? 0 : Math.min(N - 1, Math.round(clamp01(x) * (N - 1))));
  const X = (x: number) => VB_W * x;
  const HW = (x: number) => HW_MIN + (HW_MAX - HW_MIN) * levelAt(x);

  const bandPath = (a: number, b: number) => {
    if (b - a < 1e-4) return null;
    const n = Math.max(2, Math.round((b - a) * 64));
    const up: string[] = [];
    const dn: string[] = [];
    const mid: string[] = [];
    for (let i = 0; i <= n; i++) {
      const x = a + ((b - a) * i) / n;
      up.push(`${f1(X(x))} ${f1(RY - HW(x))}`);
      dn.push(`${f1(X(x))} ${f1(RY + HW(x))}`);
      mid.push(`${f1(X(x))} ${f1(RY)}`);
    }
    return {
      d: `M${up.join(" L")} L${dn.reverse().join(" L")} Z`,
      mid: `M${mid.join(" L")}`,
    };
  };

  const ranges: [number, number][] = [];
  if (hasCut) {
    ranges.push([0, Math.min(xNow, cutA)]);
    if (xNow > cutB) ranges.push([cutB, xNow]);
  } else {
    ranges.push([0, xNow]);
  }
  const pieces = ranges
    .map(([a, b]) => ({ a, b, band: bandPath(a, b) }))
    .filter((p) => p.band)
    .map((p) => ({ a: p.a, b: p.b, d: p.band!.d, mid: p.band!.mid }));

  // 未走到的部分:一圈虚线轮廓,暗示「河本该流到那里」
  const ghosts: string[] = [];
  if (hasCut) {
    if (xNow < cutA) ghosts.push(bandPath(xNow, cutA)?.d ?? "");
    ghosts.push(bandPath(Math.max(xNow, cutB), 1)?.d ?? "");
  } else {
    ghosts.push(bandPath(xNow, 1)?.d ?? "");
  }

  // ── 可见窗口 ──
  const windows = split(params.windows)
    .map((s) => s.split(/\s*-\s*/).map(Number))
    .filter((p) => p.length === 2 && p.every((v) => Number.isFinite(v))) as [number, number][];
  const FADE = 0.3;
  const winOp =
    windows.length === 0
      ? 1
      : Math.max(
          0,
          ...windows.map(([a, b]) => Math.min(pzProg(t, a, FADE), 1 - pzProg(t, Math.max(a, b - FADE), FADE))),
        );

  const groupIn = outCubic(ts / 0.4);
  const op = groupIn * cOut * winOp;
  const ty = 10 * (1 - groupIn) + 6 * (1 - cOut) + (1 - winOp) * 10;

  // ── 断流标记 ──
  const cutShown = hasCut && xNow >= cutA;
  const reconnected = hasCut && xNow > cutB;
  const cutAt = hasCut ? segT(stageAt(cutA)) : 0;
  const xT = ts - cutAt * sp;
  const reAt = hasCut ? segT(stageAt(cutB)) * sp : 0;
  const xOut = reconnected ? 1 - inCubic(pzProg(ts, reAt, 0.35)) : 1;
  const mx = hasCut ? X((cutA + cutB) / 2) : 0;
  // 断流后左半截的水就停了:流纹只走到缺口开始那一刻;右半截(重连后)照常流
  const flowL = hasCut ? Math.min(t, cutAt) : t;
  const flowR = t;
  const curLevel = levelAt(xNow);
  const zero = curLevel <= 0.001;

  const headP = windows.length ? 1 : outCubic(pzProg(ts, 0.25, 0.4));
  const capAt = nums(params.capAt)[0];
  const tailAt = capAt != null ? capAt * sp : hasCut ? cutAt * sp : undefined;
  const segs = capSegs(params.caption, ts, headP, tailAt != null ? [tailAt] : []);

  return (
    <PzPlate
      params={params}
      W0={W0}
      W_MIN={320}
      vbW={VB_W}
      vbH={VB_H}
      op={op}
      ty={ty}
      segs={segs}
      growP={outCubic(pzProg(ts, 0.05, 0.95))}
    >
      {/* 未走到的部分:虚线轮廓 */}
      {ghosts.map((d, i) =>
        d ? (
          <path
            key={i}
            d={d}
            fill="none"
            stroke="rgba(255,255,255,0.2)"
            strokeWidth={1.6}
            strokeDasharray="6 6"
          />
        ) : null,
      )}

      {/* 河身:扁平实色带,粗细 = 水位 */}
      {pieces.map((p, i) => (
        <g key={i}>
          <path d={p.d} fill={hasCut && p.a >= cutB - 1e-6 ? SAGE : BLUE} />
          <path
            d={p.mid}
            fill="none"
            stroke="#fff"
            strokeOpacity={0.5}
            strokeWidth={3}
            strokeDasharray="22 46"
            strokeLinecap="round"
            strokeDashoffset={f1(-((p.b <= cutA + 1e-6 ? flowL : flowR) * 34))}
          />
        </g>
      ))}

      {/* 断口:左线头几根散丝 + 阀门 */}
      {cutShown && (
        <g>
          {[[16, -9], [18, 2], [14, 10]].map(([dx, dy], i) => (
            <line
              key={i}
              x1={f1(X(cutA) + 2)}
              y1={RY}
              x2={f1(X(cutA) + dx * clamp01(xT / 0.3))}
              y2={f1(RY + dy * clamp01(xT / 0.3))}
              stroke={BLUE}
              strokeWidth={3}
              strokeLinecap="round"
              opacity={0.8}
            />
          ))}
          <g transform={`translate(${f1(mx)} ${RY})`}>
            <circle r={19} fill="#33363F" />
            <circle r={19} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth={1.6} />
            <g transform={`rotate(${f1(90 * outCubic(pzProg(ts, reAt, 0.35)) * (reconnected ? 1 : 0))})`}>
              <rect x={-4} y={-27} width={8} height={22} rx={4} fill="#555A66" />
              <rect x={-17} y={-31} width={34} height={8} rx={4} fill="#6B7180" />
            </g>
          </g>
        </g>
      )}

      {/* 高潮:断流 → 阀门上方落双层描边 ✕;重连后缩放收掉 */}
      {cutShown && xOut > 0.01 && xT > 0 && (
        <g opacity={clamp01(xOut * 1.4)}>
          <Burst x={mx} y={RY} p={clamp01((xT - 0.04) / 0.38)} color={acc} />
          <XGlyph
            x={mx}
            y={RY + Math.sin(Math.max(0, xT - 0.5) * 3.6) * 2.2}
            rot={-18 * (1 - springAt(xT, 15, 6)) + Math.sin(Math.max(0, xT - 0.5) * 2.4) * 2.5}
            sc={(0.5 + 0.5 * outBack(xT / 0.42, 2.2)) * xOut * 0.9}
            draw={outCubic(xT / 0.34)}
            color={acc}
          />
        </g>
      )}

      {/* 右上:水位读数 —— 全画面唯一的数字 */}
      {zero ? (
        <BigNum x={300} y={62} size={46} color={acc}>
          0{unit}
        </BigNum>
      ) : (
        <text x={300} y={62} fontSize={40} fontWeight={800} fill="#FBF7F0">
          {Math.round(curLevel * 100)}
          <tspan fontSize={18} dx={2} fill="rgba(255,255,255,0.5)">
            {unit}
          </tspan>
        </text>
      )}

      {/* 横轴两端标注 */}
      <text x={14} y={30} fontSize={11.5} fontWeight={700} fill="rgba(255,255,255,0.42)">
        水位
      </text>
      {axis[0] ? (
        <text x={14} y={226} fontSize={11.5} fontWeight={700} fill="rgba(255,255,255,0.42)">
          {axis[0]}
        </text>
      ) : null}
      {axis[1] ? (
        <text x={390} y={226} textAnchor="end" fontSize={11.5} fontWeight={700} fill="rgba(255,255,255,0.42)">
          {axis[1]}
        </text>
      ) : null}
    </PzPlate>
  );
}

export const flowRiverDef: EffectDef<FlowRiverParams> = {
  id: "flow-river",
  name: "FlowRiver",
  description: "流量河 · 小卡:扁平河带随讲述变细,断流处阀门关闭落 ✕,重连后河从缺口另一侧接上",
  tags: ["生长描画", "滚动计数"],
  selfPosition: true,
  defaults: {
    theme: "dark",
    position: "right",
    kicker: "流量",
    levels: "0.9|0.5|0.2|0|0.6",
    times: "0|4|8|12|16",
    cut: "4-5",
    windows: "",
    axis: "起点|终点",
    unit: "%",
    capAt: "",
    caption: "前因 · 后果",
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
        { label: "右侧", value: "right" },
      ],
    },
    { key: "kicker", label: "眉标(2–4 字,可空)", type: "text" },
    { key: "levels", label: "各段水位 0–1(| 分隔,决定河带粗细)", type: "text" },
    { key: "times", label: "各段起始秒(| 分隔,相对本卡 start,踩台词)", type: "text" },
    { key: "cut", label: "缺口范围(如 4-5 = 第 4 段到第 5 段之间断开;空 = 不断)", type: "text" },
    { key: "windows", label: "可见窗口(秒,相对本卡 start;如 0-6|28-36;空 = 全程在场)", type: "text" },
    { key: "axis", label: "横轴两端标注(| 分隔,2 枚)", type: "text" },
    { key: "unit", label: "水位读数单位", type: "text" },
    { key: "caption", label: "底部说明(· 分隔,末段随断流出现)", type: "text" },
    { key: "capAt", label: "说明末段的卡点秒(空 = 断流时刻)", type: "text" },
    { key: "accent", label: "强调色", type: "select", options: ACCENT_OPTIONS },
    { key: "width", label: "目标宽度(px,配 focus-card 展开用;0 = 默认)", type: "range", min: 260, max: 1000, step: 10, unit: "px" },
    ...OFFSET_CONTROLS,
  ],
  Component: FlowRiver,
};
