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
 * 旧版把「断流」画成一枚阀门 + 河硬断成两截,读数是「水位 %」。这两个设定都不贴闲鱼:
 *   - 闲鱼没有一个外部开关能把流量掐断 —— 断流是「反馈变差 → 推荐一点点减少」的终点;
 *   - 卖家后台没有「水位 %」这个量,他们看的是曝光 / 浏览 / 推荐次数。
 * 所以这版改成:
 *   - 河床常驻(河道一直在,两岸是参考线),水按水位在河床里填充 —— 流量变小就是水退下去;
 *   - 断流 = 水位渐退到 0,河床露出干裂纹,✕ 落在干涸段上(不是阀门上);没有缺口、没有开关;
 *   - 重连 = 水从上游重新涨回来,干裂纹被水盖住;
 *   - 读数用 readScale 换算成真实量(如曝光次数),不再用百分比水位。
 *     (参数名不能叫 scale —— 底板 PzPlate 把 params.scale 当作缩放倍数,填 1200 会把卡片放大 1200 倍)
 *
 * 可见窗口 windows:窗口外整卡淡出,但内部时间轴照走 —— 下一个窗口出现时是同一条河
 * 走到那里的快照,不重画。画面是 t 的纯函数,不使用 CSS transition。
 */

export interface FlowRiverParams extends PzBaseParams {
  /** 各段流量水位 0–1,| 分隔。决定河床里水的填充宽度 */
  levels: string;
  /** 各段起始秒,| 分隔,相对本卡 start,踩台词开口 */
  times: string;
  /** 断流段范围 "起段-止段"(1 起算,如 "4-5" = 第 4 段起点到第 5 段起点之间没水);空 = 不断流 */
  cut?: string;
  /** 可见窗口,相对本卡 start 的秒数对,| 分隔;空 = 全程在场 */
  windows?: string;
  /** 横轴两端标注,| 分隔(2 枚) */
  axis?: string;
  /** 读数标签(左上角小字),如「曝光」 */
  label?: string;
  /** 读数换算:水位 × readScale = 显示值;空 = 按百分比显示 */
  readScale?: string;
  /** 读数单位 */
  unit?: string;
  /** 说明末段出现的卡点秒(相对本卡 start);空 = 断流时刻,无断流则随卡头 */
  capAt?: string;
}

