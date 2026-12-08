import type { EffectDef, EffectProps } from "../../types";
import {
  clamp,
  cues,
  inOutCubic,
  lerp,
  list,
  NV_STAGE_DEFAULTS,
  NvStage,
  nvStageControls,
  outCubic,
  px,
  rich,
  useNvTime,
  type NvBaseParams,
} from "./kit";

export interface StagePanelParams extends NvBaseParams {
  /** 标题行英文(等宽大写) */
  titleEn: string;
  /** 标题行中文 */
  titleZh: string;
  /** 右上角编号 */
  no: string;
  /** 细网格背景 */
  grid: boolean;
  /** 面板里的要点(| 分隔,空 = 只当容器,别的卡叠在上面) */
  items: string;
  /** 面板宽 / 高(舞台像素) */
  w: number;
  h: number;
  /** 标题行 | 编号 | 光束(秒) */
  times: string;
  /** 每条要点进场秒(| 分隔) */
  itemTimes: string;
}

const MAX_ITEMS = 6;

function StagePanel({ params, playToken }: EffectProps<StagePanelParams>) {
  const { act } = useNvTime(params, playToken);
  const [headAt, noAt, sweepAt] = cues(params.times, [0.2, 0.5, 0.9]);
  const items = list(params.items).slice(0, MAX_ITEMS);
  const itemAt = cues(params.itemTimes, items.map((_, i) => 1.4 + i * 0.6));
  const w = clamp(Number(params.w) || 1180, 480, 1760);
  const h = clamp(Number(params.h) || 660, 300, 960);

  const pin = outCubic(act(0, 0.5));
  const head = outCubic(act(headAt, 0.4));
  const en = params.titleEn ?? "";
  const enShown = en.slice(0, Math.round(en.length * outCubic(act(headAt, 0.45))));
  const noOn = act(noAt, 0.25) > 0;
  const sweep = act(sweepAt, 0.9);
  const sweepOn = sweep > 0 && sweep < 1;

  return (
    <NvStage params={params} className="sp">
      <div
        className="sp-panel"
        style={{
          width: px(w),
          height: px(h),
          opacity: pin,
          transform: `translateY(${px(28 * (1 - pin))}) scale(${(0.97 + 0.03 * pin).toFixed(4)})`,
        }}
      >
        {params.grid !== false && <div className="sp-grid" style={{ opacity: outCubic(act(0.15, 0.6)) }} />}
        <div className="sp-head">
          <i className="sp-dot" />
          <span className="sp-en">{enShown}</span>
          {params.titleZh && (
            <span className="sp-zh" style={{ opacity: head }}>
              {params.titleZh}
            </span>
          )}
          <span className="sp-no" style={{ opacity: noOn ? 1 : 0 }}>
            No.{params.no}
          </span>
        </div>
        <div className="sp-body">
          {items.map((it, i) => {
            const p = outCubic(act(itemAt[i], 0.45));
            return (
              <div key={i} className="sp-item" style={{ opacity: p, transform: `translateY(${px(16 * (1 - p))})` }}>
                <i className="sp-mark" />
                <span>{rich(it)}</span>
              </div>
            );
          })}
        </div>
        {/* 斜向光束:整条从左扫到右,扫完就消失 */}
        <div
          className="sp-sweep"
          style={{
            opacity: sweepOn ? 1 : 0,
            transform: `translateX(${px(lerp(-0.3, 1.3, inOutCubic(sweep)) * w)}) skewX(-18deg)`,
          }}
        />
      </div>
    </NvStage>
  );
}

export const stagePanelDef: EffectDef<StagePanelParams> = {
  id: "stage-panel",
  name: "StagePanel",
  description: "面板容器 · 深色圆角板铺一块区域:顶部「EN · 中文」标题行 + 右上编号,细网格底纹,斜向光束扫过一遍,板内要点逐条上浮。空着就是一块容器,别的卡叠在上面做全屏讲解",
  tags: ["逐条落位", "扫过点亮"],
  selfPosition: true,
  defaults: {
    ...NV_STAGE_DEFAULTS,
    titleEn: "TREND",
    titleZh: "这一段讲什么",
    no: "001",
    grid: true,
    items: "第一句要点写在这|第二句接着写|第三条是结论",
    w: 1180,
    h: 660,
    times: "0.2|0.5|0.9",
    itemTimes: "1.4|2.0|2.6",
  },
  controls: nvStageControls([
    { key: "titleEn", label: "标题行英文(等宽大写)", type: "text" },
    { key: "titleZh", label: "标题行中文", type: "text" },
    { key: "no", label: "右上编号", type: "text" },
    { key: "grid", label: "细网格底纹", type: "toggle" },
    { key: "items", label: "板内要点(| 分隔,最多 6 条;空 = 只当容器)", type: "textarea", rows: 4 },
    { key: "w", label: "面板宽", type: "range", min: 480, max: 1760, step: 20, unit: "px" },
    { key: "h", label: "面板高", type: "range", min: 300, max: 960, step: 20, unit: "px" },
    { key: "times", label: "卡点秒:标题行|编号|光束", type: "text" },
    { key: "itemTimes", label: "每条要点进场秒(| 分隔)", type: "text" },
  ]),
  Component: StagePanel,
};
