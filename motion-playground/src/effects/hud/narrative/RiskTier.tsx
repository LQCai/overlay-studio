import type { EffectDef, EffectProps } from "../../types";
import {
  clamp01,
  cues,
  lerp,
  list,
  num,
  NV_BASE_DEFAULTS,
  NvKicker,
  NvRoot,
  nvControls,
  outBack,
  outCubic,
  px,
  useNvTime,
  type NvBaseParams,
} from "./kit";

export interface RiskTierParams extends NvBaseParams {
  /** 眉标英文 */
  kickerEn: string;
  /** 眉标中文 */
  kickerZh: string;
  /** 主轨道名 */
  label: string;
  /** 主轨道各段水位 0–1(| 分隔) */
  levels: string;
  /** 主轨道各段起始秒(| 分隔) */
  times: string;
  /** 对比轨道名(空 = 不要) */
  labelB: string;
  /** 对比轨道各段水位 0–1(| 分隔) */
  levelsB: string;
  /** 对比轨道各段起始秒(| 分隔) */
  timesB: string;
  /** 低风险线位置(0–1) */
  lowAt: number;
  /** 低风险线标签 */
  lowLabel: string;
  /** 高风险线位置(0–1) */
  highAt: number;
  /** 高风险线标签 */
  highLabel: string;
  /** 低风险去向 */
  outLow: string;
  /** 高风险去向 */
  outHigh: string;
  /** 推高动作标签(空 = 不要) */
  push: string;
  /** 推高出现秒 */
  pushAt: string;
  /** 底部小字(空 = 不要) */
  note: string;
}

/** 水位:第一段从 0 长到 levels[0],之后每段在 times[i] 用 0.7s 过渡到 levels[i] */
function levelAt(t: number, levels: number[], times: number[], act: (at: number, dur: number) => number) {
  if (!levels.length) return 0;
  let idx = 0;
  for (let i = 0; i < levels.length; i++) if (t >= (times[i] ?? 0)) idx = i;
  const from = idx === 0 ? 0 : levels[idx - 1];
  return lerp(from, levels[idx], outCubic(act(times[idx] ?? 0, 0.7)));
}

function Track({
  name,
  level,
  inP,
  lowAt,
  highAt,
  lowLabel,
  highLabel,
  outLow,
  outHigh,
  push,
  pushP,
}: {
  name: string;
  level: number;
  inP: number;
  lowAt: number;
  highAt: number;
  lowLabel: string;
  highLabel: string;
  outLow: string;
  outHigh: string;
  push?: string;
  pushP?: number;
}) {
  const zone = level >= highAt ? 2 : level >= lowAt ? 1 : 0;
  return (
    <div className="nv-rt-row" style={{ opacity: inP, transform: `translateY(${px(18 * (1 - inP))})` }}>
      <div className="nv-rt-head">
        <span className="nv-rt-name">{name}</span>
        {push && (
          <b className="nv-rt-push" style={{ opacity: clamp01((pushP ?? 0) * 2), transform: `scale(${Math.max(0, pushP ?? 0).toFixed(3)})` }}>
            ▲ {push}
          </b>
        )}
      </div>
      <div className="nv-rt-track">
        <i className={`nv-rt-fill ${zone === 2 ? "is-high" : zone === 1 ? "is-low" : ""}`} style={{ width: `${(level * 100).toFixed(2)}%` }} />
        <span className="nv-rt-mark" style={{ left: `${(lowAt * 100).toFixed(2)}%` }}>
          <em>{lowLabel}</em>
        </span>
        <span className="nv-rt-mark" style={{ left: `${(highAt * 100).toFixed(2)}%` }}>
          <em>{highLabel}</em>
        </span>
      </div>
      <div className="nv-rt-outs">
        <span className={`nv-rt-out ${zone === 1 ? "is-on" : ""}`}>{outLow}</span>
        <span className={`nv-rt-out ${zone === 2 ? "is-on" : ""}`}>{outHigh}</span>
      </div>
    </div>
  );
}

