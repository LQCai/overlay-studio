import type { EffectDef, EffectProps } from "../../types";
import {
  clamp,
  clamp01,
  cues,
  list,
  NV_BASE_DEFAULTS,
  NvRoot,
  nvControls,
  px,
  useNvTime,
  type NvBaseParams,
} from "./kit";
import { jitter, PixelDither, PixelText, rnd, steps } from "./pixelKit";

export interface PixelPickerParams extends NvBaseParams {
  /** 面板标题 */
  title: string;
  /** 格子文字(| 分隔,最多 12 格) */
  cells: string;
  /** 最后落在第几格(1 起) */
  pick: number;
  /** 跳格秒(| 分隔,最后一跳落在 pick) */
  hopTimes: string;
  /** 右侧面板小标题 */
  resultLabel: string;
  /** 右侧大字(空 = 只出 ?) */
  result: string;
  /** 气泡文字(空 = 不要) */
  note: string;
  /** 标题 | 格子开始(秒) */
  times: string;
}

const COLS = 4;
const MAX_CELLS = 12;
const CELL_W = 74;
const CELL_H = 58;
const GAP = 8;

function PixelPicker({ params, playToken }: EffectProps<PixelPickerParams>) {
  const { t, sp, act } = useNvTime(params, playToken);
  const [headAt, cellAt] = cues(params.times, [0.15, 0.35]);
  const cells = list(params.cells).slice(0, MAX_CELLS);
  const n = cells.length;
  const pickIdx = clamp(Math.round(Number(params.pick) || 1) - 1, 0, Math.max(0, n - 1));
  const hops = cues(params.hopTimes, [1.2, 1.5, 1.8, 2.1]);

  // 高亮在格子里跳,最后一跳落在 pick
  let hi = -1;
  let lastHop = 0;
  hops.forEach((at, k) => {
    if (t < at) return;
    hi = k === hops.length - 1 ? pickIdx : Math.floor(rnd(k, 3) * Math.max(1, n));
    lastHop = at;
  });
  const landAt = hops[hops.length - 1];
  const landed = t >= landAt;
  const hopJ = jitter((t - lastHop) * sp, hi + 3, 3, 20, 12);
  const landP = act(landAt, 0.45);

  const plateJ = jitter(t * sp, 1, 4, 20, 10);
  const resultText = params.result?.trim() || "?";

  return (
    <NvRoot params={params} className="px ppk">
      <div
        className="px-plate ppk-plate"
        style={{ opacity: plateJ.o, transform: `translate(${px(plateJ.x)}, ${px(plateJ.y)})` }}
      >
        <div className="ppk-head" style={{ opacity: steps(act(headAt, 0.2), 3) }}>
          <i className="ppk-cursor" />
          <span>{params.title}</span>
        </div>
        <div className="ppk-main">
          <div className="ppk-grid" style={{ width: px(COLS * CELL_W + (COLS - 1) * GAP) }}>
            {cells.map((c, i) => {
              const j = jitter((t - cellAt - i * 0.05) * sp, i, 4, 18, 16);
              const on = i === hi;
              return (
                <div
                  key={i}
                  className={`ppk-cell ${on ? "is-hi" : ""} ${on && landed ? "is-pick" : ""}`}
                  style={{
                    width: px(CELL_W),
                    height: px(CELL_H),
                    opacity: j.on ? (landed && !on ? 0.4 : j.o) : 0,
                    transform: on && hopJ.on ? `translate(${px(hopJ.x)}, ${px(hopJ.y)})` : `translate(${px(j.x)}, ${px(j.y)})`,
                  }}
                >
                  {c}
                </div>
              );
            })}
          </div>
          <div className="ppk-side">
            <div className="ppk-result">
              <span className="ppk-rlabel">{params.resultLabel}</span>
              <div className="ppk-rbig">
                <PixelText k={4}>{landed ? resultText : "?"}</PixelText>
                {/* 结果揭晓:方格一块块散掉,露出底下的字 */}
                <PixelDither cols={10} rows={4} p={landed ? 1 - landP : 0} seed={3} frame={Math.floor(t * sp * 14)} color="var(--px-bg2)" />
              </div>
            </div>
            {params.note && (
              <div
                className="ppk-bubble"
                style={{
                  opacity: clamp01(act(landAt + 0.25, 0.15)),
                  transform: `scale(${steps(act(landAt + 0.25, 0.3), 4).toFixed(3)})`,
                }}
              >
                {params.note}
              </div>
            )}
          </div>
        </div>
      </div>
    </NvRoot>
  );
}

export const pixelPickerDef: EffectDef<PixelPickerParams> = {
  id: "pixel-picker",
  name: "PixelPicker",
  description: "像素网格选择器 · 一格一格抖着出现,高亮在格子间乱跳,最后落定一格:落定那格转强调色、其余变灰,右侧面板的 ? 抖动溶解成结果,气泡弹出 —— 讲「从一堆里挑/筛出一个」",
  tags: ["扫过点亮", "取景重构"],
  selfPosition: true,
  defaults: {
    ...NV_BASE_DEFAULTS,
    title: "从一堆里挑一个",
    cells: "一月|二月|三月|四月|五月|六月|七月|八月|九月|十月|十一月|十二月",
    pick: 7,
    hopTimes: "1.2|1.5|1.8|2.1",
    resultLabel: "结果",
    result: "就它",
    note: "挑中的就是这个",
    times: "0.15|0.35",
  },
  controls: nvControls([
    { key: "title", label: "面板标题", type: "text" },
    { key: "cells", label: "格子文字(| 分隔,最多 12 格)", type: "textarea", rows: 4 },
    { key: "pick", label: "最后落在第几格(1 起)", type: "range", min: 1, max: 12, step: 1 },
    { key: "hopTimes", label: "跳格秒(| 分隔,最后一跳落定)", type: "text" },
    { key: "resultLabel", label: "右侧面板小标题", type: "text" },
    { key: "result", label: "右侧大字(空 = 只出 ?)", type: "text" },
    { key: "note", label: "气泡文字(空 = 不要)", type: "text" },
    { key: "times", label: "卡点秒:标题|格子开始", type: "text" },
  ]),
  Component: PixelPicker,
};
