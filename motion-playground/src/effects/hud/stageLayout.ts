import type { StageGeom } from "../../overlay/stageGeom";

export type PlateSide = "left" | "right" | "center" | "top-left" | "top-right" | "top" | "bottom";

export function isLeftPlate(side: string) {
  return side === "left" || side === "top-left";
}
export function isRightPlate(side: string) {
  return side === "right" || side === "top-right";
}

/**
 * 锚点卡允许的最大 CSS 宽(缩放前):左/右不越过人脸线,居中不出画。
 * limit 为人脸侧界线(faceRight 或 SW−faceLeft 方向的边)。
 */
export function plateWidthWithin(g: StageGeom, left: boolean, s: number, ox: number, edgeLimit: number) {
  const E = g.margin;
  if (left) return (g.SW - edgeLimit - E - ox) / s;
  return (g.SW - E + ox - edgeLimit) / s;
}

/** 侧栏卡最大宽:默认位置按人脸线,拖动后按出画边距 */
export function plateMaxWidth(g: StageGeom, position: string, s: number, ox: number) {
  const left = isLeftPlate(position);
  if (!left && !isRightPlate(position)) {
    return (g.SW - 2 * g.edgePad - 2 * Math.abs(ox)) / s;
  }
  const faceEdge = left ? g.faceRight : g.faceLeft;
  return Math.min(
    plateWidthWithin(g, left, 1, 0, faceEdge),
    plateWidthWithin(g, left, s, ox, g.edgePad),
  );
}

/** 竖直方向可用高度(缩放前) */
export function plateFrameHeight(g: StageGeom, s: number, oy: number, pad = 48) {
  return (g.SH - 2 * pad - 2 * Math.abs(oy)) / s;
}

/** 左/右/居中时的最大版宽(含 onStage 居中) */
export function plateFrameWidth(
  g: StageGeom,
  side: "left" | "right" | "center",
  s: number,
  ox: number,
  pad = 48,
) {
  if (side === "left") return (g.SW - pad - g.margin - ox) / s;
  if (side === "right") return (g.SW - g.margin + ox - pad) / s;
  return (g.SW - 2 * pad - 2 * Math.abs(ox)) / s;
}