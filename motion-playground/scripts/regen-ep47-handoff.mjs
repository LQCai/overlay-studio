#!/usr/bin/env node
/**
 * One-shot: regen ep47 handoff cards from 当前字幕.srt
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const handoff = path.join(
  ROOT,
  "exports/projects/ep47-overlay-b6a3f915/handoff",
);

function toSec(t) {
  const m = t.trim().match(/^(\d+):(\d+):(\d+)[,.](\d+)$/);
  if (!m) return NaN;
  return (
    Number(m[1]) * 3600 +
    Number(m[2]) * 60 +
    Number(m[3]) +
    Number(m[4]) / 1000
  );
}

function parseSrt(text) {
  const lines = [];
  const blocks = text.replace(/\r/g, "").split(/\n\s*\n/);
  for (const block of blocks) {
    const rows = block.split("\n").filter((r) => r.trim());
    const ti = rows.findIndex((r) => r.includes("-->"));
    if (ti === -1) continue;
    const [a, b] = rows[ti].split("-->");
    const start = toSec(a);
    const end = toSec(b);
    const body = rows.slice(ti + 1).join(" ").trim();
    if (!Number.isFinite(start) || !Number.isFinite(end) || !body) continue;
    lines.push({ start, end, text: body });
  }
  return lines.sort((a, b) => a.start - b.start);
}

function stepMs(start, end, n) {
  const dur = Math.max(end - start, 0.5);
  return Math.round(((dur * 1000) / Math.max(n, 1)) * 0.9);
}

const srtPath = path.join(handoff, "当前字幕.srt");
const curPath = path.join(handoff, "当前编排.json");
const srt = parseSrt(fs.readFileSync(srtPath, "utf8"));
const duration = srt[srt.length - 1].end;
const doc = JSON.parse(fs.readFileSync(curPath, "utf8"));

const cards = [
  {
    id: "card-1",
    kind: "chapter-bar",
    start: 0,
    end: duration,
    params: {
      theme: "dark",
      chapters:
        "标签定流量 0 | 三类标签 24 | 搜索排名 57 | 货找人推荐 98 | 人群乱断流 141 | 破局拉粉 178",
      accent: "blue",
      showProgress: true,
      progMode: "fill",
      progAlpha: 0.25,
    },
  },
  {
    id: "card-2",
    kind: "blur-text",
    start: 0.133,
    end: 7.633,
    params: {
      theme: "dark",
      position: "center",
      text: "链接标签|行为权重|+人群标签|=*总流量*",
      staggerMs: stepMs(0.133, 7.633, 4),
      accent: "blue",
    },
  },
  {
    id: "card-3",
    kind: "punch-pill",
    start: 7.7,
    end: 11.3,
    params: {
      theme: "dark",
      position: "top-left",
      text: "人群乱了 = 断流？",
      accent: "alert",
    },
  },
  {
    id: "card-4",
    kind: "quote-lockup",
    start: 11.366,
    end: 16.866,
    params: {
      theme: "dark",
      side: "left",
      quote: "听着像|*玄学*|其实是|推给不会买的人",
      author: "— 平台推流",
      accent: "alert",
    },
  },
  {
    id: "card-5",
    kind: "type-shift",
    start: 16.866,
    end: 24.4,
    params: {
      theme: "dark",
      position: "center",
      lines: "*三类标签*|— 链接 / 人群 / 优化 一条讲清",
      shiftAtMs: stepMs(16.866, 24.4, 2),
      accent: "blue",
      dimAt: 24.4,
    },
  },
  {
    id: "card-6",
    kind: "step-timeline",
    start: 24.4,
    end: 47.766,
    params: {
      theme: "dark",
      position: "left",
      title: "《*三类标签*》",
      accent: "blue",
      steps: "商品链接标签|用户人群标签|行为权重标签",
      revealed: 3,
      tagZh: "闲鱼流量",
      nowZh: "正在讲",
    },
    dimAt: 56.733,
  },
  {
    id: "card-7",
    kind: "term-card",
    start: 28.966,
    end: 34.433,
    params: {
      theme: "dark",
      position: "right",
      en: "Listing Tags",
      term: "商品链接标签",
      def: "类目、品牌、成色；发布时可自己编辑。",
      accent: "blue",
    },
    dimAt: 47.766,
  },
  {
    id: "card-8",
    kind: "pin-board",
    start: 40.2,
    end: 47.766,
    seg: "three-tags",
    params: {
      theme: "dark",
      position: "right",
      title: "匹配示例",
      subtitle: "常搜玩具车",
      items: "浏览模型玩具|标签相匹配|更容易刷到",
      stepMs: stepMs(40.2, 47.766, 3),
      accent: "blue",
    },
    dimAt: 56.733,
  },
  {
    id: "card-9",
    kind: "checklist",
    start: 47.766,
    end: 56.733,
    params: {
      theme: "dark",
      position: "right",
      title: "行为权重标签",
      items: "浏览量|咨询量|点击率|咨询率",
      checked: 4,
      stepMs: stepMs(47.766, 56.733, 4),
      accent: "blue",
    },
    dimAt: 56.733,
  },
  {
    id: "card-10",
    kind: "versus-card",
    start: 56.733,
    end: 63.0,
    params: {
      theme: "dark",
      aKicker: "商品标签",
      aTitle: "+ 行为权重",
      aSub: "定搜索排名",
      aAccent: "blue",
      bKicker: "决定",
      bTitle: "类目 / 关键词",
      bSub: "搜索流量从这儿来",
      winner: "a",
    },
    dimAt: 66.833,
  },
  {
    id: "card-11",
    kind: "odometer",
    start: 66.833,
    end: 70.3,
    params: {
      theme: "dark",
      position: "right",
      kicker: "EXPOSURE",
      value: 1000,
      unit: "次",
      label: "相同流量池曝光",
      accent: "blue",
    },
    dimAt: 70.3,
  },
  {
    id: "card-12",
    kind: "growth-bars",
    start: 70.3,
    end: 83.266,
    params: {
      theme: "dark",
      position: "left",
      title: "同品*千次曝光* · 谁更吸睛",
      note: "浏览次数对比",
      aLabel: "你",
      aValue: 100,
      bLabel: "同行",
      bValue: 50,
      unit: "次浏览",
      sticker: "+100%",
      pointsTitle: "",
      points: "",
      times: "0.2|0.9|1.8|2.8|3.6",
      pointTimes: "2.4|2.9|3.4",
      accent: "blue",
    },
    dimAt: 97.5,
  },
  {
    id: "card-13",
    kind: "ring-metric",
    start: 76.2,
    end: 88.7,
    params: {
      theme: "dark",
      position: "right",
      kicker: "RANK",
      value: 72,
      max: 100,
      unit: "%",
      label: "权重高 → 类目排名升",
      accent: "blue",
    },
    dimAt: 97.5,
  },
  {
    id: "card-14",
    kind: "pin-board",
    start: 83.266,
    end: 97.1,
    seg: "search",
    params: {
      theme: "dark",
      position: "left",
      title: "搜索逻辑",
      subtitle: "人找货",
      items: "停留变长|排名抬高|权重高→标签靠前",
      stepMs: stepMs(83.266, 97.1, 3),
      accent: "blue",
    },
    dimAt: 97.5,
  },
  {
    id: "card-15",
    kind: "versus-card",
    start: 97.5,
    end: 105.433,
    params: {
      theme: "dark",
      aKicker: "搜索",
      aTitle: "人找货",
      aSub: "前两标签主导",
      aAccent: "blue",
      bKicker: "推荐",
      bTitle: "货找人",
      bSub: "+ 人群标签",
      winner: "none",
    },
    dimAt: 109.333,
  },
  {
    id: "card-16",
    kind: "punch-pill",
    start: 105.466,
    end: 109.266,
    params: {
      theme: "dark",
      position: "top-right",
      text: "首页推荐 · 猜你喜欢",
      accent: "orange",
    },
    dimAt: 133.066,
  },
  {
    id: "card-17",
    kind: "blur-text",
    start: 109.333,
    end: 115.1,
    params: {
      theme: "dark",
      position: "center",
      text: "商品标签|×|人群标签|=*被刷到*",
      staggerMs: stepMs(109.333, 115.1, 4),
      accent: "orange",
    },
    dimAt: 133.066,
  },
  {
    id: "card-18",
    kind: "pin-board",
    start: 115.1,
    end: 124.233,
    seg: "recommend",
    params: {
      theme: "dark",
      position: "left",
      title: "弱协同",
      subtitle: "关系网 / Wifi",
      items: "推给有意向的人|权重好才加推|条件满足才推流",
      stepMs: stepMs(115.1, 124.233, 3),
      accent: "orange",
    },
    dimAt: 133.066,
  },
  {
    id: "card-19",
    kind: "punch-pill",
    start: 124.233,
    end: 127.866,
    params: {
      theme: "dark",
      position: "bottom",
      text: "权重好 · 才加推",
      accent: "orange",
    },
    dimAt: 133.066,
  },
  {
    id: "card-20",
    kind: "waterfall-bridge",
    start: 127.866,
    end: 133.066,
    params: {
      theme: "dark",
      position: "right",
      kickerEn: "FEED",
      kickerZh: "推荐限流",
      title: "权重下降 · 推流减少",
      bridgeStart: "初始权重:100",
      steps: "权重拉低:-35",
      endLabel: "剩余推荐",
      unit: "%",
      times: "0.2|3.0",
      stepTimes: "1.0",
      accent: "orange",
    },
    dimAt: 140.7,
  },
  {
    id: "card-21",
    kind: "quote-lockup",
    start: 133.066,
    end: 140.7,
    params: {
      theme: "dark",
      side: "right",
      quote: "商品+行为|定搜索|+人群|定推荐",
      author: "— 本节 recap",
      accent: "blue",
    },
    dimAt: 140.7,
  },
  {
    id: "card-22",
    kind: "punch-pill",
    start: 140.7,
    end: 146.833,
    params: {
      theme: "dark",
      position: "top-left",
      text: "人群乱 = 找错人",
      accent: "alert",
    },
    dimAt: 157.066,
  },
  {
    id: "card-23",
    kind: "checklist",
    start: 146.833,
    end: 155.733,
    params: {
      theme: "dark",
      position: "left",
      title: "断流链条",
      items: "匹配不到人|兴趣低|权重降|推流减|断流",
      checked: 5,
      stepMs: stepMs(146.833, 155.733, 5),
      accent: "alert",
    },
    dimAt: 157.066,
  },
  {
    id: "card-24",
    kind: "pin-board",
    start: 157.066,
    end: 171.033,
    seg: "causes",
    params: {
      theme: "dark",
      position: "right",
      title: "常见原因",
      subtitle: "人群乱",
      items: "错误补单拉路人|标签写错|买家不感兴趣",
      stepMs: stepMs(157.066, 171.033, 3),
      accent: "alert",
    },
    dimAt: 178.3,
  },
  {
    id: "card-25",
    kind: "type-shift",
    start: 171.033,
    end: 178.3,
    params: {
      theme: "dark",
      position: "center",
      lines: "*解决办法*|— 其实很简单",
      shiftAtMs: 900,
      accent: "blue",
    },
    dimAt: 178.3,
  },
  {
    id: "card-26",
    kind: "focus-card",
    start: 178.3,
    end: 198.833,
    lintOff: ["missing-cam"],
    params: {
      theme: "dark",
      bg: "dark",
      side: "right",
      eyebrow: "破局",
      items: "粉丝价|投源优惠|拉精准粉",
      stepMs: stepMs(178.3, 198.833, 3),
      camSrc: "",
      accent: "blue",
      showRing: true,
    },
    dimAt: 202.266,
  },
  {
    id: "card-27",
    kind: "checklist",
    start: 186.933,
    end: 201.866,
    params: {
      theme: "dark",
      position: "left",
      title: "精准人群进场",
      items: "意向客户|点击概率大|提升行为权重",
      checked: 3,
      stepMs: stepMs(186.933, 201.866, 3),
      accent: "blue",
    },
    dimAt: 202.266,
  },
  {
    id: "card-28",
    kind: "quote-lockup",
    start: 202.266,
    end: duration,
    params: {
      theme: "dark",
      side: "right",
      quote: "剩下的|就是|*持续上新*",
      author: "— 收尾",
      accent: "blue",
    },
  },
];

cards.sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));

for (const c of cards) {
  if (c.dimAt != null) {
    c.params = { ...c.params, dimAt: c.dimAt };
    delete c.dimAt;
  }
}

doc.srt = srt;
doc.cards = cards;
doc.theme = doc.theme ?? "dark";
doc.glow = doc.glow ?? false;

fs.writeFileSync(curPath, JSON.stringify(doc, null, 2) + "\n", "utf8");
console.log(`Wrote ${cards.length} cards, duration ${duration.toFixed(3)}s → ${curPath}`);