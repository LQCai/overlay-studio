import type { EffectDef, EffectProps } from "../../types";
import {
  clamp01,
  cues,
  inCubic,
  NV_BASE_DEFAULTS,
  NvKicker,
  NvRoot,
  nvControls,
  outBack,
  outCubic,
  px,
  useNvTime,
  wobbleAt,
  type NvBaseParams,
} from "./kit";

export interface EraStampParams extends NvBaseParams {
  /** 眉标英文 */
  kickerEn: string;
  /** 眉标中文 */
  kickerZh: string;
  /** 主标题,*重点* 用强调色 */
  title: string;
  /** 印章字(1–2 字) */
  stamp: string;
  /** 底部小字(空 = 不要) */
  note: string;
  /** 卡点:印章落下 | 底部小字出现 */
  times: string;
}

/** `*重点*` 拆成逐字,标记哪几个字用强调色 */
function titleChars(title: string) {
  const out: { ch: string; hi: boolean }[] = [];
  for (const seg of title.split(/(\*[^*]+\*)/g).filter(Boolean)) {
    const hi = seg.startsWith("*") && seg.endsWith("*");
    for (const ch of hi ? seg.slice(1, -1) : seg) out.push({ ch, hi });
  }
  return out;
}

function EraStamp({ params, playToken }: EffectProps<EraStampParams>) {
  const { t, sp, act } = useNvTime(params, playToken);
  const [stampAt, noteAt] = cues(params.times, [0.6, 1.8]);
  const chars = titleChars(params.title ?? "");
  const plateIn = outCubic(act(0, 0.45));

  // 印章:0.16s 加速砸到位,落定后卡片震一下、印章自己轻微回弹
  const slam = act(stampAt, 0.16);
  const hit = Math.max(0, (t - stampAt) * sp - 0.16);
  const wave = clamp01(hit / 0.45);
  // 冲击波只在印章落定那一刻才出现,落定前不画
  const waveOn = hit > 0 ? (1 - wave) * 0.7 : 0;
  const noteIn = outCubic(act(noteAt, 0.4));

  return (
    <NvRoot params={params} className="nv-es">
      <div
        className="nv-es-plate"
        style={{
          opacity: plateIn,
          transform: `translateY(${px(24 * (1 - plateIn) + wobbleAt(hit, 34, 9) * 7)}) rotate(${(wobbleAt(hit, 30, 8) * 1.1).toFixed(3)}deg)`,
        }}
      >
        <NvKicker en={params.kickerEn} zh={params.kickerZh} />
        <div className="nv-es-title">
          {chars.map((c, i) => {
            const p = outCubic(act(0.18 + i * 0.06, 0.5));
            return (
              <span key={i} className={`nv-es-ch${c.hi ? " nv-hi" : ""}`} style={{ opacity: p, transform: `translateY(${px((1 - p) * 70)})` }}>
                {c.ch}
              </span>
            );
          })}
        </div>
        <div className="nv-es-stampwrap">
          <div className="nv-es-wave" style={{ opacity: waveOn, transform: `scale(${(1 + wave * 1.1).toFixed(3)})` }} />
          <div
            className="nv-es-stamp"
            style={{
              opacity: clamp01(slam * 2.5),
              transform: `rotate(${(-9 + wobbleAt(hit, 30, 8) * 1.5).toFixed(3)}deg) scale(${(1 + 1.6 * (1 - inCubic(slam)) + wobbleAt(hit, 26, 10) * 0.04).toFixed(4)})`,
            }}
          >
            {params.stamp}
          </div>
        </div>
        {params.note && (
          <div className="nv-es-foot">
            {[0, 1, 2].map((i) => {
              const p = outBack(act(noteAt - 0.24 + i * 0.09, 0.3));
              return <i key={i} className="nv-es-bub" style={{ opacity: clamp01(p * 1.5), transform: `scale(${p.toFixed(3)})` }} />;
            })}
            <span className="nv-es-note" style={{ opacity: noteIn, transform: `translateX(${px((1 - noteIn) * -16)})` }}>
              {params.note}
            </span>
          </div>
        )}
      </div>
    </NvRoot>
  );
}

export const eraStampDef: EffectDef<EraStampParams> = {
  id: "era-stamp",
  name: "EraStamp",
  description: "时代印章 · 眉标 + 大标题逐字推入,一枚印章砸在卡片角上(冲击波 + 卡片震一下),底部可接一行小字 —— 讲「进入某某时代 / 某某元年」这类开场定调",
  tags: ["生长描画", "对撞并置"],
  selfPosition: true,
  defaults: {
    ...NV_BASE_DEFAULTS,
    kickerEn: "ERA",
    kickerZh: "平台",
    title: "*大变化*时代",
    stamp: "封",
    note: "大家都在讨论",
    times: "0.6|1.8",
  },
  controls: nvControls([
    { key: "kickerEn", label: "眉标英文", type: "text" },
    { key: "kickerZh", label: "眉标中文", type: "text" },
    { key: "title", label: "主标题(*重点* 用强调色)", type: "text" },
    { key: "stamp", label: "印章字(1–2 字)", type: "text" },
    { key: "note", label: "底部小字(空 = 不要)", type: "text" },
    { key: "times", label: "卡点:印章落下 | 小字出现(秒)", type: "text" },
  ]),
  Component: EraStamp,
};