function RiskTier({ params, playToken }: EffectProps<RiskTierParams>) {
  const { t, act } = useNvTime(params, playToken);
  const lowAt = num(params.lowAt, 0.35);
  const highAt = num(params.highAt, 0.7);
  const levels = list(params.levels).map(Number).filter(Number.isFinite);
  const times = list(params.times).map(Number).filter(Number.isFinite);
  const levelsB = list(params.levelsB).map(Number).filter(Number.isFinite);
  const timesB = list(params.timesB).map(Number).filter(Number.isFinite);
  const [pushAt] = cues(params.pushAt, [times[times.length - 1] ?? 6]);
  const plateIn = outCubic(act(0, 0.45));
  const pushP = outBack(act(pushAt, 0.4));

  return (
    <NvRoot params={params} className="nv-rt">
      <div className="nv-rt-plate" style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}>
        <NvKicker en={params.kickerEn} zh={params.kickerZh} />
        <Track
          name={params.label}
          level={levelAt(t, levels, times, act)}
          inP={outCubic(act(times[0] ?? 0.3, 0.4))}
          lowAt={lowAt}
          highAt={highAt}
          lowLabel={params.lowLabel}
          highLabel={params.highLabel}
          outLow={params.outLow}
          outHigh={params.outHigh}
          push={params.push || undefined}
          pushP={pushP}
        />
        {params.labelB && (
          <Track
            name={params.labelB}
            level={levelAt(t, levelsB, timesB, act)}
            inP={outCubic(act(timesB[0] ?? 1.2, 0.4))}
            lowAt={lowAt}
            highAt={highAt}
            lowLabel={params.lowLabel}
            highLabel={params.highLabel}
            outLow={params.outLow}
            outHigh={params.outHigh}
          />
        )}
        {params.note && (
          <div className="nv-rt-note" style={{ opacity: outCubic(act(pushAt + 0.4, 0.4)) }}>{params.note}</div>
        )}
      </div>
    </NvRoot>
  );
}

export const riskTierDef: EffectDef<RiskTierParams> = {
  id: "risk-tier",
  name: "RiskTier",
  description: "风险分级轨道 · 一条水位轨道按卡点涨落,低风险线/高风险线画在轨道上,水位过哪条线就点亮对应的去向(人工复审 / 直接审核);可加第二条对比轨道看两个对象的基线差,也可在到点弹一个「推高」标签 —— 讲「按置信度分级、谁被推到了哪一档」",
  tags: ["生长描画", "扫过点亮"],
  selfPosition: true,
  defaults: {
    ...NV_BASE_DEFAULTS,
    kickerEn: "TIER",
    kickerZh: "按置信度分级",
    label: "这条链接",
    levels: "0.2|0.85|0.45|0.8",
    times: "0.3|2.1|3.7|9",
    labelB: "",
    levelsB: "",
    timesB: "",
    lowAt: 0.35,
    lowLabel: "低风险",
    highAt: 0.7,
    highLabel: "高风险",
    outLow: "人工复审",
    outHigh: "直接审核",
    push: "操作",
    pushAt: "9",
    note: "过线就换一档去向",
  },
  controls: nvControls([
    { key: "kickerEn", label: "眉标英文", type: "text" },
    { key: "kickerZh", label: "眉标中文", type: "text" },
    { key: "label", label: "主轨道名", type: "text" },
    { key: "levels", label: "主轨道各段水位 0–1(| 分隔)", type: "text" },
    { key: "times", label: "主轨道各段起始秒(| 分隔)", type: "text" },
    { key: "labelB", label: "对比轨道名(空 = 不要)", type: "text" },
    { key: "levelsB", label: "对比轨道各段水位 0–1(| 分隔)", type: "text" },
    { key: "timesB", label: "对比轨道各段起始秒(| 分隔)", type: "text" },
    { key: "lowAt", label: "低风险线位置(0–1)", type: "range", min: 0, max: 1, step: 0.05 },
    { key: "lowLabel", label: "低风险线标签", type: "text" },
    { key: "highAt", label: "高风险线位置(0–1)", type: "range", min: 0, max: 1, step: 0.05 },
    { key: "highLabel", label: "高风险线标签", type: "text" },
    { key: "outLow", label: "低风险去向", type: "text" },
    { key: "outHigh", label: "高风险去向", type: "text" },
    { key: "push", label: "推高动作标签(空 = 不要)", type: "text" },
    { key: "pushAt", label: "推高出现秒", type: "text" },
    { key: "note", label: "底部小字(空 = 不要)", type: "text" },
  ]),
  Component: RiskTier,
};
