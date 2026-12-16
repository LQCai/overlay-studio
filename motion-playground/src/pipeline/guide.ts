/**
 * 写作页每一段的「dbs 怎么想」。
 * 每条都能在对应 Skill 的正文里找到出处,只摘对写口播当场用得上的部分,不搬完整方法论。
 */
import type { StageId } from "./types";

export interface StageGuide {
  from: string;
  asks: string[];
}

export const STAGE_GUIDE: Partial<Record<StageId, StageGuide>> = {
  topic: {
    from: "dbs-content · dbs-jtbd · dbs-hook",
    asks: [
      "选题和形式一起定:dbs-content 第一步先问「你的选题是什么?打算用什么形式做」——下面 10 种口播结构各自标了适合场景。",
      "观众的任务写成一句:dbs-jtbd 的格式是「当 [情境],想要 [推进的进展],以便 [得到的结果]」,进展写成变化,不是动作。",
      "开头素材先盘点:dbs-hook 的五类素材(数据 / 故事 / 金句 / 权威 / 痛点)占 3 类以上,才撑得起一个抓人的开头。",
    ],
  },
  viewpoint: {
    from: "dbs-resonate · dbs-standard-answer",
    asks: [
      "一篇只留一个核心主张:如果只能留一句,留哪一句?其他内容只能是证据、案例、解释或行动建议(dbs-resonate)。",
      "写清观众看完做什么:理解、认同、释然、收藏、评论、分享或行动 —— 选一个主要动作。",
      "命题审查五项:绝对化 / 因果跳跃 / 定义偷换 / 经验普遍化 / 反向推断,中了就收窄或重构(dbs-standard-answer)。",
    ],
  },
  proof: {
    from: "dbs-standard-answer · dbs-content-risk-check",
    asks: [
      "每条证据写清四件事:支撑哪个说法、来源、类型、核实过没有。",
      "官方原文 > 行业通行做法 > 我的观察:别把个人观察写成平台结论,单个案例别扩成所有场景的规律。",
      "查过但没找到的写进「还缺什么」,别编来源;红线在观点那一段,发布前对一遍。",
    ],
  },
  script: {
    from: "dbs-hook · dbs-script-flow",
    asks: [
      "开头 = 话题 + Hook + 可信度:5 秒内独立成立,不假设观众看过标题;留悬念,别直接给答案(dbs-hook)。",
      "每段回答一个问题,讲完留下下一个问题 —— 下一段的第一句接住它(dbs-script-flow:逻辑衔接)。",
      "口播流畅度:单句超过 30 字要警惕,删掉「首先 / 其次 / 总而言之」这类书面连接词;草稿下面会实时标出来。",
    ],
  },
};
