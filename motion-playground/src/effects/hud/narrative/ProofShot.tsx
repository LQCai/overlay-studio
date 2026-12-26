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
  NV_BASE_DEFAULTS,
  NvKicker,
  NvRoot,
  nvControls,
  outBack,
  outCubic,
  px,
  rich,
  useNvTime,
  type NvBaseParams,
} from "./kit";

export interface ProofShotParams extends NvBaseParams {
  /** 眉标英文 */
  kickerEn: string;
  /** 眉标中文 */
  kickerZh: string;
  /** 结论标题(*重点* 用强调色;空 = 不要) */
  title: string;
  /** 截图素材路径(可多选上传,只取第一张;留空 = 占位框) */
  images: string;
  /** 图下小字(空 = 不要) */
  cap: string;
  /** 出处小字(空 = 不要) */
  source: string;
  /** 高亮框左上角 / 宽高(px,相对图框;宽或高不足 8 = 不画) */
  spotX: number;
  spotY: number;
  spotW: number;
  spotH: number;
  /** 高亮框上的标签(空 = 不要) */
  tag: string;
  /** 图框宽度(px) */
  width: number;
  /** 图框宽高比 */
  ratio: number;
  /** 截图裁切 */
  fit: "cover" | "contain";
  /** 外框样式 */
  frame: "none" | "browser";
  /** 地址栏文字(仅浏览器外框;空 = 不显示) */
  url: string;
  /** 高亮后推近(0 = 不推) */
  zoom: number;
  /** 卡点秒:截图出现 | 高亮框 */
  times: string;
}

