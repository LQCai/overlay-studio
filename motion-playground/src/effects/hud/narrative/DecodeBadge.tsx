import type { EffectDef, EffectProps } from "../../types";
import {
  clamp,
  cues,
  lerp,
  num,
  NV_BASE_DEFAULTS,
  NvKicker,
  NvPlate,
  NvRoot,
  nvControls,
  outCubic,
  px,
  useNvTime,
  wobbleAt,
  type NvBaseParams,
} from "./kit";
import { scrambleChars } from "./pixelKit";

export interface DecodeBadgeParams extends NvBaseParams {
  /** 眉标英文 */
  label: string;
  /** 解码出来的大字 */
  text: string;
  /** 大字下小字(空 = 不要) */
  sub: string;
  /** 扩散圆环数量(0 = 不要) */
  rings: number;
  /** 解码开始 | 圆环(秒) */
  times: string;
}

/** 中文/全角字占一格,半角字占窄一格:乱码换字时整行不抖 */
const WIDE = /[\u2e80-\u9fff\uff00-\uffef]/;
const PER = 0.08;

function DecodeBadge({ params, playToken }: EffectProps<DecodeBadgeParams>) {
  const { t, sp, act } = useNvTime(params, playToken);
  const [decAt, ringAt] = cues(params.times, [0.45, 0.5]);
  const text = params.text ?? "";
  const chars = Array.from(text);
  const dur = Math.max(0.3, chars.length * PER);
  const p = act(decAt, dur);
  const doneAt = decAt + dur / sp;
  const shown = scrambleChars(text, p, Math.floor(t * sp * 18), 3);
  const pop = wobbleAt((t - doneAt) * sp, 20, 7);
  const rings = clamp(Math.round(num(params.rings, 3)), 0, 5);
  const enter = outCubic(act(0, 0.45));
  const sub = outCubic(act(doneAt, 0.35));

  return (
    <NvRoot params={params} className="db">
      <div
        className="db-wrap"
        style={{
          opacity: enter,
          transform: `translateY(${px(24 * (1 - enter))}) scale(${(0.96 + 0.04 * enter + 0.07 * pop).toFixed(4)})`,
        }}
      >
        {Array.from({ length: rings }, (_, k) => {
          const rp = act(ringAt + k * 0.16, 0.9);
          if (rp <= 0 || rp >= 1) return null;
          return (
            <i
              key={k}
              className="db-ring"
              style={{ opacity: ((1 - rp) * 0.9).toFixed(3), transform: `scale(${lerp(0.7, 2.2, outCubic(rp)).toFixed(4)})` }}
            />
          );
        })}
        <NvPlate className="db-plate">
          <NvKicker en={params.label} />
          <div className="db-text">
            {chars.map((c, i) => {
              const on = i < Math.round(chars.length * p) || c === " ";
              const fl = act(decAt + (i * PER) / sp, 0.3);
              return (
                <span
                  key={i}
                  className={on ? (fl > 0 && fl < 1 ? "is-on is-flash" : "is-on") : "is-off"}
                  style={{ width: c === " " ? "0.4em" : WIDE.test(c) ? "1em" : "0.62em" }}
                >
                  {shown[i]}
                </span>
              );
            })}
          </div>
          {params.sub && (
            <div className="db-sub" style={{ opacity: sub, transform: `translateY(${px(10 * (1 - sub))})` }}>
              {params.sub}
            </div>
          )}
        </NvPlate>
      </div>
    </NvRoot>
  );
}

export const decodeBadgeDef: EffectDef<DecodeBadgeParams> = {
  id: "decode-badge",
  name: "DecodeBadge",
  description: "解码徽章 · 大字从乱码一个个解码成真词(每解出一个字闪一下强调色),同时强调色圆环从徽章向外扩散淡出 —— 揭晓一个名字 / 一个版本号 / 一个关键词",
  tags: ["翻转轮换", "聚散飞行"],
  selfPosition: true,
  defaults: {
    ...NV_BASE_DEFAULTS,
    accent: "yellow",
    label: "MODEL",
    text: "Opus 5.5",
    sub: "这一版终于能用了",
    rings: 3,
    times: "0.45|0.5",
  },
  controls: nvControls([
    { key: "label", label: "眉标英文", type: "text" },
    { key: "text", label: "解码出来的大字", type: "text" },
    { key: "sub", label: "大字下小字(空 = 不要)", type: "text" },
    { key: "rings", label: "扩散圆环数量(0 = 不要)", type: "range", min: 0, max: 5, step: 1 },
    { key: "times", label: "卡点秒:解码开始|圆环", type: "text" },
  ]),
  Component: DecodeBadge,
};
