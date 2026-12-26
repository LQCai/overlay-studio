import type { EffectDef, EffectProps } from "../../types";
import { MediaImg } from "../MediaImg";
import { useStageGeom } from "../../../overlay/StageContext";
import {
  clamp,
  clamp01,
  lerp,
  list,
  num,
  NV_STAGE_DEFAULTS,
  NvStage,
  nvStageControls,
  px,
  secList,
  useNvTime,
  type NvBaseParams,
} from "./kit";
import { rnd } from "./pixelKit";

export interface ImageBarrageParams extends NvBaseParams {
  /** 截图素材路径(| 或换行分隔;留空 = 占位图) */
  images: string;
  /** 铺满范围 */
  area: "full" | "top" | "bottom" | "left" | "right";
  /** 弹道行数 */
  rows: number;
  /** 飞入方向 */
  dir: "rtl" | "ltr" | "alt";
  /** 单张宽度占区域宽的比例 */
  size: number;
  /** 相邻两张的叠压比例 */
  overlap: number;
  /** 截图裁切方式 */
  fit: "cover" | "contain";
  /** 随机旋转幅度(度) */
  tilt: number;
  /** 第一张起飞秒 */
  at: number;
  /** 每张飞入间隔(秒) */
  gap: number;
  /** 单张飞入时长(秒) */
  fly: number;
  /** 落位冲击强度 */
  impact: number;
  /** 铺满后镜头推近 */
  push: number;
  /** 退场秒(空 = 不退场) */
  exitAt: string;
}

/** 起飞后急刹:越接近落点越慢,落地那一下几乎不动 */
const outQuart = (p: number) => 1 - Math.pow(1 - clamp01(p), 4);

/** 落地后的衰减回弹:dt 秒时偏离 0 多少(第一下最重) */
const bounceAt = (dt: number) => (dt <= 0 ? 0 : Math.exp(-dt * 9) * Math.cos(dt * 24));

function areaRect(area: string, SW: number, SH: number) {
  switch (area) {
    case "top":
      return { x: 0, y: 0, w: SW, h: SH / 2 };
    case "bottom":
      return { x: 0, y: SH / 2, w: SW, h: SH / 2 };
    case "left":
      return { x: 0, y: 0, w: SW / 2, h: SH };
    case "right":
      return { x: SW / 2, y: 0, w: SW / 2, h: SH };
    default:
      return { x: 0, y: 0, w: SW, h: SH };
  }
}