function ProofShot({ params, playToken }: EffectProps<ProofShotParams>) {
  const { act } = useNvTime(params, playToken);
  const g = useStageGeom();
  const [shotAt, spotAt] = cues(params.times, [0.15, 1.2]);
  const src = list(params.images)[0] ?? "";
  const width = clamp(Math.round(num(params.width, 760)), 320, g.SW - g.margin * 2);
  const ratio = clamp(num(params.ratio, 1.6), 0.4, 2.6);
  const frameH = Math.round(width / ratio);
  const fit = params.fit === "contain" ? "contain" : "cover";
  const zoom = clamp(num(params.zoom, 0.5), 0, 1);
  const spotW = clamp(Math.round(num(params.spotW, 0)), 0, width);
  const spotH = clamp(Math.round(num(params.spotH, 0)), 0, frameH);
  const spotX = clamp(Math.round(num(params.spotX, 0)), 0, width - spotW);
  const spotY = clamp(Math.round(num(params.spotY, 0)), 0, frameH - spotH);
  const hasSpot = spotW >= 8 && spotH >= 8;

  const plateIn = outCubic(act(0, 0.45));
  const shotIn = outCubic(act(shotAt, 0.5));
  const spotP = hasSpot ? outCubic(act(spotAt, 0.55)) : 0;
  const tagP = hasSpot ? outBack(act(spotAt + 0.3, 0.35)) : 0;
  const zoomP = outCubic(act(spotAt + 0.35, 1.2));
  const zoomScale = 1 + 0.3 * zoom * zoomP;

  return (
    <NvRoot params={params} className="nv-pf">
      <div
        className="nv-pf-plate"
        style={{ width: px(width), opacity: plateIn, transform: `translateY(${px(24 * (1 - plateIn))})` }}
      >
        <div className="nv-pf-head">
          <NvKicker en={params.kickerEn} zh={params.kickerZh} />
          {params.title && <div className="nv-pf-title">{rich(params.title)}</div>}
        </div>
        <div className="nv-pf-frame">
          {params.frame === "browser" && (
            <div className="nv-pf-bar">
              <i />
              <i />
              <i />
              {params.url && <span className="nv-pf-url">{params.url}</span>}
            </div>
          )}
          <div className="nv-pf-view" style={{ height: px(frameH) }}>
            <div
              className="nv-pf-zoom"
              style={{
                opacity: shotIn,
                transformOrigin: `${px(hasSpot ? spotX + spotW / 2 : width / 2)} ${px(hasSpot ? spotY + spotH / 2 : frameH / 2)}`,
                transform: `scale(${zoomScale.toFixed(4)})`,
              }}
            >
              {src ? (
                <MediaImg src={src} className={fit === "contain" ? "nv-pf-img is-contain" : "nv-pf-img"} />
              ) : (
                <div className="nv-ph nv-pf-ph">在此上传截图</div>
              )}
              {hasSpot && (
                <div
                  className="nv-pf-spot"
                  data-drag-x="spotX"
                  data-drag-y="spotY"
                  style={{
                    left: px(lerp(0, spotX, spotP)),
                    top: px(lerp(0, spotY, spotP)),
                    width: px(lerp(width, spotW, spotP)),
                    height: px(lerp(frameH, spotH, spotP)),
                    opacity: clamp01(spotP * 3),
                  }}
                >
                  {params.tag && (
                    <b
                      className="nv-pf-tag"
                      style={{ opacity: clamp01(tagP * 1.6), transform: `scale(${Math.max(0, tagP).toFixed(3)})` }}
                    >
                      {params.tag}
                    </b>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
        {(params.cap || params.source) && (
          <div className="nv-pf-foot">
            {params.cap && <span className="nv-pf-cap">{params.cap}</span>}
            {params.source && <span className="nv-pf-src">{params.source}</span>}
          </div>
        )}
      </div>
    </NvRoot>
  );
}

export const proofShotDef: EffectDef<ProofShotParams> = {
  id: "proof-shot",
  name: "ProofShot",
  description:
    "证据截图 · 一张截图装进带地址栏的窗口,到点一个强调色取景框从整图收拢到关键位置并弹标签,随后镜头朝那一处推近 —— 拿真图作证:平台公告入口、规则原文、后台截图",
  tags: ["扫过点亮"],
  selfPosition: true,
  defaults: {
    ...NV_BASE_DEFAULTS,
    kickerEn: "PROOF",
    kickerZh: "截图说明",
    title: "*重点*在这里",
    images: "",
    cap: "",
    source: "",
    spotX: 40,
    spotY: 40,
    spotW: 280,
    spotH: 130,
    tag: "",
    width: 760,
    ratio: 1.6,
    fit: "cover",
    frame: "browser",
    url: "",
    zoom: 0.5,
    times: "0.15|1.2",
  },
  controls: nvControls([
    { key: "kickerEn", label: "眉标英文", type: "text" },
    { key: "kickerZh", label: "眉标中文", type: "text" },
    { key: "images", label: "截图(可多选上传,只取第一张;留空 = 占位框)", type: "images" },
    { key: "title", label: "结论标题(可用 *重点*;空 = 不要)", type: "text" },
    { key: "cap", label: "图下小字(空 = 不要)", type: "text" },
    { key: "source", label: "出处小字(空 = 不要)", type: "text" },
    { key: "width", label: "图框宽度", type: "range", min: 320, max: 1400, step: 20, unit: "px" },
    { key: "ratio", label: "图框宽高比", type: "range", min: 0.4, max: 2.6, step: 0.05 },
    {
      key: "fit",
      label: "截图裁切",
      type: "select",
      options: [
        { label: "铺满裁切", value: "cover" },
        { label: "完整显示", value: "contain" },
      ],
    },
    {
      key: "frame",
      label: "外框",
      type: "select",
      options: [
        { label: "无", value: "none" },
        { label: "浏览器窗口", value: "browser" },
      ],
    },
    { key: "url", label: "地址栏文字(仅浏览器外框;空 = 不显示)", type: "text" },
    { key: "spotX", label: "高亮框 X(px,可在画布上直接拖)", type: "range", min: 0, max: 1400, step: 10, unit: "px" },
    { key: "spotY", label: "高亮框 Y(px,可在画布上直接拖)", type: "range", min: 0, max: 1400, step: 10, unit: "px" },
    { key: "spotW", label: "高亮框宽(0 = 不画)", type: "range", min: 0, max: 1400, step: 10, unit: "px" },
    { key: "spotH", label: "高亮框高(0 = 不画)", type: "range", min: 0, max: 1400, step: 10, unit: "px" },
    { key: "tag", label: "高亮框标签(空 = 不要)", type: "text" },
    { key: "zoom", label: "高亮后推近(0 = 不推)", type: "range", min: 0, max: 1, step: 0.05 },
    { key: "times", label: "卡点秒:截图出现|高亮框", type: "text" },
  ]),
  Component: ProofShot,
};
