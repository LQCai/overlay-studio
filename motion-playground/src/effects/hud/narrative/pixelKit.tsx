import type { CSSProperties, ReactNode } from "react";
import { clamp01 } from "./kit";

/**
 * 像素卡族共用的小工具(2026-12 批次)。
 *
 * 像素味不靠字体文件,靠四件事:
 *  - 动作量化成台阶(没有中间帧,只有跳)
 *  - 出场头几帧随机抖动,像老机器刷新
 *  - 抖动溶解:一块块方格按伪随机顺序出现/消失
 *  - 硬边 + 方块投影(不模糊)
 * 中文仍是黑体,只有数字/英文走等宽。
 */

/** 把进度量化成 n 级台阶:8-bit 动画没有中间帧 */
export const steps = (p: number, n = 6) => Math.round(clamp01(p) * n) / n;

/** 确定性伪随机:同一个 (i, j) 永远同一个值(0–1),预览和导出逐帧一致 */
export const rnd = (i: number, j = 0) => {
  const s = Math.sin(i * 127.1 + j * 311.7 + 17.3) * 43758.5453;
  return s - Math.floor(s);
};

/**
 * 抖动出场:dt 秒后出现,头 frames 帧里随机错位,之后归位。
 * 返回的 on=false 表示还没到出场时刻。
 */
export function jitter(dt: number, i: number, frames = 5, fps = 16, amp = 14) {
  if (dt < 0) return { on: false, x: 0, y: 0, o: 0 };
  const f = Math.floor(dt * fps);
  if (f >= frames) return { on: true, x: 0, y: 0, o: 1 };
  return {
    on: true,
    x: Math.round((rnd(i, f) - 0.5) * amp),
    y: Math.round((rnd(i + 9, f) - 0.5) * amp),
    o: 0.3 + (0.7 * (f + 1)) / frames,
  };
}

/** 乱码池:解码前的占位字符 */
const POOL = "0&|%1+$#@?!<>/\\=*+~^";

/**
 * 解码:前 n 个字已经定下来,后面的字每帧换一个乱码字符。
 * p = 0 全是乱码,p = 1 全解出来;frame 每变一次乱码重排。
 */
export function scrambleChars(text: string, p: number, frame: number, seed = 0): string[] {
  const chars = Array.from(text);
  const n = Math.round(chars.length * clamp01(p));
  return chars.map((c, i) => (i < n || c === " " ? c : POOL[Math.floor(rnd(i + seed * 3, frame) * POOL.length)]));
}

/**
 * 抖动溶解层:cols×rows 个方格,按伪随机阈值出现。
 * p = 0 全透明(不渲染),p = 1 全盖满;frame 每变一次阈值重排一次 = 抖动。
 */
export function PixelDither({
  cols,
  rows,
  p,
  seed = 0,
  frame = 0,
  color = "var(--px-ink)",
}: {
  cols: number;
  rows: number;
  p: number;
  seed?: number;
  frame?: number;
  color?: string;
}) {
  if (p <= 0.001) return null;
  const cells: ReactNode[] = [];
  if (p >= 0.999) {
    cells.push(<rect key="all" x={0} y={0} width={cols} height={rows} fill={color} />);
  } else {
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (rnd(x + seed * 7 + frame * 13, y + frame * 5) < p) {
          cells.push(<rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={color} />);
        }
      }
    }
  }
  return (
    <svg className="px-dither" viewBox={`0 0 ${cols} ${rows}`} preserveAspectRatio="none" shapeRendering="crispEdges" aria-hidden>
      {cells}
    </svg>
  );
}

/**
 * 像素字:先按 1/k 的字号排一遍再整数倍放大 —— 浏览器把小字当位图放大,
 * 边缘就成了一格一格的方块(中文也有效,不依赖像素字体文件)。
 * 底下留一份不可见的原尺寸副本占位,布局不受放大影响。
 */
export function PixelText({
  children,
  k = 3,
  className = "",
  style,
}: {
  children: ReactNode;
  k?: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <span className={`px-text ${className}`} style={style}>
      <span className="px-text-slot">{children}</span>
      <span className="px-text-px" style={{ fontSize: `calc(1em / ${k})`, transform: `scale(${k})` }} aria-hidden>
        {children}
      </span>
    </span>
  );
}
