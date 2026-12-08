import type { EffectDef, EffectProps } from "../../types";
import {
  clamp01,
  cues,
  lerp,
  list,
  NV_BASE_DEFAULTS,
  NvKicker,
  NvPlate,
  NvRoot,
  nvControls,
  outBack,
  outCubic,
  px,
  secList,
  useNvTime,
  wobbleAt,
  type NvBaseParams,
} from "./kit";

export interface NodeTimelineParams extends NvBaseParams {
  /** 眉标英文 */
  kicker: string;
  /** 眉标中文 */
  title: string;
  /** 节点文字(| 分隔,最多 4 条) */
  nodes: string;
  /** 每个节点点亮秒(| 分隔) */
  times: string;
  /** 印章文字(空 = 不要) */
  stamp: string;
  /** 印章砸下秒 */
  stampAt: string;
  /** 印章颜色:红章 / 强调色 */
  stampTone: string;
}

const MAX_NODES = 4;
const ROW_H = 76;

function NodeTimeline({ params, playToken }: EffectProps<NodeTimelineParams>) {
  const { t, sp, act } = useNvTime(params, playToken);
  const nodes = list(params.nodes).slice(0, MAX_NODES);
  const at = cues(params.times, nodes.map((_, i) => 0.5 + i * 0.9));
  const stampAt = secList(params.stampAt)[0] ?? 3.2;
  const enter = outCubic(act(0, 0.45));
  // 点亮段:每点亮一个节点,竖线往下长一截
  const grow = nodes.length > 1 ? nodes.slice(1).reduce((s, _, i) => s + act(at[i + 1], 0.45), 0) / (nodes.length - 1) : 0;
  const stampP = act(stampAt, 0.26);
  const shake = stampP >= 1 ? wobbleAt((t - stampAt) * sp - 0.26, 44, 11) * 8 : 0;
  const tone = params.stampTone === "acc" ? "acc" : "bad";

  return (
    <NvRoot params={params} className="nt">
      <NvPlate className="nt-plate" style={{ opacity: enter, transform: `translateY(${px(24 * (1 - enter))})` }}>
        <NvKicker en={params.kicker} zh={params.title} />
        <div className="nt-rail" style={{ height: px(nodes.length * ROW_H) }}>
          <i className="nt-line" style={{ height: px((nodes.length - 1) * ROW_H) }} />
          <i className="nt-line is-lit" style={{ height: px(grow * (nodes.length - 1) * ROW_H) }} />
          {nodes.map((n, i) => {
            const np = act(at[i], 0.35);
            const chars = Array.from(n);
            const typed = Math.round(chars.length * act(at[i], Math.max(0.35, chars.length * 0.05)));
            return (
              <div key={i} className="nt-node" style={{ top: px(i * ROW_H) }}>
                <span
                  className="nt-dot"
                  style={{
                    transform: `scale(${outBack(np, 2.2).toFixed(4)})`,
                    background: np > 0 ? "var(--hud-acc)" : "var(--nv-sub)",
                    boxShadow: np > 0 ? "0 0 14px var(--hud-acc)" : "none",
                  }}
                />
                <span className="nt-no" style={{ opacity: (0.4 + 0.6 * np).toFixed(3) }}>
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="nt-text" style={{ opacity: np > 0 ? 1 : 0.38 }}>
                  {chars.slice(0, typed).join("")}
                  <i className="nt-caret" style={{ opacity: typed > 0 && typed < chars.length ? 1 : 0 }} />
                </span>
              </div>
            );
          })}
        </div>
        {params.stamp && (
          <div
            className={`nt-stamp is-${tone}`}
            style={{
              opacity: clamp01(stampP * 3),
              transform: `translate(${px(shake)}, 0) rotate(-13deg) scale(${lerp(2.6, 1, outCubic(stampP)).toFixed(4)})`,
            }}
          >
            {params.stamp}
          </div>
        )}
      </NvPlate>
    </NvRoot>
  );
}

export const nodeTimelineDef: EffectDef<NodeTimelineParams> = {
  id: "node-timeline",
  name: "NodeTimeline",
  description: "节点时间轴 · 竖排节点 01/02/03 逐个点亮,竖线跟着往下长,每条节点文字打字机打出;最后斜着一枚印章砸下来,砸中时整枚章抖两下 —— 讲「卡在哪几步 / 结论盖章」",
  tags: ["逐条落位", "生长描画"],
  selfPosition: true,
  defaults: {
    ...NV_BASE_DEFAULTS,
    kicker: "BLOCKERS",
    title: "卡在哪几步",
    nodes: "第一个卡点|第二个卡点|第三个卡点",
    times: "0.5|1.4|2.3",
    stamp: "待验证",
    stampAt: "3.2",
    stampTone: "bad",
  },
  controls: nvControls([
    { key: "kicker", label: "眉标英文", type: "text" },
    { key: "title", label: "眉标中文", type: "text" },
    { key: "nodes", label: "节点文字(| 分隔,最多 4 条)", type: "textarea", rows: 3 },
    { key: "times", label: "每个节点点亮秒(| 分隔)", type: "text" },
    { key: "stamp", label: "印章文字(空 = 不要)", type: "text" },
    { key: "stampAt", label: "印章砸下秒", type: "text" },
    {
      key: "stampTone",
      label: "印章颜色",
      type: "select",
      options: [
        { label: "红章", value: "bad" },
        { label: "强调色", value: "acc" },
      ],
    },
  ]),
  Component: NodeTimeline,
};
