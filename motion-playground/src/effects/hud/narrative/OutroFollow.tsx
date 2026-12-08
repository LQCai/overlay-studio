import type { EffectDef, EffectProps } from "../../types";
import {
  clamp01,
  cues,
  inOutCubic,
  NV_STAGE_DEFAULTS,
  NvAvatar,
  NvStage,
  nvStageControls,
  outBack,
  outCubic,
  px,
  rich,
  useNvTime,
  type NvBaseParams,
} from "./kit";

export interface OutroFollowParams extends NvBaseParams {
  /** 搜索框占位字 */
  placeholder: string;
  /** 搜进去的词(逐字打出) */
  query: string;
  /** 账号名 */
  name: string;
  /** 账号小字(空 = 不要) */
  sub: string;
  /** 关注按钮正面文字 */
  follow: string;
  /** 已关注按钮背面文字 */
  followed: string;
  /** 大字第一行 */
  line1: string;
  /** 大字第二行(强调色底) */
  line2: string;
  /** 搜索框 | 账号卡 | 关注翻转 | 大字一 | 大字二(秒) */
  times: string;
}

function OutroFollow({ params, playToken }: EffectProps<OutroFollowParams>) {
  const { t, sp, act } = useNvTime(params, playToken);
  const [sAt, accAt, flipAt, l1At, l2At] = cues(params.times, [0.2, 0.8, 1.6, 2.2, 2.8]);
  const box = outCubic(act(sAt, 0.45));
  const qChars = Array.from(params.query ?? "");
  const qTyped = Math.round(qChars.length * act(sAt + 0.55, Math.max(0.3, qChars.length * 0.08)));
  const typing = qTyped > 0 && qTyped < qChars.length;
  const caretOn = typing || (qTyped >= qChars.length && Math.floor(t * sp * 2.5) % 2 === 0);
  const acc = outCubic(act(accAt, 0.5));
  const flip = inOutCubic(act(flipAt, 0.45));
  const l1 = outCubic(act(l1At, 0.45));
  const l2 = outBack(act(l2At, 0.45), 1.6);

  return (
    <NvStage params={params} className="of">
      <div className="of-col">
        <div className="of-search" style={{ opacity: box, transform: `translateY(${px(-22 * (1 - box))})` }}>
          <svg className="of-glass" viewBox="0 0 24 24" aria-hidden>
            <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
            <path d="M15.5 15.5 21 21" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
          {qTyped === 0 ? (
            <span className="of-ph">{params.placeholder}</span>
          ) : (
            <span className="of-q">{qChars.slice(0, qTyped).join("")}</span>
          )}
          <i className="of-caret" style={{ opacity: caretOn ? 1 : 0 }} />
        </div>
        <div className="of-acc" style={{ opacity: acc, transform: `translateY(${px(30 * (1 - acc))})` }}>
          <NvAvatar name={params.name} size={76} />
          <div className="of-who">
            <div className="of-name">{params.name}</div>
            {params.sub && <div className="of-sub">{params.sub}</div>}
          </div>
          <div className="of-btnwrap">
            <div className="of-btn" style={{ transform: `rotateX(${(180 * flip).toFixed(2)}deg)` }}>
              <span className="of-face is-front">{params.follow}</span>
              <span className="of-face is-back">{params.followed}</span>
            </div>
          </div>
        </div>
        <div className="of-lines">
          {params.line1 && (
            <div className="of-l1" style={{ opacity: l1, transform: `translateY(${px(26 * (1 - l1))})` }}>
              {rich(params.line1)}
            </div>
          )}
          {params.line2 && (
            <div className="of-l2" style={{ opacity: clamp01(l2), transform: `scale(${l2.toFixed(4)})` }}>
              {params.line2}
            </div>
          )}
        </div>
      </div>
    </NvStage>
  );
}

export const outroFollowDef: EffectDef<OutroFollowParams> = {
  id: "outro-follow",
  name: "OutroFollow",
  description: "片尾关注卡 · 整屏居中:搜索框先出占位、再逐字打出关键词;账号卡从下方升起,关注按钮 3D 翻面成「已关注」;最后两行大字收尾(第二行强调色底)—— 视频最后 5 秒",
  tags: ["翻转轮换", "逐条落位"],
  selfPosition: true,
  defaults: {
    ...NV_STAGE_DEFAULTS,
    backdrop: "dim",
    accent: "yellow",
    placeholder: "搜点什么",
    query: "完整版攻略",
    name: "你的账号名",
    sub: "每周更新 · 关注不迷路",
    follow: "+ 关注",
    followed: "✓ 已关注",
    line1: "最后一句",
    line2: "点个关注再走",
    times: "0.2|0.8|1.6|2.2|2.8",
  },
  controls: nvStageControls([
    { key: "placeholder", label: "搜索框占位字", type: "text" },
    { key: "query", label: "搜进去的词(逐字打出)", type: "text" },
    { key: "name", label: "账号名", type: "text" },
    { key: "sub", label: "账号小字(空 = 不要)", type: "text" },
    { key: "follow", label: "关注按钮正面文字", type: "text" },
    { key: "followed", label: "已关注按钮背面文字", type: "text" },
    { key: "line1", label: "大字第一行(可用 *重点*)", type: "text" },
    { key: "line2", label: "大字第二行(强调色底)", type: "text" },
    { key: "times", label: "卡点秒:搜索框|账号卡|关注翻转|大字一|大字二", type: "text" },
  ]),
  Component: OutroFollow,
};