const VB_W = 404;
const VB_H = 240;
const W0 = 520;
/** 河床中线与半宽(设计稿 px):河床固定,水在河床里按水位填充 */
const RY0 = 142;
const HW_BED0 = 24;
/** 水位在断流段两端的过渡带(x 轴比例):让「退干 / 涨回」是渐变而不是硬跳 */
const RAMP = 0.06;
const BLUE = "#8299A4";
const SAGE = "#7E9179";
/** 干裂河床的土色:低饱和,不吃强调色 */
const CRACK = "#9A8B78";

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
  const full = params.full === true;
  // 铺满模式:河床加宽、读数与标注放大 —— 不然放大后只剩一条细带,两侧全是空
  const RY = full ? 132 : RY0;
  const HW_BED = full ? 42 : HW_BED0;
  const TX = full ? 1.3 : 1;

  // ── 内容 ──
  const lv = nums(params.levels);
  const N = Math.max(1, lv.length);
  const levelOf = (i: number) => clamp01(lv[i] ?? lv[lv.length - 1] ?? 0.5);
  const at = nums(params.times);
  const segT = (i: number) =>
    i < at.length ? at[i] : at.length ? at[at.length - 1] + (i - at.length + 1) * 4 : i * 4;
  const axis = split(params.axis).filter(Boolean);
  const label = String(params.label ?? "水位").trim() || "水位";
  const unit = String(params.unit ?? "%").trim() || "%";
  const scaleV = nums(params.readScale)[0];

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
  /**
   * 断流段里水位是 0(没水就是没水),两端各留一段过渡带:
   * 断流前水位平滑退到 0,重连后从 0 平滑涨回来 —— 断流是渐变的终点,不是一个开关动作。
   */
  const levelAt = (x: number) => {
    if (!hasCut) return levelRaw(x);
    if (x <= cutA) return levelRaw(x) * smooth(clamp01((cutA - x) / RAMP));
    if (x >= cutB) return levelRaw(x) * smooth(clamp01((x - cutB) / RAMP));
    return 0;
  };
  const stageAt = (x: number) => (N === 1 ? 0 : Math.min(N - 1, Math.round(clamp01(x) * (N - 1))));
  const X = (x: number) => VB_W * x;
  /** 水的半宽:按水位填满河床;水位 0 → 0(河床全露出来) */
  const HW = (x: number) => HW_BED * levelAt(x);

  const bandPath = (a: number, b: number, hw: (x: number) => number) => {
    if (b - a < 1e-4) return null;
    const n = Math.max(2, Math.round((b - a) * 64));
    const up: string[] = [];
    const dn: string[] = [];
    const mid: string[] = [];
    for (let i = 0; i <= n; i++) {
      const x = a + ((b - a) * i) / n;
      up.push(`${f1(X(x))} ${f1(RY - hw(x))}`);
      dn.push(`${f1(X(x))} ${f1(RY + hw(x))}`);
      mid.push(`${f1(X(x))} ${f1(RY)}`);
    }
    return {
      d: `M${up.join(" L")} L${dn.reverse().join(" L")} Z`,
      mid: `M${mid.join(" L")}`,
    };
  };

  /** 有水的区段:断流段里没水,拆成前后两截;整段都没水的片段直接丢掉 */
  const ranges: [number, number][] = hasCut
    ? [
        [0, Math.min(xNow, cutA)],
        [cutB, xNow],
      ]
    : [[0, xNow]];
  const pieces = ranges
    .map(([a, b]) => ({ a, b, band: bandPath(a, b, HW) }))
    .filter((p) => p.band)
    .map((p) => ({ a: p.a, b: p.b, d: p.band!.d, mid: p.band!.mid }))
    .filter((p) => {
      // 整段水位都接近 0 的片段不画(零面积多边形)
      for (let i = 0; i <= 8; i++) {
        if (HW(p.a + ((p.b - p.a) * i) / 8) > 0.6) return true;
      }
      return false;
    });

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
  // ✕ 落在干涸段靠右的位置,左侧留给裂纹先露出来(不然 ✕ 会把裂纹盖住)
  const mx = hasCut ? X(cutA + (cutB - cutA) * 0.72) : 0;
  // 水流纹:断流后左半截停住(没水可流),重连后右半截照常流
  const flowL = hasCut ? Math.min(t, cutAt) : t;
  const flowR = t;
  const curLevel = levelAt(xNow);
  const zero = curLevel <= 0.001;

  const headP = windows.length ? 1 : outCubic(pzProg(ts, 0.25, 0.4));
  const capAt = nums(params.capAt)[0];
  const tailAt = capAt != null ? capAt * sp : hasCut ? cutAt * sp : undefined;
  const segs = capSegs(params.caption, ts, headP, tailAt != null ? [tailAt] : []);

  const bed = bandPath(0, 1, () => HW_BED);
  /** 读数:有 scale 就换算成真实量,否则按百分比 */
  const readText = scaleV != null ? String(Math.round(curLevel * scaleV)) : String(Math.round(curLevel * 100));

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
      disc={false}
    >
      {/* 河床:河道一直在,两岸是参考线;水退了它就露出来 */}
      {bed && (
        <g>
          <path d={bed.d} fill="rgba(255,255,255,0.1)" />
          <path d={bed.mid} fill="none" stroke="rgba(255,255,255,0.26)" strokeWidth={full ? 2 : 1.4} strokeDasharray="2 6" />
        </g>
      )}

      {/* 水:按水位填在河床里;断流段没水 */}
      {pieces.map((p, i) => (
        <g key={i}>
          <path d={p.d} fill={hasCut && p.a >= cutB - 1e-6 ? SAGE : BLUE} />
          <path
            d={p.mid}
            fill="none"
            stroke="#fff"
            strokeOpacity={0.5}
            strokeWidth={full ? 4 : 3}
            strokeDasharray="22 46"
            strokeLinecap="round"
            strokeDashoffset={f1(-((p.b <= cutA + 1e-6 ? flowL : flowR) * 34))}
          />
        </g>
      ))}

      {/* 干裂纹:断流段里水位退干后露出,随讲述推进逐道出现;画在水面之上,水涨回来才盖住 */}
      {hasCut &&
        [0.22, 0.4, 0.58].map((k, i) => {
          const x = cutA + (cutB - cutA) * k;
          if (xNow < x) return null;
          const p = outCubic(clamp01((xNow - x) / 0.03));
          const cx = X(x);
          const lean = i % 2 === 0 ? 5 : -5;
          return (
            <path
              key={i}
              d={`M${f1(cx + lean)} ${f1(RY - HW_BED + 5)} L${f1(cx - lean)} ${f1(RY - 3)} L${f1(cx + lean * 0.6)} ${f1(RY + 4)} L${f1(cx - lean * 0.8)} ${f1(RY + HW_BED - 5)}`}
              fill="none"
              stroke={CRACK}
              strokeWidth={full ? 3.4 : 2.6}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={f1(0.85 * p)}
            />
          );
        })}

      {/* 高潮:断流 → ✕ 落在干涸的河床上;水涨回来后缩放收掉 */}
      {cutShown && xOut > 0.01 && xT > 0 && (
        <g opacity={clamp01(xOut * 1.4)}>
          <Burst x={mx} y={RY} p={clamp01((xT - 0.04) / 0.38)} color={acc} />
          <XGlyph
            x={mx}
            y={RY + Math.sin(Math.max(0, xT - 0.5) * 3.6) * 2.2}
            rot={-18 * (1 - springAt(xT, 15, 6)) + Math.sin(Math.max(0, xT - 0.5) * 2.4) * 2.5}
            sc={(0.5 + 0.5 * outBack(xT / 0.42, 2.2)) * xOut * (full ? 1.25 : 0.9)}
            draw={outCubic(xT / 0.34)}
            color={acc}
          />
        </g>
      )}

      {/* 右上:读数 —— 全画面唯一的数字;归零转强调色 */}
      {zero ? (
        <BigNum x={390} y={64} size={Math.round(46 * TX)} color={acc} anchor="end">
          0{unit}
        </BigNum>
      ) : (
        <text x={390} y={64} textAnchor="end" fontSize={Math.round(40 * TX)} fontWeight={800} fill="#FBF7F0">
          {readText}
          <tspan fontSize={Math.round(18 * TX)} dx={5} fill="rgba(255,255,255,0.5)">
            {unit}
          </tspan>
        </text>
      )}

      {/* 左上:读数标签;左下 / 右下:横轴两端标注 */}
      <text x={14} y={32} fontSize={11.5 * TX} fontWeight={700} fill="rgba(255,255,255,0.42)">
        {label}
      </text>
      {axis[0] ? (
        <text x={14} y={224} fontSize={11.5 * TX} fontWeight={700} fill="rgba(255,255,255,0.42)">
          {axis[0]}
        </text>
      ) : null}
      {axis[1] ? (
        <text x={390} y={224} textAnchor="end" fontSize={11.5 * TX} fontWeight={700} fill="rgba(255,255,255,0.42)">
          {axis[1]}
        </text>
      ) : null}
    </PzPlate>
  );
}

