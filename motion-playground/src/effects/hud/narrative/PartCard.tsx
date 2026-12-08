import type { EffectDef, EffectProps } from "../../types";
import {
  clamp01,
  cues,
  NV_STAGE_DEFAULTS,
  NvStage,
  nvStageControls,
  outBack,
  outCubic,
  px,
  secList,
  useNvTime,
  type NvBaseParams,
} from "./kit";

export interface PartCardParams extends NvBaseParams {
  /** 大号编号(也是眉标里的章号) */
  no: string;
  /** 总章数 */
  total: string;
  /** 标题(逐字打出) */
  title: string;
  /** 药丸副标(空 = 不要) */
  pill: string;
  /** 标题 | 药丸(秒) */
  times: string;
  /** 退场秒(空 = 不退场) */
  exitAt: string;
}

function PartCard({ params, playToken }: EffectProps<PartCardParams>) {
  const { t, sp, act } = useNvTime(params, playToken);
  const [titleAt, pillAt] = cues(params.times, [0.6, 1.4]);
  const exitAt = secList(params.exitAt)[0];
  const chars = Array.from(params.title ?? "");
  // 逐字打出:每字 0.06 秒,打完之后光标闪
  const typed = Math.round(chars.length * act(titleAt, Math.max(0.3, chars.length * 0.06)));
  const typing = typed < chars.length;
  const caretOn = typing || Math.floor(t * sp * 3) % 2 === 0;

  const flip = outCubic(act(0, 0.6));
  const kick = outCubic(act(0.25, 0.4));
  const pill = outBack(act(pillAt, 0.45), 1.8);
  const ex = exitAt === undefined ? 0 : act(exitAt, 0.5);

  return (
    <NvStage params={params} className="pc">
      <div
        className="pc-card"
        style={{
          opacity: clamp01(flip * 1.4) * (1 - ex),
          transform: `perspective(1400px) rotateY(${(-86 * (1 - flip)).toFixed(2)}deg) scale(${(1 + 0.12 * ex).toFixed(4)})`,
          filter: ex > 0 ? `blur(${px(18 * ex)})` : undefined,
        }}
      >
        {/* 白卡翻成色卡:翻正的过程里白色逐渐褪掉 */}
        <i className="pc-flash" style={{ opacity: 0.9 * (1 - flip) }} />
        {(["tl", "tr", "bl", "br"] as const).map((c) => (
          <i key={c} className={`pc-corner is-${c}`} style={{ opacity: kick, transform: `scale(${(1.3 - 0.3 * kick).toFixed(3)})` }} />
        ))}
        <div className="pc-row">
          <div className="pc-no" style={{ opacity: kick, transform: `translateX(${px(-18 * (1 - kick))})` }}>
            {params.no}
          </div>
          <div className="pc-text">
            <div className="pc-kicker" style={{ opacity: kick }}>
              PART {params.no} / {params.total}
            </div>
            <div className="pc-title">
              {chars.slice(0, typed).join("")}
              <i className="pc-caret" style={{ opacity: caretOn ? 1 : 0 }} />
            </div>
            {params.pill && (
              <div className="pc-pill" style={{ opacity: clamp01(pill), transform: `scale(${pill.toFixed(3)})` }}>
                {params.pill}
              </div>
            )}
          </div>
        </div>
      </div>
    </NvStage>
  );
}

export const partCardDef: EffectDef<PartCardParams> = {
  id: "part-card",
  name: "PartCard",
  description: "章节标题卡 · 整屏:白卡 3D 翻牌翻成深色卡,四角括号收拢,眉标 PART 01 / 04 + 大号编号,标题逐字打出,药丸副标弹进来;到点放大 + 模糊退场",
  tags: ["翻转轮换", "逐条落位"],
  selfPosition: true,
  defaults: {
    ...NV_STAGE_DEFAULTS,
    no: "01",
    total: "04",
    title: "这一章讲什么",
    pill: "先看结论",
    times: "0.6|1.4",
    exitAt: "",
  },
  controls: nvStageControls([
    { key: "no", label: "大号编号(也是眉标章号)", type: "text" },
    { key: "total", label: "总章数", type: "text" },
    { key: "title", label: "标题(逐字打出)", type: "text" },
    { key: "pill", label: "药丸副标(空 = 不要)", type: "text" },
    { key: "times", label: "卡点秒:标题|药丸", type: "text" },
    { key: "exitAt", label: "退场秒(空 = 不退场;放大 + 模糊)", type: "text" },
  ]),
  Component: PartCard,
};
