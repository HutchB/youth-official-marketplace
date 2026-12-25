import type { CommentItem, RedditItem, RunData, VideoItem } from "./types";
import { fmt, median } from "./format";

export interface ChannelInsights {
  name: string;
  count: number;
  shortCount: number;
  longCount: number;
  shortMedian: number;
  longMedian: number;
  topKeywords: Array<{ word: string; count: number }>;
  topVideos: VideoItem[];
  openingSamples: string[];
}

const STOP = new Set([
  "the", "and", "for", "with", "that", "this", "you", "your", "are", "was", "were", "have", "how", "what", "why", "from", "into", "about", "will", "can", "not", "but", "its", "his", "her", "our", "their", "they", "them", "then", "than", "out", "all", "more", "one", "two", "best", "new", "videos", "ai", "in", "on", "of", "to", "a", "an", "is", "it", "be", "by", "or", "as", "at", "we", "i",
  "一个", "这个", "那个", "什么", "怎么", "如何", "可以", "就是", "不是", "没有", "我们", "你们", "他们", "自己", "ai", "的", "了", "是", "在", "和", "与", "把", "被", "就", "都", "也", "很", "要", "会", "到", "对", "上", "下", "里", "后", "前", "中", "秒", "分钟",
]);

export function keywordsOf(texts: readonly string[], limit = 12): Array<{ word: string; count: number }> {
  const counts = new Map<string, number>();
  for (const raw of texts) {
    const text = String(raw ?? "").toLowerCase();
    const words = text.match(/[a-z][a-z0-9-]{2,}|[\u4e00-\u9fff]{2,4}/g) ?? [];
    for (const word of words) {
      if (STOP.has(word) || word.length < 2) continue;
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
    .slice(0, limit);
}

export function channelInsights(items: readonly VideoItem[], handle = ""): ChannelInsights {
  const short = items.filter((v) => (v.dur ?? 0) > 0 && (v.dur ?? 0) < 400);
  const long = items.filter((v) => (v.dur ?? 0) >= 400);
  return {
    name: handle || items[0]?.ch || "对标频道",
    count: items.length,
    shortCount: short.length,
    longCount: long.length,
    shortMedian: median(short.map((v) => v.views ?? 0)),
    longMedian: median(long.map((v) => v.views ?? 0)),
    topKeywords: keywordsOf(items.map((v) => v.title)),
    topVideos: [...items].sort((a, b) => (b.views ?? 0) - (a.views ?? 0)).slice(0, 5),
    openingSamples: items.map((v) => v.open).filter((v): v is string => Boolean(v)).slice(0, 5),
  };
}

export interface CommentGroup {
  key: "question" | "complaint" | "recommend" | "more" | "other";
  label: string;
  count: number;
  likes: number;
  quotes: Array<{ text: string; likes: number }>;
}

const COMMENT_RULES: Array<{ key: CommentGroup["key"]; label: string; re: RegExp }> = [
  { key: "question", label: "提问", re: /[?？]|怎么|如何|为什么|哪[里个款]|能不能|可以吗|吗$/ },
  { key: "complaint", label: "抱怨", re: /太差|不行|垃圾|骗|失望|广告|太贵|难用|不好|踩雷/ },
  { key: "recommend", label: "求推荐", re: /求|推荐|链接|什么软件|哪个软件|哪里买|用什么|工具名/ },
  { key: "more", label: "想要更多", re: /想看|再来|更多|续集|下一集|更新|教程|follow\s*up|more/i },
];

export function groupComments(items: readonly CommentItem[]): CommentGroup[] {
  const groups = new Map<CommentGroup["key"], CommentGroup>();
  for (const { key, label } of COMMENT_RULES) groups.set(key, { key, label, count: 0, likes: 0, quotes: [] });
  groups.set("other", { key: "other", label: "其他", count: 0, likes: 0, quotes: [] });
  for (const item of items) {
    const rule = COMMENT_RULES.find((r) => r.re.test(item.title));
    const group = groups.get(rule?.key ?? "other")!;
    group.count += 1;
    group.likes += item.likes;
    if (group.quotes.length < 4) group.quotes.push({ text: item.title, likes: item.likes });
  }
  return [...groups.values()].filter((g) => g.count > 0).sort((a, b) => b.likes - a.likes);
}

export function redditHighlights(items: readonly RedditItem[]): Array<{ title: string; sub: string; likes: number; comments: number; url: string }> {
  return [...items]
    .sort((a, b) => b.likes - a.likes)
    .slice(0, 8)
    .map((r) => ({ title: r.title, sub: r.sub, likes: r.likes, comments: r.comments ?? 0, url: r.url }));
}

export function insightsPrompt(data: RunData, profile: string): string {
  const ch = channelInsights(data.ch);
  const groups = groupComments(data.cm);
  const payload = {
    profile,
    counts: { yt: data.yt.length, tt: data.tt.length, ch: data.ch.length, cm: data.cm.length, rd: data.rd.length, x: data.x.length, xhs: data.xhs.length, dy: data.dy.length, bili: (data.bili ?? []).length },
    channel: data.ch.length ? { name: ch.name, shortMedian: ch.shortMedian, longMedian: ch.longMedian, shortCount: ch.shortCount, longCount: ch.longCount, keywords: ch.topKeywords.slice(0, 8), top: ch.topVideos.map((v) => ({ title: v.title, views: v.views })) } : null,
    comments: groups.map((g) => ({ label: g.label, count: g.count, likes: g.likes, quotes: g.quotes.slice(0, 2).map((q) => q.text) })),
    reddit: data.rd.slice(0, 5).map((r) => ({ title: r.title, likes: r.likes, sub: r.sub })),
    topTitles: { yt: data.yt.slice(0, 5).map((v) => v.title), tt: data.tt.slice(0, 5).map((v) => v.title) },
  };
  return `你是内容策略分析师。根据下面抓到的真实数据，写 4–6 条可执行洞察，每条必须带数据依据和具体做法，不要编数据，不要泛泛而谈。
只输出 JSON 数组：[{"h":"一句话洞察","p":"数据依据与做法"}]
数据：${JSON.stringify(payload).slice(0, 5000)}`;
}

export function parseInsights(raw: string): Array<{ h: string; p: string }> {
  const text = String(raw ?? "");
  try {
    const arr = JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1)) as unknown;
    if (Array.isArray(arr)) {
      const out = arr
        .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object")
        .map((x) => ({ h: String(x.h ?? x.title ?? ""), p: String(x.p ?? x.detail ?? x.why ?? "") }))
        .filter((x) => x.h);
      if (out.length) return out;
    }
  } catch {
    /* fall through */
  }
  const lines = text.split(/\r?\n/).map((l) => l.replace(/^[-*\d.、)\s]+/, "").trim()).filter(Boolean);
  return lines.slice(0, 6).map((line, i) => ({ h: `洞察 ${i + 1}`, p: line }));
}

export function formatCount(n: number): string {
  return fmt(n);
}
