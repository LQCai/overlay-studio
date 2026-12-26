/* 更新(git pull)会覆盖这个文件,不要直接改;要改请复制一份。
   想调整动效卡,请改卡片组件本身,不要改这里。 */
import type { EffectDef } from "./types";
import { quoteLockupDef } from "./QuoteLockup";
import { stepTimelineDef } from "./hud/StepTimeline";
import { rankBarsDef } from "./hud/RankBars";
import { punchPillDef } from "./hud/PunchPill";
import { termCardDef } from "./hud/TermCard";
import { checklistDef } from "./hud/Checklist";
import { terminal3DDef } from "./hud/Terminal3D";
import { ringMetricDef } from "./hud/RingMetric";
import { versusCardDef } from "./hud/VersusCard";
import { tagMismatchDef } from "./hud/TagMismatch";
import { uiCalloutDef } from "./hud/UICallout";
import { searchMissDef } from "./hud/SearchMiss";
import { feedMissDef } from "./hud/FeedMiss";
import { phonePuzzledDef } from "./hud/PhonePuzzled";
import { typeShiftDef } from "./hud/TypeShift";
import { blurTextDef } from "./hud/BlurText";
import { odometerDef } from "./hud/Odometer";
import { focusCardDef } from "./hud/FocusCard";
import { chapterBarDef } from "./hud/ChapterBar";
import { captionTrackDef } from "./hud/CaptionTrack";
import { statProofDef } from "./hud/StatProof";
import { growthCurveDef } from "./hud/GrowthCurve";
import { entityChipsDef } from "./hud/EntityChips";
import { pinBoardDef } from "./hud/PinBoard";
import { flowLineDef } from "./hud/FlowLine";
import { bubbleZeroDef } from "./hud/BubbleZero";
import { bubbleWallDef } from "./hud/BubbleWall";
import { flowRiverDef } from "./hud/FlowRiver";
import { actionTripleDef } from "./hud/ActionTriple";
import { growthBarsDef } from "./hud/narrative/GrowthBars";
import { donutSplitDef } from "./hud/narrative/DonutSplit";
import { waterfallBridgeDef } from "./hud/narrative/WaterfallBridge";
import { radarProfileDef } from "./hud/narrative/RadarProfile";
import { waffleFillDef } from "./hud/narrative/WaffleFill";
import { stagePanelDef } from "./hud/narrative/StagePanel";
import { partCardDef } from "./hud/narrative/PartCard";
import { pixelPickerDef } from "./hud/narrative/PixelPicker";
import { pixelBarsDef } from "./hud/narrative/PixelBars";
import { pixelVerdictDef } from "./hud/narrative/PixelVerdict";
import { shotWallDef } from "./hud/narrative/ShotWall";
import { imageBarrageDef } from "./hud/narrative/ImageBarrage";
import { decodeBadgeDef } from "./hud/narrative/DecodeBadge";
import { nodeTimelineDef } from "./hud/narrative/NodeTimeline";
import { terminalFormulaDef } from "./hud/narrative/TerminalFormula";
import { outroFollowDef } from "./hud/narrative/OutroFollow";
import { riskScanDef } from "./hud/narrative/RiskScan";
import { riskTierDef } from "./hud/narrative/RiskTier";
import { eraStampDef } from "./hud/narrative/EraStamp";
import { proofShotDef } from "./hud/narrative/ProofShot";
import { withBreath } from "./breath";

/** 按用途分组:同组内是"同一类需求的可选项",挑一张用即可 */
export interface EffectGroup {
  title: string;
  effects: EffectDef<any>[];
}

export const EFFECT_GROUPS: EffectGroup[] = [
  {
    /* 全程在场的层:一张卡从 0 拉到视频结尾,让画面没有一帧"没人管" */
    title: "常驻层",
    effects: [chapterBarDef, pinBoardDef, flowLineDef, captionTrackDef],
  },
  {
    /* 证据实证:观点用真素材/真数字背书,语义可视化的核心 */
    title: "证据实证",
    effects: [statProofDef, proofShotDef],
  },
  {
    title: "数据指标",
    effects: [ringMetricDef, odometerDef, bubbleZeroDef, bubbleWallDef, flowRiverDef, rankBarsDef, growthCurveDef, growthBarsDef, donutSplitDef, waterfallBridgeDef, radarProfileDef, waffleFillDef, riskTierDef],
  },
  {
    title: "对比取舍",
    effects: [versusCardDef, tagMismatchDef],
  },
  {
    title: "金句观点",
    effects: [quoteLockupDef, punchPillDef, eraStampDef],
  },
  {
    title: "步骤流程",
    effects: [stepTimelineDef, checklistDef, nodeTimelineDef],
  },
  {
    title: "教程标注",
    effects: [termCardDef, uiCalloutDef, searchMissDef, feedMissDef, phonePuzzledDef, actionTripleDef, riskScanDef],
  },
  {
    title: "文字进场",
    effects: [blurTextDef, typeShiftDef],
  },
  {
    /* 人物锚定:效果直接"碰"人物 */
    title: "人物锚定",
    effects: [entityChipsDef],
  },
  {
    title: "场景 · 运镜",
    effects: [focusCardDef],
  },
  {
    title: "场景 · B-roll",
    effects: [terminal3DDef],
  },
  {
    /* 全屏讲解:一块面板/一张章节卡铺住口播,别的卡叠在上面 */
    title: "全屏容器",
    effects: [stagePanelDef, partCardDef],
  },
  {
    /* 像素味:硬边、台阶动作、抖动溶解(不加字体文件) */
    title: "像素卡族",
    effects: [pixelPickerDef, pixelBarsDef, pixelVerdictDef, terminalFormulaDef],
  },
  {
    /* 一堆素材铺满屏:开场「看这一堆」 */
    title: "素材墙",
    effects: [shotWallDef, imageBarrageDef],
  },
  {
    /* 揭晓:名字/关键词从乱码里解出来 */
    title: "解码揭晓",
    effects: [decodeBadgeDef],
  },
  {
    /* 片尾:最后 5 秒的收口 */
    title: "片尾收尾",
    effects: [outroFollowDef],
  },
];

// 每张卡外面套一层呼吸层(顶栏「呼吸感」打开才生效,见 breath.tsx)
for (const g of EFFECT_GROUPS) g.effects = g.effects.map(withBreath);

// 平铺列表(消费端按 id 取用;id 即 overlay JSON 的 kind)
export const EFFECTS: EffectDef<any>[] = EFFECT_GROUPS.flatMap((g) => g.effects);
