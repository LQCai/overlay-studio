/**
 * 内容框架库。
 *
 * 每个槽位带四样东西:叙事任务、建议占比、填空句式、真实例句和反例。
 * 例句和反例全部取自仓库里的稿件(manuscript/ep16、ep19、ep39、ep44、ep20),不是编的 ——
 * 对「不擅长文字表达」的人,槽位名只给骨架,句式和例句才是能照着填的东西。
 *
 * 占比只有现象解释型是实测:ep39 的口播分段给了秒数,ep44 的结构表带「约秒」列。
 * 结果前置型两篇(ep16、ep19)的结构表都没有秒数,占比是粗估,跑两期后按实测改。
 */

export interface FrameworkSlot {
  id: string;
  name: string;
  /** 这一槽要干的事 */
  task: string;
  /** 建议时长占比 */
  share: string;
  required: boolean;
  /** 填空句式 */
  pattern: string;
  /** 稿件里的原句 */
  example: string;
  /** 什么算没填好 */
  antiExample: string;
  /** 例句出处 */
  source: string;
}

export interface Framework {
  id: string;
  name: string;
  summary: string;
  slots: FrameworkSlot[];
}

export const FRAMEWORKS: Framework[] = [
  {
    id: "result-first",
    name: "结果前置型",
    summary: "先给结果再讲凭什么。原稿:ep16(4w 播放)、ep19。占比是粗估,两篇结构表都没有秒数。",
    slots: [
      {
        id: "result",
        name: "结果前置",
        task: "一句话给数字或时间,先给证明",
        share: "约 8%",
        required: true,
        pattern: "我这条【品类】链接,【时间跨度】里【数字结果】。",
        example: "遥控车这条最近在持续卖出,每天曝光大致在 500 上下浮动,点击率长期能超过 10%。",
        antiExample: "只说「我最近做得还不错」,没有数字也没有时间。",
        source: "ep19",
      },
      {
        id: "contrast",
        name: "反差或真话",
        task: "懒、懵、踩坑、痛点,削弱「只会吹牛」",
        share: "约 8%",
        required: true,
        pattern: "其实我【承认的短板】,但【结果照样】。",
        example: "前半个月很懒、上新不多。",
        antiExample: "变成「我很努力所以成功」—— 归因里写过,承认懒比这句更像真人。",
        source: "ep16",
      },
      {
        id: "anchor",
        name: "锚定",
        task: "品类 + 具体品,或具体看哪个数",
        share: "约 7%",
        required: true,
        pattern: "就拿【具体品 / 具体指标】来说。",
        example: "玩具 + 遥控车。",
        antiExample: "只说大类「玩具」,不落到具体品。",
        source: "ep16",
      },
      {
        id: "proof",
        name: "证据",
        task: "价差验证、两个数、读图",
        share: "约 30%",
        required: true,
        pattern: "我回头看【数据来源】,发现【两个数】和【它们的关系】。",
        example: "点击率抬上去之后曝光跟着往上走,点击率往下掉曝光也慢慢往下蹭。",
        antiExample: "只给单日一个数不看趋势;或者数字写成绝对值不说「约」。",
        source: "ep19",
      },
      {
        id: "action",
        name: "动作",
        task: "具体到能照做",
        share: "约 25%",
        required: true,
        pattern: "我做了【三件具体的事】。",
        example: "积极回复,问啥答啥、补图补视频;在心理底价内让一点利。",
        antiExample: "写成「优化一下标题」「做好服务」这种没法照做的。",
        source: "ep19",
      },
      {
        id: "boundary",
        name: "边界或实话",
        task: "什么情况下不成立、我不这么做",
        share: "约 10%",
        required: true,
        pattern: "但【什么情况下不成立 / 我不这么做】。",
        example: "让利不是无限降价,只在我能接受的区间里让。",
        antiExample: "整篇没有边界 —— ep16 下期优化方向第一条就是补一句合规风险提示。",
        source: "ep19",
      },
      {
        id: "close",
        name: "收束一句",
        task: "可被截图传播",
        share: "约 12%",
        required: true,
        pattern: "【一句贴近这条经历的判断】。",
        example: "货源之外,选爆款最重要。",
        antiExample: "万能鸡汤 —— 公式第 9 条原话是「别太万能鸡汤,贴近这条经历」。",
        source: "ep16",
      },
      {
        id: "discover",
        name: "发现路径",
        task: "怎么碰上的:抖音、评论区、刷到",
        share: "挤占证据与动作",
        required: false,
        pattern: "我是【在哪】刷到它的。",
        example: "刷抖音刷到,跨平台热点。",
        antiExample: "—",
        source: "ep16",
      },
      {
        id: "timeline",
        name: "时间线",
        task: "几天有人问、几天开单",
        share: "挤占证据与动作",
        required: false,
        pattern: "第【N】天【发生了什么】。",
        example: "3–4 天有人问 → 第 5 天开单。",
        antiExample: "—",
        source: "ep16",
      },
      {
        id: "scale",
        name: "放大复制",
        task: "证明不是运气一次",
        share: "挤占证据与动作",
        required: false,
        pattern: "后来我又【做了什么】,结果【一样成立】。",
        example: "复制两链接、上新实拍、改标题文案。",
        antiExample: "—",
        source: "ep16",
      },
    ],
  },
  {
    id: "phenomenon",
    name: "现象解释型",
    summary: "≈SCQA:现象 → 原因 → 怎么办。原稿:ep39、ep44、ep20。占比是实测。",
    slots: [
      {
        id: "hook",
        name: "钩子",
        task: "现象问句 + 计数承诺",
        share: "8–14%",
        required: true,
        pattern: "为什么【现象】?我这里有【N】个原因 / 【N】种情况。",
        example: "为什么最近闲鱼新发的链接,曝光都是 0?我有两个猜测,以及应对方法。",
        antiExample: "开头先铺背景。背景该放在原因段。",
        source: "ep39",
      },
      {
        id: "cause1",
        name: "原因①",
        task: "解惑:一句话定性 + 可核对的判断方法",
        share: "28–30%",
        required: true,
        pattern: "第【N】个原因是【一句话定性】,判断方法是【可核对的动作】。",
        example: "打开宝贝点右下角的管理,如果不显示「推广宝贝」,很可能被审核了。",
        antiExample: "把猜测说成官方结论;或者只给结论不给判断方法。",
        source: "ep44",
      },
      {
        id: "cause2",
        name: "原因②",
        task: "解惑:同上",
        share: "15–28%",
        required: true,
        pattern: "第【N】个原因是【一句话定性】,判断方法是【可核对的动作】。",
        example: "第二个猜测,也是更多博主所说的,无忧卖和超级擦亮的初始流量池变大了,自然流减少。",
        antiExample: "把猜测说成官方结论;或者只给结论不给判断方法。",
        source: "ep39",
      },
      {
        id: "fix",
        name: "怎么办",
        task: "可执行,有顺序有阈值",
        share: "22–23%",
        required: true,
        pattern: "先【第一步 + 阈值】,再【第二步】,最后【第三步】。",
        example: "先 24 小时四数看卡在哪一环 → 拖后腿先清 → 点击率长期约 3% 以下先改主图再投。",
        antiExample: "只说「优化素材」,没有顺序也没有阈值。",
        source: "ep44",
      },
      {
        id: "close",
        name: "收束",
        task: "好记一句,不绝对化",
        share: "8–11%",
        required: true,
        pattern: "【一句不绝对化的判断】。",
        example: "超擦是放大器,不是救命针。",
        antiExample: "收束变成承诺 —— 红线里写明了不承诺上新数量与流量增长的固定关系。",
        source: "ep44",
      },
      {
        id: "conflict",
        name: "矛盾",
        task: "把怪现象说成「明明…却…」,让观众对号入座",
        share: "约 13%",
        required: false,
        pattern: "明明【已经发生的事】,却【反常的结果】。",
        example: "明明浏览有十几个甚至更多,曝光还显示 0。",
        antiExample: "ep44、ep20 没有这一槽,所以它是可选的。",
        source: "ep39",
      },
    ],
  },
];

export function findFramework(id?: string): Framework | undefined {
  return id ? FRAMEWORKS.find((f) => f.id === id) : undefined;
}
