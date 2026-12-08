import type { EffectDef, EffectProps } from "../../types";
import {
  clamp01,
  cues,
  lerp,
  NV_BASE_DEFAULTS,
  NvRoot,
  nvControls,
  useNvTime,
  type NvBaseParams,
} from "./kit";
import { jitter, PixelDither, PixelText, rnd, scrambleChars } from "./pixelKit";

export interface TerminalFormulaParams extends NvBaseParams {
  /** 标题(逐字打出) */
  title: string;
  /** 公式前缀 */
  pre: string;
  /** 公式后缀 */
  post: string;
  /** 括号里解码出来的词 */
  input: string;
  /** 解码框上的小标(空 = 不要) */
  inputLabel: string;
  /** 底部砸出的大字(空 = 不要) */
  big: string;
  /** 标题 | 公式 | 解码 | 大字(秒) */
  times: string;
}

const DECODE_DUR = 0.6;

function TerminalFormula({ params, playToken }: EffectProps<TerminalFormulaParams>) {
  const { t, sp, act } = useNvTime(params, playToken);
  const [titleAt, fAt, decAt, bigAt] = cues(params.times, [0.3, 0.9, 1.9, 2.8]);
  const plateJ = jitter(t * sp, 11, 4, 20, 10);

  const titleChars = Array.from(params.title ?? "");
  const titleShown = Math.round(titleChars.length * act(titleAt, Math.max(0.3, titleChars.length * 0.07)));
  const titleTyping = titleShown > 0 && titleShown < titleChars.length;

  const pre = params.pre ?? "";
  const preDur = Math.max(0.25, pre.length * 0.06);
  const preShown = Math.round(pre.length * act(fAt, preDur));
  const slotAt = fAt + preDur / sp;
  const slotOn = t >= slotAt;
  const preTyping = preShown > 0 && preShown < pre.length;

  const dp = act(decAt, DECODE_DUR);
  const decoding = dp > 0 && dp < 1;
  const decoded = dp >= 1;
  const postAt = decAt + DECODE_DUR / sp;
  const post = params.post ?? "";
  const postShown = Math.round(post.length * act(postAt, 0.2));

  const frame = Math.floor(t * sp * 16);
  const input = params.input ?? "";
  const scrambled = scrambleChars(input, dp, frame, 5).join("");
  const band = (t * sp * 0.4) % 1;

  const bigP = act(bigAt, 0.5);
  const bigJ = jitter((t - bigAt) * sp, 5, 4, 18, 14);
  const caretOn = titleTyping || preTyping || (slotOn && !decoded && Math.floor(t * sp * 3) % 2 === 0);

  return (
    <NvRoot params={params} className="px tf">
      <div className="px-plate tf-plate" style={{ opacity: plateJ.o, transform: `translate(${plateJ.x}px, ${plateJ.y}px)` }}>
        <div className="tf-scan" />
        <div className="tf-band" style={{ transform: `translateY(${(lerp(-1.2, 4.2, band) * 100).toFixed(2)}%)` }} />
        <div className="tf-head">
          <i />
          <i />
          <i />
        </div>
        <div className="tf-title">
          <span className="tf-prompt">&gt;</span>
          {titleChars.slice(0, titleShown).join("")}
        </div>
        <div className="tf-formula">
          <span>{pre.slice(0, preShown)}</span>
          {slotOn &&
            (decoded ? (
              <span className="tf-input">
                {input}
                {params.inputLabel && <i className="tf-tag">{params.inputLabel}</i>}
              </span>
            ) : (
              <span
                className="tf-q"
                style={{
                  transform: `translate(${Math.round((rnd(7, frame) - 0.5) * 10)}px, ${Math.round((rnd(17, frame) - 0.5) * 10)}px)`,
                }}
              >
                {decoding ? scrambled : "?"}
              </span>
            ))}
          <span>{post.slice(0, postShown)}</span>
          <i className="tf-caret" style={{ opacity: caretOn ? 1 : 0 }} />
        </div>
        {params.big && (
          <div className="tf-big" style={{ opacity: bigJ.on ? clamp01(bigJ.o) : 0, transform: `translate(${bigJ.x}px, ${bigJ.y}px)` }}>
            <PixelText k={4}>{params.big}</PixelText>
            <PixelDither cols={26} rows={3} p={1 - bigP} seed={9} frame={Math.floor(t * sp * 14)} color="var(--px-bg)" />
          </div>
        )}
      </div>
    </NvRoot>
  );
}

export const terminalFormulaDef: EffectDef<TerminalFormulaParams> = {
  id: "terminal-formula",
  name: "TerminalFormula",
  description: "终端公式卡 · 绿色扫描线终端:标题逐字打出,公式逐字打出来,括号里先是一个抖动的 ? 占位,到点乱码解码成强调色方框 + 小标;最后一行像素大字抖动溶解着砸下来 —— 讲「这件事其实有个隐藏变量」",
  tags: ["逐条落位", "翻转轮换"],
  selfPosition: true,
  defaults: {
    ...NV_BASE_DEFAULTS,
    accent: "yellow",
    title: "换个视角看",
    pre: "结果=f(",
    post: ")",
    input: "一个隐藏变量",
    inputLabel: "INPUT",
    big: "它一直在起作用",
    times: "0.3|0.9|1.9|2.8",
  },
  controls: nvControls([
    { key: "title", label: "标题(逐字打出)", type: "text" },
    { key: "pre", label: "公式前缀", type: "text" },
    { key: "post", label: "公式后缀", type: "text" },
    { key: "input", label: "括号里解码出来的词", type: "text" },
    { key: "inputLabel", label: "解码框小标(空 = 不要)", type: "text" },
    { key: "big", label: "底部砸出的大字(空 = 不要)", type: "text" },
    { key: "times", label: "卡点秒:标题|公式|解码|大字", type: "text" },
  ]),
  Component: TerminalFormula,
};
