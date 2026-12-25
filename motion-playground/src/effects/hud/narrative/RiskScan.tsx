import type { EffectDef, EffectProps } from "../../types";
import {
  clamp,
  clamp01,
  cues,
  lerp,
  list,
  num,
  NV_BASE_DEFAULTS,
  NvKicker,
  NvRoot,
  nvControls,
  outCubic,
  px,
  springAt,
  useNvTime,
  type NvBaseParams,
} from "./kit";

export interface RiskScanParams extends NvBaseParams {
  /** 眉标英文 */
  kickerEn: string;
  /** 眉标中文 */
  kickerZh: string;
  /** 扫描对象(| 分隔,2–6 个) */
  cells: string;
  /** 命中的第几格(1 起,| 分隔可多格;空 = 全部通过) */
  hits: string;
  /** 命中标签(空 = 不要) */
  hitLabel: string;
  /** 仪表名 */
  meterLabel: string;
  /** 起始水位(0–1) */
  meterFrom: number;
  /** 拉高后的水位(0–1) */
  meterTo: number;
  /** 卡点秒:扫描开始|命中|拉高 */
  times: string;
  /** 底部小字(空 = 不要) */
  note: string;
}

const MAX_CELLS = 6;

function RiskScan({ params, playToken }: EffectProps<RiskScanParams>) {
  const { t, sp, act } = useNvTime(params, playToken);
  const [scanAt, hitAt, spikeAt] = cues(params.times, [0.6, 4, 7]);
  const cells = list(params.cells).slice(0, MAX_CELLS);
  const n = cells.length;
  const hitSet = new Set(
    list(params.hits).map((x) => clamp(Math.round(Number(x)) - 1, 0, Math.max(0, n - 1))),
  );
  const cols = n <= 2 ? Math.max(1, n) : n <= 4 ? 2 : 3;
  const scanP = clamp01((t - scanAt) / Math.max(0.2, hitAt - scanAt));
  const scanning = t >= scanAt && t < hitAt;
  const hitP = act(hitAt, 0.5);
  const level = lerp(num(params.meterFrom, 0.2), num(params.meterTo, 0.85), outCubic(act(spikeAt, 0.9)));
  const hot = t >= spikeAt;
  const plateIn = outCubic(act(0, 0.45));

  return (
    <NvRoot params={params} className="nv-rs">
      <div className="nv-rs-plate" style={{ opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}>
        <NvKicker en={params.kickerEn} zh={params.kickerZh} />
        <div className="nv-rs-grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {cells.map((c, i) => {
            const inP = outCubic(act(0.12 + i * 0.07, 0.35));
            const scanned = clamp01(scanP * n - i);
            const isHit = hitSet.has(i);
            const pop = isHit ? springAt((t - hitAt) * sp, 20, 8) : 0;
            const dim = hitP > 0 && !isHit ? 1 - 0.55 * hitP : 1;
            return (
              <div
                key={i}
                className={`nv-rs-cell ${isHit && hitP > 0 ? "is-hit" : ""}`}
                style={{
                  opacity: inP * dim,
                  transform: `translateY(${px(16 * (1 - inP))}) scale(${(isHit ? 0.94 + 0.06 * pop : 1).toFixed(4)})`,
                }}
              >
                <span className="nv-rs-name">{c}</span>
                <i className="nv-rs-tick" style={{ opacity: scanned, transform: `scale(${scanned.toFixed(3)})` }}>✓</i>
                {isHit && params.hitLabel && (
                  <b className="nv-rs-tag" style={{ opacity: clamp01(hitP * 2), transform: `scale(${Math.max(0, pop).toFixed(3)})` }}>
                    {params.hitLabel}
                  </b>
                )}
              </div>
            );
          })}
          {scanning && <div className="nv-rs-beam" style={{ top: `${(scanP * 100).toFixed(2)}%` }} />}
        </div>
        <div className="nv-rs-meter">
          <span className="nv-rs-mlabel">{params.meterLabel}</span>
          <div className="nv-rs-track">
            <i className={`nv-rs-fill ${hot ? "is-hot" : ""}`} style={{ width: `${(level * 100).toFixed(2)}%` }} />
          </div>
        </div>
        {params.note && (
          <div className="nv-rs-note" style={{ opacity: outCubic(act(spikeAt + 0.35, 0.4)) }}>{params.note}</div>
        )}
      </div>
    </NvRoot>
  );
}

export const riskScanDef: EffectDef<RiskScanParams> = {
  id: "risk-scan",
  name: "RiskScan",
  description: "风险扫描命中 · 一排素材格被扫描线逐个扫过、扫过的打勾;到点命中的格子转强调色并弹出标签,其余变灰;下方置信度条同时被拉高 —— 讲「机器扫了哪些东西、命中了什么、风险值怎么被推上去」",
  tags: ["扫过点亮", "生长描画"],
  selfPosition: true,
  defaults: {
    ...NV_BASE_DEFAULTS,
    kickerEn: "SCAN",
    kickerZh: "机器识别范围",
    cells: "文案|图片|视频|聊天",
    hits: "2",
    hitLabel: "命中",
    meterLabel: "风险置信度",
    meterFrom: 0.2,
    meterTo: 0.85,
    times: "0.6|4|7",
    note: "命中之后风险值被拉高",
  },
  controls: nvControls([
    { key: "kickerEn", label: "眉标英文", type: "text" },
    { key: "kickerZh", label: "眉标中文", type: "text" },
    { key: "cells", label: "扫描对象(| 分隔,2–6 个)", type: "textarea", rows: 3 },
    { key: "hits", label: "命中的第几格(1 起,| 分隔可多格;空 = 全部通过)", type: "text" },
    { key: "hitLabel", label: "命中标签(空 = 不要)", type: "text" },
    { key: "meterLabel", label: "仪表名", type: "text" },
    { key: "meterFrom", label: "起始水位(0–1)", type: "range", min: 0, max: 1, step: 0.05 },
    { key: "meterTo", label: "拉高后水位(0–1)", type: "range", min: 0, max: 1, step: 0.05 },
    { key: "times", label: "卡点秒:扫描开始|命中|拉高", type: "text" },
    { key: "note", label: "底部小字(空 = 不要)", type: "text" },
  ]),
  Component: RiskScan,
};
