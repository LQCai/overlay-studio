import { stageSize } from "./stage-size.mjs";

/** 横版参考:边距 120、人脸区约 700–1220 */
const REF = { w: 1920, h: 1080, margin: 120, faceLeft: 700, faceRight: 1220, edgePad: 48 };

export type StageGeom = ReturnType<typeof stageGeom>;

/** 当前画幅下的舞台尺寸、缩放比与安全区(与横版成比例,竖版/4:3 共用一套规则) */
export function stageGeom(ratio?: string) {
  const { w: SW, h: SH } = stageSize(ratio);
  const rx = SW / REF.w;
  const ry = SH / REF.h;
  const margin = Math.round(REF.margin * rx);
  const faceLeft = Math.round(REF.faceLeft * rx);
  const faceRight = Math.round(REF.faceRight * rx);
  const edgePad = Math.round(REF.edgePad * Math.min(rx, ry));
  const faceColumn = faceRight - faceLeft;
  const maxLeftPlateW = faceLeft - margin;
  const maxRightPlateW = SW - margin - faceRight;
  const maxSidePlateW = Math.min(maxLeftPlateW, maxRightPlateW);
  const anchorTop = Math.round(96 * ry);
  const anchorBottom = Math.round(120 * ry);
  const centerX = SW / 2;
  return {
    ratio: ratio === "v" || ratio === "4:3" ? ratio : "h",
    SW,
    SH,
    rx,
    ry,
    margin,
    faceLeft,
    faceRight,
    faceColumn,
    edgePad,
    maxLeftPlateW,
    maxRightPlateW,
    maxSidePlateW,
    anchorTop,
    anchorBottom,
    centerX,
  };
}

export function stageCssVars(ratio?: string): Record<string, string> {
  const g = stageGeom(ratio);
  return {
    ["--stage-w"]: `${g.SW}px`,
    ["--stage-h"]: `${g.SH}px`,
    ["--stage-margin"]: `${g.margin}px`,
    ["--stage-anchor-top"]: `${g.anchorTop}px`,
    ["--stage-anchor-bottom"]: `${g.anchorBottom}px`,
    ["--face-left"]: `${g.faceLeft}px`,
    ["--face-right"]: `${g.faceRight}px`,
    ["--nv-max-plate-w"]: `${g.maxSidePlateW}px`,
    ["--slot-w"]: `${g.maxSidePlateW}px`,
  };
}