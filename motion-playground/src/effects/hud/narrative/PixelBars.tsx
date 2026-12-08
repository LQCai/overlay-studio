import type { EffectDef, EffectProps } from "../../types";
import { fmtNum, parseRows } from "./dataKit";
import {
  cues,
  NV_BASE_DEFAULTS,
  NvRoot,
  nvControls,
  px,
  secList,
  useNvTime,
  type NvBaseParams,
} from "./kit";
import { jitter, PixelText, steps } from "./pixelKit";

export interface PixelBarsParams extends NvBaseParams {
  /** 标题 */
  title: string;
  /** 名称:数值(| 分隔,2–6 根) */
  rows: string;
  /** 数字后缀 */
  unit: string;
  /** 要高亮的第几根(1 起,| 分隔) */
  pick: string;
  /** 括号上的字(空 = 不要) */
  groupLabel: string;
  /** 每根升起秒(| 分隔) */
  times: string;
  /** 括号出现秒 */
  bracketAt: string;
}

const MAX_BARS = 6;
const BAR_W = 56;
const GAP = 16;
const MAX_H = 190;

function PixelBars({ params, playToken }: EffectProps<PixelBarsParams>) {
  const { t, sp, act } = useNvTime(params, playToken);
  const rows = parseRows(params.rows).slice(0, MAX_BARS);
  const n = rows.length;
  const vals = rows.map((r) => Math.max(0, r.nums[0] || 0));
  const top = Math.max(...vals, 1);
  const at = cues(params.times, rows.map((_, i) => 0.4 + i * 0.25));
  const pickIdx = secList(params.pick)
    .map((v) => Math.round(v) - 1)
    .filter((i) => i >= 0 && i < n);
  const bracketAt = secList(params.bracketAt)[0] ?? 1.6;
  const br = act(bracketAt, 0.35);
  const brOn = br > 0;

  const plateJ = jitter(t * sp, 2, 4, 20, 10);
  const i0 = pickIdx.length ? Math.min(...pickIdx) : -1;
  const i1 = pickIdx.length ? Math.max(...pickIdx) : -1;
  const brW = i0 < 0 ? 0 : (i1 - i0) * (BAR_W + GAP) + BAR_W;
  // 括号贴着这组里最高的柱子顶(柱顶以上留出数字的高度)
  const pickH = i0 < 0 ? 0 : Math.max(...pickIdx.map((i) => (MAX_H * vals[i]) / top));

  return (
    <NvRoot params={params} className="px pbr">
      <div
        className="px-plate pbr-plate"
        style={{ opacity: plateJ.o, transform: `translate(${px(plateJ.x)}, ${px(plateJ.y)})` }}
      >
        <div className="pbr-title" style={{ opacity: steps(act(0.15, 0.2), 3) }}>
          {params.title}
        </div>
        <div className="pbr-chart" style={{ height: px(MAX_H + 122) }}>
          {/* 分组括号:把要高亮的那几根框成一组 */}
          {i0 >= 0 && brOn && (
            <>
              <div
                className="pbr-bracket"
                style={{ left: px(i0 * (BAR_W + GAP)), width: px(brW * steps(br, 5)), bottom: px(pickH + 74) }}
              />
              {params.groupLabel && (
                <div
                  className="pbr-group"
                  style={{ left: px(i0 * (BAR_W + GAP)), bottom: px(pickH + 92), opacity: steps(act(bracketAt + 0.2, 0.2), 2) }}
                >
                  <PixelText k={3}>{params.groupLabel}</PixelText>
                </div>
              )}
            </>
          )}
          {rows.map((r, i) => {
            const j = jitter((t - at[i]) * sp, i, 3, 20, 12);
            const g = steps(act(at[i], 0.5), 8);
            const on = pickIdx.includes(i);
            const dim = brOn && !on;
            return (
              <div
                key={i}
                className={`pbr-col ${on && brOn ? "is-on" : ""}`}
                style={{ width: px(BAR_W), opacity: j.on ? (dim ? 0.4 : 1) : 0 }}
              >
                <div className="pbr-val">
                  {fmtNum(vals[i] * g, 0)}
                  {params.unit}
                </div>
                <div className="pbr-bar" style={{ height: px((MAX_H * vals[i] * g) / top) }} />
                <div className="pbr-lab">{r.name}</div>
              </div>
            );
          })}
        </div>
      </div>
    </NvRoot>
  );
}

export const pixelBarsDef: EffectDef<PixelBarsParams> = {
  id: "pixel-bars",
  name: "PixelBars",
  description: "像素柱状图 · 柱子一格一格跳着升起、数字跟着滚;到点一条方括号把要讲的那几根框成一组,组内转强调色、组外变灰 —— 讲「这一组和别的不是一个量级」",
  tags: ["生长描画", "滚动计数"],
  selfPosition: true,
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "一组和别的不是一个量级",
    rows: "一月:12|二月:18|三月:96|四月:21|五月:15",
    unit: "%",
    pick: "3",
    groupLabel: "这一根",
    times: "0.4|0.65|0.9|1.15|1.4",
    bracketAt: "1.8",
  },
  controls: nvControls([
    { key: "title", label: "标题", type: "text" },
    { key: "rows", label: "柱子(名称:数值,| 分隔,2–6 根)", type: "textarea", rows: 4 },
    { key: "unit", label: "数字后缀", type: "text" },
    { key: "pick", label: "要高亮的第几根(1 起,| 分隔)", type: "text" },
    { key: "groupLabel", label: "括号上的字(空 = 不要)", type: "text" },
    { key: "times", label: "每根升起秒(| 分隔)", type: "text" },
    { key: "bracketAt", label: "括号出现秒", type: "text" },
  ]),
  Component: PixelBars,
};
