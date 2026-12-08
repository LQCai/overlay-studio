import type { EffectDef, EffectProps } from "../../types";
import {
  clamp01,
  cues,
  NV_BASE_DEFAULTS,
  NvRoot,
  nvControls,
  useNvTime,
  type NvBaseParams,
} from "./kit";
import { jitter, PixelDither, PixelText, steps } from "./pixelKit";

export interface PixelVerdictParams extends NvBaseParams {
  /** 左卡(前提) */
  a: string;
  /** 右卡(结论) */
  b: string;
  /** 结论大字 */
  verdict: string;
  /** 结论下小字(空 = 不要) */
  note: string;
  /** A | 箭头 | B | 打叉 | 结论(秒) */
  times: string;
}

/** 像素箭头:一格一格点亮,顺序 = 箭杆从左到右,再箭头 */
const ARROW: [number, number][] = [
  [0, 1], [1, 1], [2, 1], [3, 1], [4, 1],
  [5, 0], [5, 1], [5, 2],
  [6, 1],
];
const ARROW_W = 7;
const ARROW_H = 3;

function PixelVerdict({ params, playToken }: EffectProps<PixelVerdictParams>) {
  const { t, sp, act } = useNvTime(params, playToken);
  const [aAt, arrowAt, bAt, strikeAt, vAt] = cues(params.times, [0.3, 0.7, 1.0, 1.6, 2.2]);
  const aJ = jitter((t - aAt) * sp, 1, 4, 20, 12);
  const bJ = jitter((t - bAt) * sp, 2, 4, 20, 12);
  const plateJ = jitter(t * sp, 3, 4, 20, 10);
  const arrowN = Math.round(ARROW.length * steps(act(arrowAt, 0.4), ARROW.length));
  const strike = steps(act(strikeAt, 0.3), 4);
  const struck = strike > 0;
  const vP = act(vAt, 0.5);
  const vJ = jitter((t - vAt) * sp, 5, 4, 18, 14);
  const dim = struck ? 0.45 : 1;

  return (
    <NvRoot params={params} className="px pvd">
      <div
        className="px-plate pvd-plate"
        style={{ opacity: plateJ.o, transform: `translate(${plateJ.x}px, ${plateJ.y}px)` }}
      >
        <div className="pvd-row">
          <div className="pvd-box" style={{ opacity: aJ.on ? aJ.o * dim : 0, transform: `translate(${aJ.x}px, ${aJ.y}px)` }}>
            {params.a}
          </div>
          <div className="pvd-arrow">
            <svg width={ARROW_W * 14} height={ARROW_H * 14} viewBox={`0 0 ${ARROW_W} ${ARROW_H}`} shapeRendering="crispEdges" aria-hidden>
              {ARROW.map(([x, y], i) => (
                <rect key={i} x={x} y={y} width={1} height={1} fill="currentColor" opacity={i < arrowN ? dim : 0} />
              ))}
            </svg>
            {/* 打叉:两笔各按台阶长出来 */}
            {struck && (
              <div className="pvd-x">
                <i style={{ transform: `rotate(45deg) scaleX(${strike})` }} />
                <i style={{ transform: `rotate(-45deg) scaleX(${strike})` }} />
              </div>
            )}
          </div>
          <div className="pvd-box" style={{ opacity: bJ.on ? bJ.o * dim : 0, transform: `translate(${bJ.x}px, ${bJ.y}px)` }}>
            {params.b}
          </div>
        </div>
        <div className="pvd-verdict" style={{ opacity: vJ.on ? clamp01(vJ.o) : 0, transform: `translate(${vJ.x}px, ${vJ.y}px)` }}>
          <PixelText k={4}>{params.verdict}</PixelText>
          <PixelDither cols={22} rows={3} p={1 - vP} seed={5} frame={Math.floor(t * sp * 14)} color="var(--px-bg)" />
        </div>
        {params.note && (
          <div className="pvd-note" style={{ opacity: steps(act(vAt + 0.35, 0.2), 2) }}>
            {params.note}
          </div>
        )}
      </div>
    </NvRoot>
  );
}

export const pixelVerdictDef: EffectDef<PixelVerdictParams> = {
  id: "pixel-verdict",
  name: "PixelVerdict",
  description: "像素三段论证 · 左卡 → 像素箭头一格格点亮 → 右卡;到点箭头被红叉划掉、两张卡变灰,结论大字抖动溶解着砸下来 —— 讲「这条路走不通 / 这个推理不成立」",
  tags: ["对撞并置", "逐条落位"],
  selfPosition: true,
  defaults: {
    ...NV_BASE_DEFAULTS,
    a: "前提",
    b: "结论",
    verdict: "推不出来",
    note: "箭头这一步不成立",
    times: "0.3|0.7|1.0|1.6|2.2",
  },
  controls: nvControls([
    { key: "a", label: "左卡(前提)", type: "text" },
    { key: "b", label: "右卡(结论)", type: "text" },
    { key: "verdict", label: "结论大字", type: "text" },
    { key: "note", label: "结论下小字(空 = 不要)", type: "text" },
    { key: "times", label: "卡点秒:A|箭头|B|打叉|结论", type: "text" },
  ]),
  Component: PixelVerdict,
};