function ImageBarrage({ params, playToken }: EffectProps<ImageBarrageParams>) {
  const { t, sp, act } = useNvTime(params, playToken);
  const g = useStageGeom();
  const A = areaRect(params.area, g.SW, g.SH);
  const rows = clamp(Math.round(num(params.rows, 4)), 2, 8);
  const dir = params.dir === "rtl" || params.dir === "ltr" ? params.dir : "alt";
  const size = clamp(num(params.size, 0.3), 0.15, 0.6);
  const overlap = clamp(num(params.overlap, 0.35), 0, 0.7);
  const fit = params.fit === "contain" ? "contain" : "cover";
  const tilt = clamp(num(params.tilt, 3), 0, 8);
  const at = Math.max(0, num(params.at, 0.1));
  const gap = clamp(num(params.gap, 0.12), 0.02, 1);
  const fly = clamp(num(params.fly, 0.5), 0.15, 2);
  const impact = clamp(num(params.impact, 0.6), 0, 1);
  const push = clamp(num(params.push, 0.5), 0, 1);
  const exitAt = secList(params.exitAt)[0];
  const imgs = list(params.images);

  const cardW = A.w * size;
  const laneH = A.h / rows;
  // 卡片比弹道高出一圈:上下两行互相咬住,才有"糊满一面"的密度
  const cardH = Math.min(cardW * 0.62, laneH * 1.35);
  const step = cardW * (1 - overlap);
  const perLane = Math.max(1, Math.ceil((A.w - cardW) / step) + 1);
  const n = rows * perLane;

  // 卡点(at / gap)不随速度变;飞入时长按速度缩放,落地时刻跟着缩放
  const landT = (i: number) => at + i * gap + fly / sp;
  const fullDt = t - landT(n - 1);
  const ex = exitAt === undefined ? 0 : act(exitAt, 0.5);
  const wallScale = (1 + 0.05 * impact * bounceAt(fullDt) + 0.06 * push * clamp01(fullDt / 8)) * (1 + 0.14 * ex);
  const shake = fullDt > 0 ? 6 * impact * Math.exp(-fullDt * 9) * Math.sin(fullDt * 26) : 0;

  return (
    <NvStage params={params} className="ib">
      <div
        className="ib-wall"
        style={{
          opacity: 1 - ex,
          transformOrigin: `${px(A.x + A.w / 2)} ${px(A.y + A.h / 2)}`,
          transform: `translate(${px(shake)}, 0) scale(${wallScale.toFixed(4)})`,
          filter: ex > 0 ? `blur(${px(14 * ex)})` : undefined,
        }}
      >
        <div
          className="ib-area"
          style={{
            left: px(A.x),
            top: px(A.y),
            width: px(A.w),
            height: px(A.h),
            // 只铺半边时当弹幕窗口用:图不许漫到另一半去盖住人脸
            overflow: params.area && params.area !== "full" ? "hidden" : undefined,
          }}
        >
          {Array.from({ length: n }, (_, i) => {
            const r = i % rows;
            const k = Math.floor(i / rows);
            const fromRight = dir === "rtl" || (dir === "alt" && r % 2 === 0);
            const finalX = fromRight ? A.x + k * step : A.x + A.w - cardW - k * step;
            const startX = fromRight ? A.x + A.w + 120 : A.x - cardW - 120;
            const p = act(at + i * gap, fly);
            const b = impact * 0.14 * bounceAt(t - landT(i));
            const src = imgs.length ? imgs[i % imgs.length] : "";
            return (
              <div
                key={i}
                className="ib-card"
                style={{
                  left: px(lerp(startX, finalX, outQuart(p))),
                  top: px(A.y + (r + 0.5) * laneH - cardH / 2 + (rnd(i, 2) - 0.5) * laneH * 0.18),
                  width: px(cardW),
                  height: px(cardH),
                  opacity: clamp01(p * 3),
                  transform: `rotate(${((rnd(i, 1) - 0.5) * 2 * tilt).toFixed(2)}deg) scale(${((1 + 0.25 * (1 - p)) * (1 + b)).toFixed(4)}, ${(1 + b).toFixed(4)})`,
                  filter: p < 1 ? `blur(${px(10 * (1 - p))})` : undefined,
                }}
              >
                {src ? (
                  <MediaImg src={src} className={fit === "contain" ? "ib-img is-contain" : "ib-img"} />
                ) : (
                  <>
                    <i
                      className="ib-ph-hero"
                      style={{ background: `hsl(${Math.round(rnd(i, 3) * 360)} 45% 52% / 0.32)` }}
                    >
                      <span className="ib-ph-num">{String(i + 1).padStart(2, "0")}</span>
                    </i>
                    <i className="ib-ph-ln" style={{ width: `${Math.round(48 + 40 * rnd(i, 4))}%` }} />
                    <i className="ib-ph-ln" style={{ width: `${Math.round(22 + 30 * rnd(i, 5))}%` }} />
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </NvStage>
  );
}

export const imageBarrageDef: EffectDef<ImageBarrageParams> = {
  id: "image-barrage",
  name: "ImageBarrage",
  description: "图片弹幕 · 整屏/区域:截图沿多条弹道从一侧高速飞入、带运动模糊,刹停后一张压一张叠起来直到铺满,铺满瞬间镜头一顿再缓慢推近 —— 开场/转场「看这一堆」",
  tags: ["聚散飞行", "堆叠累积"],
  selfPosition: true,
  defaults: {
    ...NV_STAGE_DEFAULTS,
    backdrop: "dim",
    accent: "yellow",
    images: "",
    area: "full",
    rows: 4,
    dir: "alt",
    size: 0.3,
    overlap: 0.35,
    fit: "cover",
    tilt: 3,
    at: 0.1,
    gap: 0.12,
    fly: 0.5,
    impact: 0.6,
    push: 0.5,
    exitAt: "",
  },
  controls: nvStageControls([
    { key: "images", label: "截图(可多选上传;留空 = 占位图)", type: "images" },
    {
      key: "area",
      label: "铺满范围",
      type: "select",
      options: [
        { label: "整屏", value: "full" },
        { label: "上半", value: "top" },
        { label: "下半", value: "bottom" },
        { label: "左半", value: "left" },
        { label: "右半", value: "right" },
      ],
    },
    { key: "rows", label: "弹道行数", type: "range", min: 2, max: 8, step: 1 },
    {
      key: "dir",
      label: "飞入方向",
      type: "select",
      options: [
        { label: "从右往左", value: "rtl" },
        { label: "从左往右", value: "ltr" },
        { label: "逐行交替", value: "alt" },
      ],
    },
    { key: "size", label: "单张宽度(占区域宽)", type: "range", min: 0.15, max: 0.6, step: 0.05 },
    { key: "overlap", label: "相邻叠压比例", type: "range", min: 0, max: 0.7, step: 0.05 },
    {
      key: "fit",
      label: "截图裁切",
      type: "select",
      options: [
        { label: "铺满裁切", value: "cover" },
        { label: "完整显示", value: "contain" },
      ],
    },
    { key: "tilt", label: "随机旋转幅度", type: "range", min: 0, max: 8, step: 0.5, unit: "°" },
    { key: "at", label: "第一张起飞(秒)", type: "range", min: 0, max: 3, step: 0.05, unit: "s" },
    { key: "gap", label: "每张飞入间隔(秒)", type: "range", min: 0.03, max: 0.5, step: 0.01, unit: "s" },
    { key: "fly", label: "单张飞入时长(秒)", type: "range", min: 0.2, max: 1.2, step: 0.05, unit: "s" },
    { key: "impact", label: "落位冲击强度", type: "range", min: 0, max: 1, step: 0.05 },
    { key: "push", label: "铺满后镜头推近", type: "range", min: 0, max: 1, step: 0.1 },
    { key: "exitAt", label: "退场秒(空 = 不退场;放大 + 模糊)", type: "text" },
  ]),
  Component: ImageBarrage,
};
