import { stageGeom } from "../../overlay/stageGeom";

/**
 * 运镜几何 —— 画布(预览)和卡片(导出)共用,两边必须算出同一个结果。
 *
 * 画布和卡片都需要这份几何,所以放进共享模块,两边引用同一份。
 */

/** focus-card 需要的字段 */
export interface FocusCamGeomInput {
  side?: "left" | "right";
  camDX?: number;
  camDY?: number;
  camW?: number;
  camH?: number;
  /** 口播框形状:圆角矩形(默认)/ 圆形(框收成正方,圆角 = 半边长) */
  camShape?: "rect" | "circle";
}

const CHAPTER_BAR_H = 48;
/** 竖版画幅 / 竖版口播框:宽:高 = 9:16,与常见口播成片一致 */
const FOCUS_V_WH = 9 / 16;

/** 竖版:口播贴上栏、要点在下;横版:口播缩进左/右侧方框 */
function focusUsesStack(ratio?: string) {
  return ratio === "v";
}

function focusPortraitCamSize(maxW: number, maxH: number) {
  let h = Math.min(maxH, Math.round(maxW / FOCUS_V_WH));
  let w = Math.round(h * FOCUS_V_WH);
  if (w > maxW) {
    w = maxW;
    h = Math.round(w / FOCUS_V_WH);
  }
  return { w, h };
}

/**
 * focus-card 的口播落位框 —— 预览(Canvas)、导出(卡片 --fcd-*)共用这一份。
 */
export function focusCamGeom(p: FocusCamGeomInput, ratio?: string) {
  const g = stageGeom(ratio);
  const { SW, SH, margin, anchorTop, rx, ry } = g;
  const dx = Number(p.camDX) || 0;
  const dy = Number(p.camDY) || 0;
  const camW = Number(p.camW) || 0;
  const camH = Number(p.camH) || 0;
  const legacyBox = camW === 700 && camH === 700;

  if (focusUsesStack(ratio)) {
    const y0 = Math.round(anchorTop + CHAPTER_BAR_H + 10 * ry);
    const maxW = SW - 2 * margin;
    const contentReserve = Math.round(SH * 0.30);
    const maxH = SH - y0 - contentReserve - margin;
    const capH = Math.min(Math.round(SH * 0.46), maxH);
    const defaults = focusPortraitCamSize(maxW, capH);
    let seedW = legacyBox ? defaults.w : camW ? Math.round(camW * rx) : defaults.w;
    let seedH = legacyBox ? defaults.h : camH ? Math.round(camH * ry) : defaults.h;
    seedW = Math.max(Math.round(260 * rx), Math.min(seedW, maxW));
    seedH = Math.min(Math.max(seedH, Math.round(seedW / FOCUS_V_WH)), maxH);
    const { w, h } = focusPortraitCamSize(seedW, Math.min(maxH, seedH));
    const x = (SW - w) / 2 + dx;
    return { x, y: y0 + dy, w, h, r: Math.round(28 * Math.min(rx, ry)) };
  }

  const y = Math.round(anchorTop + 94 * ry);
  const refW = Math.round(700 * rx);
  const w = camW ? Math.round(camW * rx) : refW;
  const h = camH ? Math.round(camH * ry) : Math.round(700 * ry);
  const inset = Math.max(margin - 10, Math.round(110 * rx));
  const right = (p.side ?? "left") === "right";
  const x = right ? SW - inset - w : inset;
  const box = { x: x + dx, y: y + dy, w, h, r: Math.round(36 * Math.min(rx, ry)) };
  if (p.camShape !== "circle") return box;
  // 圆形:取短边收成正方,贴住靠画面外侧的那条边,圆角 = 半边长(竖版不套用,保持 9:16 口播窗)
  const side = Math.min(box.w, box.h);
  return {
    x: right ? box.x + box.w - side : box.x,
    y: box.y + (box.h - side) / 2,
    w: side,
    h: side,
    r: Math.round(side / 2),
  };
}

/** 竖版要点区起点(口播框底 + 间距) */
export function focusContentTop(p: FocusCamGeomInput, ratio?: string, gapPx?: number) {
  const B = focusCamGeom(p, ratio);
  if (!focusUsesStack(ratio)) return null;
  const g = stageGeom(ratio);
  const gap = gapPx ?? Math.round(28 * g.ry);
  return B.y + B.h + gap;
}