export const flowRiverDef: EffectDef<FlowRiverParams> = {
  id: "flow-river",
  name: "FlowRiver",
  description: "流量河 · 小卡:河床常驻,水按水位填充;流量变小是水退下去,断流是水位退干露出裂纹,水涨回来即恢复",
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
    label: "水位",
    readScale: "",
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
        { label: "右侧", value: "right" }, { label: "居中", value: "center" },
      ],
    },
    { key: "kicker", label: "眉标(2–4 字,可空)", type: "text" },
    { key: "levels", label: "各段水位 0–1(| 分隔,决定河床里水的宽度)", type: "text" },
    { key: "times", label: "各段起始秒(| 分隔,相对本卡 start,踩台词)", type: "text" },
    { key: "cut", label: "断流段范围(如 4-5 = 第 4 段起点到第 5 段起点之间没水;空 = 不断流)", type: "text" },
    { key: "windows", label: "可见窗口(秒,相对本卡 start;如 0-6|28-36;空 = 全程在场)", type: "text" },
    { key: "axis", label: "横轴两端标注(| 分隔,2 枚)", type: "text" },
    { key: "label", label: "读数标签(左上角小字)", type: "text" },
    { key: "readScale", label: "读数换算(水位 × readScale = 显示值;空 = 按百分比)", type: "text" },
    { key: "unit", label: "读数单位", type: "text" },
    { key: "caption", label: "底部说明(· 分隔,末段随断流出现)", type: "text" },
    { key: "capAt", label: "说明末段的卡点秒(空 = 断流时刻)", type: "text" },
    { key: "accent", label: "强调色", type: "select", options: ACCENT_OPTIONS },
    { key: "width", label: "目标宽度(px,配 focus-card 展开用;0 = 默认)", type: "range", min: 260, max: 1000, step: 10, unit: "px" },
    { key: "full", label: "铺满可用区(全屏讲解;配 focus-card 把人物缩到角落小窗)", type: "toggle" },
    ...OFFSET_CONTROLS,
  ],
  Component: FlowRiver,
};
