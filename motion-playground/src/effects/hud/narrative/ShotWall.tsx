import type { EffectDef, EffectProps } from "../../types";
import { MediaImg } from "../MediaImg";
import { useStageGeom } from "../../../overlay/StageContext";
import {
  clamp,
  clamp01,
  cues,
  lerp,
  list,
  num,
  NV_STAGE_DEFAULTS,
  NvStage,
  nvStageControls,
  outBack,
  outCubic,
  px,
  rich,
  secList,
  useNvTime,
  type NvBaseParams,
} from "./kit";
import { rnd } from "./pixelKit";

export interface ShotWallParams extends NvBaseParams {
  /** 截图张数 */
  count: number;
  /** 每行几张 */
  cols: number;
  /** 截图素材路径(| 或换行分隔;留空 = 占位截图) */
  images: string;
  /** 每张截图下的小字(| 分隔,可留空) */
  labels: string;
  /** 中心金句 */
  quote: string;
  /** 金句下小字(空 = 不要) */
  quoteSub: string;
  /** 叠压后的随机旋转(度) */
  tilt: number;
  /** 镜头推移(0 = 不动) */
  push: number;
  /** 墙铺开 | 金句牌(秒) */
  times: string;
  /** 退场秒(空 = 不退场) */
  exitAt: string;
}

/** 卡片比格子大一圈 → 层层叠压 */
const OVERLAP = 1.1;
const GAP = 24;
const STAGGER = 0.07;

function ShotWall({ params, playToken }: EffectProps<ShotWallParams>) {
  const { t, sp, act } = useNvTime(params, playToken);
  const g = useStageGeom();
  const [wallAt, quoteAt] = cues(params.times, [0.1, 1.4]);
  const exitAt = secList(params.exitAt)[0];
  const count = clamp(Math.round(num(params.count, 10)), 4, 16);
  const cols = clamp(Math.round(num(params.cols, 4)), 2, 6);
  const rows = Math.ceil(count / cols);
  const tilt = clamp(num(params.tilt, 4), 0, 10);
  const push = clamp(num(params.push, 0.5), 0, 1);
  const imgs = list(params.images);
  const labels = list(params.labels);

  const cw = (g.SW - GAP * (cols + 1)) / cols;
  const ch = (g.SH - GAP * (rows + 1)) / rows;
  const cardW = cw * OVERLAP;
  const cardH = ch * OVERLAP;

  const drift = clamp01((t * sp) / 8);
  const ex = exitAt === undefined ? 0 : act(exitAt, 0.5);
  const q = outCubic(act(quoteAt, 0.5));
  const wallScale = (1 + 0.06 * push * drift) * (1 + 0.14 * ex);

  return (
    <NvStage params={params} className="sw">
      <div
        className="sw-wall"
        style={{
          opacity: 1 - ex,
          transform: `scale(${wallScale.toFixed(4)})`,
          filter: ex > 0 ? `blur(${px(14 * ex)})` : undefined,
        }}
      >
        {Array.from({ length: count }, (_, i) => {
          const c = i % cols;
          const r = Math.floor(i / cols);
          const x = GAP + c * (cw + GAP) - (cardW - cw) / 2;
          const y = GAP + r * (ch + GAP) - (cardH - ch) / 2;
          const rot = (rnd(i, 1) - 0.5) * 2 * tilt;
          const p = outCubic(act(wallAt + i * STAGGER, 0.55));
          // 从中心往外飞进来:起点 = 远离中心的方向
          const cx = x + cardW / 2 - g.SW / 2;
          const cy = y + cardH / 2 - g.SH / 2;
          return (
            <div
              key={i}
              className="sw-card"
              style={{
                left: px(x),
                top: px(y),
                width: px(cardW),
                height: px(cardH),
                opacity: clamp01(p * 1.6),
                transform: `translate(${px(cx * 0.38 * (1 - p))}, ${px(cy * 0.38 * (1 - p))}) rotate(${rot.toFixed(2)}deg) scale(${(0.72 + 0.28 * p).toFixed(4)})`,
                filter: p < 1 ? `blur(${px(12 * (1 - p))})` : undefined,
              }}
            >
              <div className="sw-bar">
                <i />
                <i />
                <i />
              </div>
              <div className="sw-screen">
                {imgs[i] ? (
                  <MediaImg src={imgs[i]} className="sw-img" />
                ) : (
                  <>
                    <i
                      className="sw-hero"
                      style={{ background: `hsl(${Math.round(rnd(i, 2) * 360)} 45% 52% / 0.32)` }}
                    >
                      <span className="sw-ph">{String(i + 1).padStart(2, "0")}</span>
                    </i>
                    <i className="sw-ln" style={{ width: `${Math.round(48 + 40 * rnd(i, 3))}%` }} />
                    <i className="sw-ln" style={{ width: `${Math.round(22 + 30 * rnd(i, 4))}%` }} />
                  </>
                )}
              </div>
              {labels[i] && <div className="sw-cap">{labels[i]}</div>}
            </div>
          );
        })}
      </div>
      <div className="sw-dim" style={{ opacity: (0.45 * q).toFixed(3) }} />
      {params.quote && (
        <div
          className="sw-quote"
          style={{
            opacity: clamp01(q * 2.2),
            transform: `translateY(${px(lerp(-70, 0, q))}) scale(${lerp(1.3, 1, outBack(act(quoteAt, 0.5), 1.4)).toFixed(4)})`,
          }}
        >
          <div className="sw-quote-text">{rich(params.quote)}</div>
          {params.quoteSub && <div className="sw-quote-sub">{params.quoteSub}</div>}
        </div>
      )}
    </NvStage>
  );
}

export const shotWallDef: EffectDef<ShotWallParams> = {
  id: "shot-wall",
  name: "ShotWall",
  description: "截图墙 · 整屏:截图卡从模糊里朝中心飞入、层层叠压带轻微旋转,整面墙缓慢推近;到点压暗墙面,中心砸下一块深色圆角牌写金句 —— 开场「一堆素材 / 一堆截图」",
  tags: ["聚散飞行", "3D 浮屏"],
  selfPosition: true,
  defaults: {
    ...NV_STAGE_DEFAULTS,
    backdrop: "dim",
    accent: "yellow",
    count: 10,
    cols: 4,
    images: "",
    labels: "",
    quote: "一句话金句",
    quoteSub: "压在截图墙中间",
    tilt: 4,
    push: 0.5,
    times: "0.1|1.4",
    exitAt: "",
  },
  controls: nvStageControls([
    { key: "count", label: "截图张数", type: "range", min: 4, max: 16, step: 1 },
    { key: "cols", label: "每行几张", type: "range", min: 2, max: 6, step: 1 },
    { key: "images", label: "截图素材路径(| 或换行分隔;留空 = 占位截图)", type: "textarea", rows: 3 },
    { key: "labels", label: "每张截图下的小字(| 分隔,可留空)", type: "text" },
    { key: "quote", label: "中心金句(可用 *重点*)", type: "text" },
    { key: "quoteSub", label: "金句下小字(空 = 不要)", type: "text" },
    { key: "tilt", label: "叠压旋转幅度", type: "range", min: 0, max: 10, step: 0.5, unit: "°" },
    { key: "push", label: "镜头推移(0 = 不动)", type: "range", min: 0, max: 1, step: 0.1 },
    { key: "times", label: "卡点秒:墙铺开|金句牌", type: "text" },
    { key: "exitAt", label: "退场秒(空 = 不退场;放大 + 模糊)", type: "text" },
  ]),
  Component: ShotWall,
};