/* ============ focus-card 精修版:满屏缩进侧边圆角方框(预览画布 / 卡内烤入导出共用) ============ */

export interface FocusCamAtInput extends FocusCamGeomInput {
  /** 口播框大小(%,只在精修版生效):100 = camW×camH,以框的外侧边、垂直中线为基准缩放 */
  camSize?: number;
}

/** 精修版落位终点:camSize=100 时和 focusCamGeom 完全一样;放大缩小守住靠画面外侧的那条边 */
export function focusCamBox(p: FocusCamAtInput, ratio?: string) {
  const B = focusCamGeom(p, ratio);
  const { SH } = stageGeom(ratio);
  const k0 = Math.max(60, Math.min(160, Number(p.camSize) || 100)) / 100;
  const k = Math.min(k0, Math.max(0.3, (SH - 60) / B.h));
  if (k === 1) return B;
  const w = B.w * k, h = B.h * k;
  const x = focusUsesStack(ratio)
    ? B.x + (B.w - w) / 2
    : (p.side ?? "left") === "right"
      ? B.x + B.w - w
      : B.x;
  const y = Math.max(30, Math.min(SH - 30 - h, B.y + (B.h - h) / 2));
  return { x, y, w, h, r: p.camShape === "circle" ? Math.round(Math.min(w, h) / 2) : B.r };
}

const fcSeg = (t: number, a: number, b: number) => (t <= a ? 0 : t >= b ? 1 : (t - a) / (b - a));
/** cubic-bezier,二分求解(确定性,原作 bez 原样) */
export function fcBez(x1: number, y1: number, x2: number, y2: number) {
  const c = (a1: number, a2: number, s: number) => { const u = 1 - s; return 3 * u * u * s * a1 + 3 * u * s * s * a2 + s * s * s; };
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0, hi = 1, m = 0.5;
    for (let i = 0; i < 40; i++) { m = (lo + hi) / 2; if (c(x1, x2, m) < x) lo = m; else hi = m; }
    return c(y1, y2, m);
  };
}
const fcEaseIn = fcBez(0.55, 0, 0.12, 1); // 缩进:起步克制,迅速落位
const fcEaseBack = fcBez(0.6, 0, 0.25, 1); // 回满屏

/**
 * 时间节点(秒,卡内)。原作 12s:回满屏 10.95→11.7,结束前 0.3s 走完(编辑台最后 0.3s 整卡淡出)。
 * 没有结束时间时 back0/end 都是 Infinity(一直停在方框)。
 */
export function focusCardTimes(dur: number) {
  // 回满屏要在编辑台最后 0.3s 的整卡淡出前走完(否则重影)
  const end = dur - Math.min(0.3, dur * 0.1);
  return { back0: end - Math.min(0.75, dur * 0.2), end };
}

/**
 * 口播在 t 秒(卡内已过秒数)的几何,原作 camGeom 逐拍搬来:
 * 0.05→1.05s 贝塞尔(0.55,0,0.12,1)从满屏缩进方框 → 落位后 ±4px、5.2s 周期上下浮动(回满屏前 0.65s 平滑归零)
 * → back0→end 贝塞尔(0.6,0,0.25,1)回满屏。
 */
/** 口播 object-fit:cover 时的锚点(竖版居中人像;横版略偏上) */
export function focusCamObjectPosition(ratio?: string) {
  return focusUsesStack(ratio) ? "50% 50%" : "50% 45%";
}

export function focusCamGeomAt(p: FocusCamAtInput, t: number, dur: number, ratio?: string) {
  const { SW, SH } = stageGeom(ratio);
  const B = focusCamBox(p, ratio);
  if (!Number.isFinite(t)) return B;
  const { back0, end } = focusCardTimes(dur);
  if (t <= 0 || t >= end) return { x: 0, y: 0, w: SW, h: SH, r: 0 };
  const k = t < back0 ? fcEaseIn(fcSeg(t, 0.05, 1.05)) : 1 - fcEaseBack(fcSeg(t, back0, end));
  const env = fcSeg(t, 1.2, 2.2) * (1 - fcSeg(t, back0 - 0.65, back0));
  const bob = Math.sin(((t - 1.2) * Math.PI * 2) / 5.2) * 4 * env;
  return { x: B.x * k, y: B.y * k + bob, w: SW + (B.w - SW) * k, h: SH + (B.h - SH) * k, r: B.r * k };
}
