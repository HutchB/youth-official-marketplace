import type { CollectInput, CommentItem, RedditItem, RunData, RunsLog, VideoItem } from "../../../domain/types";
import { EMPTY_RUN } from "../../../domain/types";
import { dedupeBy, list, parseCount, parseDuration } from "../../../domain/format";
import { fetchJson, type AppDeps } from "./deps";
import { sharedBrowserFallbackGuard } from "../../../domain/browser-fallback-guard";
import { DOMESTIC_META, type DomesticPlatform } from "../../../domain/domestic-platform";

type Obj = Record<string, unknown>;

export function friendlyNetworkError(message: string): string {
  if (/Error invoking remote method|Couldn't connect|Failed to connect|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ETIMEOUT|fetch failed|network|socket hang up|connect timeout|aborted/i.test(message)) {
    return "网络连接失败：无法连通该平台（海外平台通常需要开启 VPN/代理后重试；国内平台可稍后重试或改用链接解析）。";
  }
  return message;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isObj(v: unknown): v is Obj {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v);
}

/** 在深层 JSON 里找出满足条件的所有对象（有深度和数量上限，避免坏页面卡死）。 */
export function deepFind(root: unknown, match: (v: Obj) => boolean, limit = 400): Obj[] {
  const out: Obj[] = [];
  const stack: unknown[] = [root];
  let visited = 0;
  while (stack.length && out.length < limit && visited < 60000) {
    const cur = stack.pop();
    visited += 1;
    if (Array.isArray(cur)) {
      for (let i = cur.length - 1; i >= 0; i -= 1) stack.push(cur[i]);
      continue;
    }
    if (!isObj(cur)) continue;
    if (match(cur)) out.push(cur);
    for (const value of Object.values(cur)) if (value && typeof value === "object") stack.push(value);
  }
  return out;
}

export function deepFindKey(root: unknown, key: string, limit = 80): unknown[] {
  const out: unknown[] = [];
  const stack: unknown[] = [root];
  let visited = 0;
  while (stack.length && out.length < limit && visited < 60000) {
    const cur = stack.pop();
    visited += 1;
    if (Array.isArray(cur)) {
      for (let i = cur.length - 1; i >= 0; i -= 1) stack.push(cur[i]);
      continue;
    }
    if (!isObj(cur)) continue;
    if (key in cur) out.push(cur[key]);
    for (const value of Object.values(cur)) if (value && typeof value === "object") stack.push(value);
  }
  return out;
}

export function textRuns(value: unknown): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map((part) => (isObj(part) ? String(part.text ?? "") : String(part ?? ""))).join("");
  if (isObj(value)) {
    if (typeof value.simpleText === "string") return value.simpleText;
    if (Array.isArray(value.runs)) return textRuns(value.runs);
    if (typeof value.content === "string") return value.content;
  }
  return "";
}

export function parseYouTubeInitialData(html: string): unknown | null {
  const marker = "ytInitialData";
  const at = html.indexOf(marker);
  if (at < 0) return null;
  const brace = html.indexOf("{", at);
  if (brace < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = brace; i < html.length; i += 1) {
    const ch = html[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(brace, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

/** 解析 YouTube 页面里的 videoRenderer（搜索页与频道页共用）。 */
export function youtubeVideosFromHtml(html: string): VideoItem[] {
  const data = parseYouTubeInitialData(html);
  if (!data) return [];
  const renderers = deepFind(data, (v) => typeof v.videoId === "string" && Boolean(v.title || v.headline));
  const items: VideoItem[] = [];
  for (const v of renderers) {
    const id = String(v.videoId ?? "");
    if (!id) continue;
    const title = textRuns(v.title) || textRuns(v.headline);
    const views = parseCount(textRuns(v.viewCountText) || textRuns(v.shortViewCountText));
    const owner = isObj(v.ownerText) ? textRuns(v.ownerText) : isObj(v.longBylineText) ? textRuns(v.longBylineText) : isObj(v.channelThumbnailSupportedRenderers) ? textRuns(v.ownerText) : "";
    const thumbs = isObj(v.thumbnail) && Array.isArray(v.thumbnail.thumbnails) ? (v.thumbnail.thumbnails as Array<{ url?: string }>) : [];
    const rawThumb = thumbs.length ? thumbs[thumbs.length - 1]?.url : undefined;
    const thumb = rawThumb ? (rawThumb.startsWith("//") ? `https:${rawThumb}` : rawThumb) : id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : undefined;
    const published = textRuns(v.publishedTimeText);
    items.push({
      id,
      title: title || "(无标题)",
      ch: owner.replace(/^@/, ""),
      views,
      dur: parseDuration(textRuns(v.lengthText)),
      url: `https://www.youtube.com/watch?v=${id}`,
      thumb,
      date: published || undefined,
    });
  }
  return dedupeBy(items, (x) => x.url);
}

export function youtubeChannelInfo(html: string): { name?: string; subs?: number } {
  const title = /<meta property="og:title" content="([^"]+)"/.exec(html)?.[1];
  const subMatch = /"subscriberCountText":\{[^}]*"simpleText":"([^"]+)"/.exec(html) ?? /"subscriberCountText":\{"accessibility":\{"accessibilityData":\{"label":"([^"]+)"/.exec(html);
  const subs = parseCount(subMatch?.[1]);
  return { name: title ? decodeHtml(title) : undefined, subs };
}

export function decodeHtml(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&nbsp;|&ensp;|&emsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

export function parseTikTokHtml(html: string, range?: string): VideoItem[] {
  let data: unknown = null;
  const rehydrate = /<script[^>]+id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/i.exec(html);
  if (rehydrate?.[1]) {
    try {
      data = JSON.parse(rehydrate[1]);
    } catch {
      data = null;
    }
  }
  if (!data) {
    const sigi = /<script[^>]+id="SIGI_STATE"[^>]*>([\s\S]*?)<\/script>/i.exec(html);
    if (sigi?.[1]) {
      try {
        data = JSON.parse(sigi[1]);
      } catch {
        data = null;
      }
    }
  }
  if (!data) return [];
  const items: VideoItem[] = [];
  for (const v of deepFind(data, (o) => typeof o.id === "string" && typeof o.desc === "string" && isObj(o.stats))) {
    const stats = v.stats as Obj;
    const author = isObj(v.author) ? String(v.author.uniqueId ?? v.author.nickname ?? "") : "";
    const id = String(v.id);
    const desc = String(v.desc ?? "");
    items.push({
      id,
      title: desc.replace(/\s+/g, " ").slice(0, 140) || "(无标题)",
      ch: author,
      views: Number(stats.playCount ?? 0),
      likes: Number(stats.diggCount ?? 0),
      dur: Number(v.duration ?? (isObj(v.video) ? v.video.duration : 0) ?? 0) || null,
      url: `https://www.tiktok.com/@${author}/video/${id}`,
      thumb: (() => {
        const raw = isObj(v.video) && isObj(v.video.cover) ? String(v.video.cover.url ?? "") : "";
        return raw ? (raw.startsWith("//") ? `https:${raw}` : raw) : undefined;
      })(),
      q: range,
      open: desc.slice(0, 160),
    });
  }
  return dedupeBy(items, (x) => x.url);
}

export function parseRedditListing(json: unknown): RedditItem[] {
  const children = deepFindKey(json, "children")[0];
  if (!Array.isArray(children)) return [];
  const out: RedditItem[] = [];
  for (const entry of children) {
    const d = isObj(entry) && isObj(entry.data) ? entry.data : null;
    if (!d || typeof d.title !== "string") continue;
    const permalink = typeof d.permalink === "string" ? d.permalink : "";
    out.push({
      title: d.title,
      sub: String(d.subreddit ?? ""),
      likes: Number(d.score ?? d.ups ?? 0),
      comments: Number(d.num_comments ?? 0),
      url: permalink ? `https://www.reddit.com${permalink}` : String(d.url ?? ""),
    });
  }
  return out;
}

export function parseSyndicationTweets(html: string, handle: string): VideoItem[] {
  const nextData = /<script[^>]+id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i.exec(html);
  let data: unknown = null;
  if (nextData?.[1]) {
    try {
      data = JSON.parse(nextData[1]);
    } catch {
      data = null;
    }
  }
  if (!data) return [];
  const tweets = deepFind(
    data,
    (o) => typeof o.full_text === "string" && (o.public_metrics !== undefined || o.favorite_count !== undefined || o.created_at !== undefined),
  );
  const out: VideoItem[] = [];
  for (const t of tweets) {
    const text = String(t.full_text ?? "").replace(/\s+/g, " ").slice(0, 200);
    const metrics = isObj(t.public_metrics) ? t.public_metrics : {};
    const id = String(t.id_str ?? t.id ?? "");
    const created = typeof t.created_at === "string" ? t.created_at.slice(0, 10) : "";
    const likes = Number(t.favorite_count ?? metrics.like_count ?? 0);
    const ext = isObj(t.ext_views) ? t.ext_views : {};
    const views = Number(t.views ?? metrics.impression_count ?? ext.view_count ?? 0);
    if (!text) continue;
    out.push({ title: text, ch: handle, views, likes, url: id ? `https://x.com/${handle}/status/${id}` : `https://x.com/${handle}`, date: created, q: handle });
  }
  return dedupeBy(out, (x) => x.url);
}

export function parseGenericCards(html: string, platform: string, keyword: string): VideoItem[] {
  // 小红书 / 抖音等页面常常带一份初始 JSON；用通用的对象形状猜测取数，取不到就返回空。
  const script = /<script[^>]*>({[\s\S]*?"(?:noteId|aweme_id|awemeId)"[\s\S]*?})<\/script>/i.exec(html);
  let data: unknown = null;
  if (script?.[1]) {
    try {
      data = JSON.parse(script[1]);
    } catch {
      data = null;
    }
  }
  if (!data) return [];
  const items: VideoItem[] = [];
  const nodes = deepFind(data, (o) => (typeof o.noteId === "string" || typeof o.aweme_id === "string") && (o.title !== undefined || o.desc !== undefined));
  for (const n of nodes) {
    const isDy = typeof n.aweme_id === "string";
    const id = String(n.noteId ?? n.aweme_id ?? "");
    const stats = isObj(n.interact_info)
      ? n.interact_info
      : isObj(n.statistics)
        ? n.statistics
        : {};
    const title = String(n.title ?? n.desc ?? "").replace(/\s+/g, " ").slice(0, 100);
    const user = isObj(n.user) ? String(n.user.nickname ?? n.user.nickName ?? "") : "";
    items.push({
      id,
      title: title || "(无标题)",
      ch: user,
      views: Number((stats as Obj).play_count ?? (stats as Obj).playCount ?? 0) || undefined,
      likes: Number((stats as Obj).liked_count ?? (stats as Obj).digg_count ?? (stats as Obj).like_count ?? 0),
      collects: Number((stats as Obj).collected_count ?? (stats as Obj).collect_count ?? 0),
      comments: Number((stats as Obj).comment_count ?? 0),
      shares: Number((stats as Obj).share_count ?? 0),
      url: isDy ? `https://www.douyin.com/video/${id}` : `https://www.xiaohongshu.com/explore/${id}`,
      q: keyword,
    });
  }
  return dedupeBy(dedupeBy(items, (x) => x.url), (x) => x.title).map((x) => ({ ...x, q: platform }));
}

/** 抖音页面内嵌 RENDER_DATA / _ROUTER_DATA 的解析（URL 编码 JSON）。 */
export function parseDouyinHtml(html: string, keyword: string): VideoItem[] {
  const candidates: unknown[] = [];
  const render = /<script[^>]+id=["']RENDER_DATA["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  if (render?.[1]) {
    try {
      candidates.push(JSON.parse(decodeURIComponent(render[1].trim())));
    } catch {
      /* ignore */
    }
  }
  const router = /window\._ROUTER_DATA\s*=\s*([\s\S]*?)\s*<\/script>/i.exec(html);
  if (router?.[1]) {
    try {
      candidates.push(JSON.parse(router[1].trim()));
    } catch {
      /* ignore */
    }
  }
  const out: VideoItem[] = [];
  for (const data of candidates) {
    for (const n of deepFind(data, (o) => (typeof o.aweme_id === "string" || typeof o.awemeId === "string") && (o.desc !== undefined || o.title !== undefined))) {
      const id = String(n.aweme_id ?? n.awemeId ?? "");
      if (!id) continue;
      const stats = isObj(n.statistics) ? n.statistics : isObj(n.stats) ? n.stats : {};
      const author = isObj(n.author) ? String(n.author.nickname ?? "") : isObj(n.user) ? String(n.user.nickname ?? "") : "";
      const title = String(n.desc ?? n.title ?? "").replace(/\s+/g, " ").slice(0, 120);
      out.push({
        id,
        title: title || "(无标题)",
        ch: author,
        likes: Number((stats as Obj).digg_count ?? (stats as Obj).diggCount ?? (stats as Obj).like_count ?? 0),
        collects: Number((stats as Obj).collect_count ?? 0),
        comments: Number((stats as Obj).comment_count ?? 0),
        shares: Number((stats as Obj).share_count ?? 0),
        dur: Number((isObj(n.video) ? n.video.duration : 0) ?? 0) || null,
        url: `https://www.douyin.com/video/${id}`,
        q: keyword,
      });
    }
  }
  return dedupeBy(out, (x) => x.url);
}

/** 小红书页面内嵌 window.__INITIAL_STATE__ 的解析。 */
export function parseXiaohongshuHtml(html: string, keyword: string): VideoItem[] {
  const state = /window\.__INITIAL_STATE__\s*=\s*([\s\S]*?)(?:<\/script>|;\s*$)/i.exec(html);
  if (!state?.[1]) return [];
  let data: unknown;
  try {
    data = JSON.parse(state[1].replace(/undefined/g, "null").trim());
  } catch {
    return [];
  }
  const out: VideoItem[] = [];
  for (const n of deepFind(data, (o) => typeof o.noteId === "string" && (o.title !== undefined || o.desc !== undefined))) {
    const id = String(n.noteId);
    const info = isObj(n.interactInfo) ? n.interactInfo : isObj(n.interact_info) ? n.interact_info : {};
    const user = isObj(n.user) ? String(n.user.nickname ?? n.user.nickName ?? "") : "";
    const title = String(n.title || n.desc || "").replace(/\s+/g, " ").slice(0, 100);
    out.push({
      id,
      title: title || "(无标题)",
      ch: user,
      likes: Number((info as Obj).likedCount ?? (info as Obj).liked_count ?? 0),
      collects: Number((info as Obj).collectedCount ?? (info as Obj).collected_count ?? 0),
      comments: Number((info as Obj).commentCount ?? (info as Obj).comment_count ?? 0),
      url: `https://www.xiaohongshu.com/explore/${id}`,
      q: keyword,
    });
  }
  return dedupeBy(out, (x) => x.url);
}

/** 从宿主浏览器快照/文本里按平台 URL 形态提取可见条目（渲染后页面的兜底）。 */
export function parseBrowserText(content: string, platform: "tt" | "xhs" | "dy" | "yt" | "x" | "bili" | "wx", keyword: string): VideoItem[] {
  const out: VideoItem[] = [];
  const lines = String(content ?? "").split(/\r?\n/);
  const patterns: Record<string, RegExp> = {
    yt: /https?:\/\/(?:www\.)?youtube\.com\/watch\?v=([\w-]+)/i,
    tt: /https?:\/\/(?:www\.)?tiktok\.com\/@([\w.-]+)\/video\/(\d+)/i,
    xhs: /https?:\/\/(?:www\.)?xiaohongshu\.com\/(?:explore|discovery\/item)\/([\w]+)/i,
    dy: /https?:\/\/(?:www\.)?douyin\.com\/(?:video|note)\/(\d+)/i,
    x: /https?:\/\/(?:www\.|x\.)?(?:x\.com|twitter\.com)\/([\w]+)\/status\/(\d+)/i,
    bili: /https?:\/\/(?:www\.|m\.)?bilibili\.com\/video\/(BV[0-9A-Za-z]+)/i,
    wx: /https?:\/\/(?:channels\.weixin\.qq\.com\/|mp\.weixin\.qq\.com\/s)/i,
  };
  const re = patterns[platform];
  if (!re) return [];
  for (const line of lines) {
    const urlMatch = line.match(/https?:\/\/[^\s)"'>]+/);
    if (!urlMatch) continue;
    const url = urlMatch[0];
    const m = re.exec(url);
    if (!m) continue;
    const title = line
      .replace(url, "")
      .replace(/^[-*•\s\d.]+/, "")
      .replace(/\[(?:ref|link|text|title|button)[^\]]*\]/gi, "")
      .replace(/["'`<>]/g, "")
      .trim()
      .slice(0, 120) || keyword;
    out.push({
      id: m[m.length - 1],
      title,
      ch: platform === "tt" || platform === "x" ? m[1] : undefined,
      url,
      q: keyword,
    });
  }
  return dedupeBy(out, (x) => x.url);
}

/** 解析 B 站公开搜索 API（无需 Key；Referer 必填，适合在其它平台被墙时作为公开搜索兜底）。 */
export function parseBilibiliSearch(json: unknown): VideoItem[] {
  const data = json && typeof json === "object" ? (json as Record<string, unknown>).data : null;
  const list = data && typeof data === "object" ? (data as Record<string, unknown>).result : null;
  if (!Array.isArray(list)) return [];
  const strip = (value: unknown) => decodeHtml(String(value ?? "").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
  const out: VideoItem[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    if (item.type && item.type !== "video") continue;
    const bvid = String(item.bvid ?? "");
    if (!bvid) continue;
    const author = item.author ? String(item.author) : isObj(item.owner) ? String((item.owner as Obj).name ?? "") : "";
    const rawPic = String(item.pic ?? "");
    const pic = rawPic.startsWith("//") ? `https:${rawPic}` : rawPic.startsWith("http://") ? rawPic.replace("http://", "https://") : rawPic;
    out.push({
      id: bvid,
      title: strip(item.title) || "(无标题)",
      ch: author,
      views: Number(item.play ?? 0) || undefined,
      likes: Number(item.like ?? item.favorites ?? 0) || undefined,
      dur: parseDuration(String(item.duration ?? "")),
      url: `https://www.bilibili.com/video/${bvid}`,
      thumb: pic || undefined,
      date: item.pubdate ? new Date(Number(item.pubdate) * 1000).toISOString().slice(0, 10) : undefined,
      open: strip(item.description ?? item.desc ?? "").slice(0, 160) || undefined,
      q: undefined,
    });
  }
  return dedupeBy(out, (x) => x.url);
}

export function parseYouTubeRss(xml: string): VideoItem[] {
  const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((m) => m[1] ?? "");
  return entries
    .map((entry) => {
      const id = /<yt:videoId>([^<]+)<\/yt:videoId>/.exec(entry)?.[1] ?? "";
      const title = decodeHtml(/<title>([^<]*)<\/title>/.exec(entry)?.[1] ?? "");
      const channel = decodeHtml(/<name>([^<]*)<\/name>/.exec(entry)?.[1] ?? "");
      const published = /<published>([^<]+)<\/published>/.exec(entry)?.[1]?.slice(0, 10) ?? "";
      return { id, title, ch: channel, url: id ? `https://www.youtube.com/watch?v=${id}` : "", date: published };
    })
    .filter((item) => item.id && item.url);
}

async function pool<T>(tasks: Array<() => Promise<T>>, concurrency = 3): Promise<T[]> {
  const queue = [...tasks];
  const results: T[] = [];
  await Promise.all(
    Array.from({ length: Math.min(concurrency, queue.length || 1) }, async () => {
      while (queue.length) {
        const next = queue.shift();
        if (next) results.push(await next());
      }
    }),
  );
  return results;
}

/** 从标题/摘要文本里提取公开可见的互动量级（如「1.2万赞」「10w+播放」），用于兜底结果排序。 */
export function extractEngagementSignals(text: string): { likes?: number; views?: number; collects?: number; comments?: number; heat: number } {
  const clean = decodeHtml(String(text ?? "")).replace(/,/g, "");
  const match = (keywords: string): number | undefined => {
    const re = new RegExp(`([0-9]+(?:\\.[0-9]+)?)\\s*(万|w|W|k|K)?\\s*\\+?\\s*(?:${keywords})`);
    const m = re.exec(clean);
    if (!m) return undefined;
    let value = Number(m[1]);
    if (!Number.isFinite(value)) return undefined;
    const unit = (m[2] ?? "").toLowerCase();
    if (unit === "万" || unit === "w") value *= 10_000;
    else if (unit === "k") value *= 1_000;
    return Math.round(value);
  };
  const likes = match("点赞|赞|赞过|好评");
  const views = match("播放|浏览|观看|阅读");
  const collects = match("收藏");
  const comments = match("评论");
  const heat = Math.round((likes ?? 0) * 2 + (collects ?? 0) * 3 + (comments ?? 0) * 2 + (views ?? 0) * 0.2);
  return { ...(likes !== undefined ? { likes } : {}), ...(views !== undefined ? { views } : {}), ...(collects !== undefined ? { collects } : {}), ...(comments !== undefined ? { comments } : {}), heat };
}

/** 解析 Bing 公开搜索结果（用于微信视频号没有公开搜索 API 时的对标索引）。 */
export function parseBingWechatResults(html: string, keyword: string): VideoItem[] {
  const out: VideoItem[] = [];
  const blocks = html.match(/<li[^>]*class="[^"]*b_algo[^"]*"[^>]*>[\s\S]*?<\/li>/gi) ?? [];
  for (const block of blocks) {
    const titleMatch = /<h2[^>]*>[\s\S]*?<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(block);
    if (!titleMatch?.[1]) continue;
    const url = decodeHtml(titleMatch[1]);
    if (!/^https?:\/\//i.test(url) || /bing\.com|microsoft\.com|msn\.com/i.test(url)) continue;
    const title = decodeHtml(String(titleMatch[2] ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
    if (!title) continue;
    const snippet = /<p[^>]*>([\s\S]*?)<\/p>/i.exec(block)?.[1]?.replace(/<[^>]+>/g, " ").trim();
    const img = /murl&quot;:&quot;(https?:[^&"]+)/i.exec(block)?.[1] ?? /<img[^>]+src="(https?:[^"]+)/i.exec(block)?.[1];
    let host = "";
    try {
      host = new URL(url).hostname.replace(/^www\./, "");
    } catch {
      host = "微信";
    }
    const decodedSnippet = snippet ? decodeHtml(snippet) : "";
    const cleanTitle = title.replace(/\s*[-_|—]\s*(微信视频号|公众号|文章).*$/i, "").trim() || title;
    const engagement = extractEngagementSignals(`${cleanTitle} ${decodedSnippet}`);
    out.push({
      title: cleanTitle.slice(0, 120),
      ch: /weixin\.qq\.com|channels\.weixin/i.test(host) ? "视频号" : host,
      url,
      thumb: img ? decodeHtml(img) : undefined,
      q: keyword,
      open: decodedSnippet ? decodedSnippet.slice(0, 120) : undefined,
      ...engagement,
    });
  }
  return dedupeBy(dedupeBy(out, (x) => x.url), (x) => x.title);
}

/** 解析 Bing 公开搜索结果里的指定平台条目（小红书 / 抖音 / B 站 / 视频号兜底）。 */
export function parseBingPlatformResults(html: string, platform: "xhs" | "dy" | "bili" | "wx", keyword: string): VideoItem[] {
  const blocks = html.match(/<li[^>]*class="[^"]*b_algo[^"]*"[^>]*>[\s\S]*?<\/li>/gi) ?? [];
  const patterns: Record<string, RegExp> = {
    xhs: /https?:\/\/(?:www\.)?xiaohongshu\.com\/(?:explore|discovery\/item)\/([0-9a-zA-Z]+)/i,
    dy: /https?:\/\/(?:www\.)?douyin\.com\/(?:video|note)\/(\d+)/i,
    bili: /https?:\/\/(?:www\.|m\.)?bilibili\.com\/video\/(BV[0-9A-Za-z]+)/i,
    wx: /https?:\/\/(?:channels\.weixin\.qq\.com|mp\.weixin\.qq\.com|weixin\.qq\.com)\//i,
  };
  const re = patterns[platform];
  const out: VideoItem[] = [];
  for (const block of blocks) {
    const titleMatch = /<h2[^>]*>[\s\S]*?<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(block);
    if (!titleMatch?.[1]) continue;
    const url = decodeHtml(titleMatch[1]);
    if (!/^https?:\/\//i.test(url) || /bing\.com|microsoft\.com|msn\.com/i.test(url)) continue;
    const match = re.exec(url);
    if (!match) continue;
    const id = platform === "wx" ? url : match[1] ?? "";
    if (platform !== "wx" && !id) continue;
    const rawTitle = decodeHtml(String(titleMatch[2] ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
    if (!rawTitle) continue;
    const cleanTitle = rawTitle
      .replace(/\s*[-_|—]\s*(小红书|抖音|哔哩哔哩|bilibili|微信视频号).*$/i, "")
      .replace(/\s*[-_|—]\s*(小红书|抖音|bilibili).*$/i, "")
      .trim();
    const snippet = /<p[^>]*>([\s\S]*?)<\/p>/i.exec(block)?.[1]?.replace(/<[^>]+>/g, " ").trim();
    let host = "";
    try {
      host = new URL(url).hostname.replace(/^www\./, "");
    } catch {
      host = platform === "xhs" ? "xiaohongshu.com" : platform === "dy" ? "douyin.com" : platform === "bili" ? "bilibili.com" : "视频号";
    }
    const normUrl = platform === "xhs" ? `https://www.xiaohongshu.com/explore/${id}` : platform === "dy" ? `https://www.douyin.com/video/${id}` : platform === "bili" ? `https://www.bilibili.com/video/${id}` : url;
    const decodedSnippet = snippet ? decodeHtml(snippet) : "";
    const engagement = extractEngagementSignals(`${cleanTitle} ${decodedSnippet}`);
    out.push({
      id,
      title: cleanTitle.slice(0, 120),
      ch: platform === "wx" ? host || "视频号" : host,
      url: normUrl,
      q: keyword,
      open: decodedSnippet ? decodedSnippet.slice(0, 140) : undefined,
      ...engagement,
    });
  }
  return dedupeBy(dedupeBy(out, (x) => x.url), (x) => x.title);
}

/** 获取 B 站匿名 buvid 指纹 Cookie（公开搜索接口缺少该 Cookie 时常返回 HTTP 412 风控）。 */
export async function fetchBilibiliCookie(deps: AppDeps): Promise<string> {
  try {
    const spi = await fetchJson<{ code?: number; data?: { b_3?: string; b_4?: string } }>(deps, "https://api.bilibili.com/x/frontend/finger/spi", {
      Referer: "https://www.bilibili.com/",
      Accept: "application/json, text/plain, */*",
    });
    const b3 = spi?.data?.b_3;
    const b4 = spi?.data?.b_4;
    if (b3) return `buvid3=${b3}${b4 ? `; buvid4=${b4}` : ""}`;
  } catch {
    /* 指纹接口失败时仍可尝试不带 Cookie 的请求 */
  }
  return "";
}

/** 解析 B 站搜索结果页内嵌 JSON（API 被风控时的 HTML 兜底）。 */
export function parseBilibiliHtmlSearch(html: string, keyword: string): VideoItem[] {
  const out: VideoItem[] = [];
  const candidates: unknown[] = [];
  const state = /(?:window\.)?__INITIAL_STATE__\s*=\s*([\s\S]*?)(?:<\/script>|;\s*$)/i.exec(html);
  if (state?.[1]) {
    try {
      candidates.push(JSON.parse(state[1].replace(/undefined/g, "null")));
    } catch {
      /* ignore */
    }
  }
  for (const data of candidates) {
    for (const node of deepFind(data, (o) => typeof o.bvid === "string" && typeof o.title === "string")) {
      const bvid = String(node.bvid);
      const strip = (value: unknown) => decodeHtml(String(value ?? "").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
      out.push({
        id: bvid,
        title: strip(node.title) || "(无标题)",
        ch: node.author ? strip(node.author) : undefined,
        views: Number(node.play ?? (isObj(node.stat) ? node.stat.view : 0) ?? 0) || undefined,
        url: `https://www.bilibili.com/video/${bvid}`,
        q: keyword,
      });
    }
  }
  if (out.length) return dedupeBy(out, (x) => x.url);
  // 极简 HTML：只抓 bvid + 附近的 title，保证至少能给出可点击的候选。
  const seen = new Set<string>();
  for (const match of html.matchAll(/"bvid"\s*:\s*"(BV[0-9A-Za-z]+)"/g)) {
    const bvid = match[1]!;
    if (seen.has(bvid)) continue;
    seen.add(bvid);
    const around = html.slice(Math.max(0, (match.index ?? 0) - 800), (match.index ?? 0) + 800);
    const titleMatch = /"title"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(around);
    const title = titleMatch?.[1] ? decodeHtml(titleMatch[1].replace(/\\"/g, '"').replace(/<[^>]+>/g, "")).trim() : keyword;
    out.push({ id: bvid, title: title.slice(0, 120) || "(无标题)", url: `https://www.bilibili.com/video/${bvid}`, q: keyword });
  }
  return dedupeBy(out, (x) => x.url);
}

/** 用 Bing 公开索引兜底搜索指定平台内容（国内平台页面需要登录或 JS 渲染时的可用路径）。 */
export async function bingPlatformSearch(deps: AppDeps, platform: "xhs" | "dy" | "bili" | "wx", keyword: string, timeoutMs = 12_000): Promise<VideoItem[]> {
  const baseQuery =
    platform === "xhs"
      ? `site:xiaohongshu.com/explore OR site:xiaohongshu.com/discovery/item ${keyword}`
      : platform === "dy"
        ? `site:douyin.com/video ${keyword}`
        : platform === "bili"
          ? `site:bilibili.com/video ${keyword}`
          : `site:weixin.qq.com OR site:channels.weixin.qq.com ${keyword}`;
  const hotQuery = `${baseQuery} (爆款 OR 热门 OR 高赞 OR 万赞)`;
  const headers = {
    "Accept-Language": "zh-CN,zh;q=0.9",
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
    Accept: "text/html,application/xhtml+xml",
  };
  const collected: VideoItem[] = [];
  const seen = new Set<string>();
  const fetchQuery = async (query: string): Promise<VideoItem[]> => {
    for (const host of ["www.bing.com", "cn.bing.com"]) {
      try {
        const res = await deps.fetchText(`https://${host}/search?q=${encodeURIComponent(query)}&setlang=zh-CN&count=20`, { headers, timeoutMs });
        if (!res.ok) continue;
        const items = platform === "wx" ? parseBingWechatResults(res.body, keyword) : parseBingPlatformResults(res.body, platform, keyword);
        const filtered = platform === "wx" ? items.filter((x) => /weixin\.qq\.com|channels\.weixin/i.test(x.url)) : items;
        if (filtered.length) return filtered;
      } catch {
        /* try next host */
      }
    }
    return [];
  };
  const add = (items: VideoItem[]) => {
    for (const item of items) {
      if (seen.has(item.url)) continue;
      seen.add(item.url);
      collected.push(item);
    }
  };
  add(await fetchQuery(baseQuery));
  if (collected.length < 5) add(await fetchQuery(hotQuery));
  return collected.sort((a, b) => (b.heat ?? 0) - (a.heat ?? 0) || (b.likes ?? 0) - (a.likes ?? 0));
}

export interface CollectOptions {
  onLog?: (log: RunsLog) => void;
  onData?: (data: RunData) => void;
}

export async function collectRun(deps: AppDeps, input: CollectInput, options: CollectOptions = {}): Promise<RunData> {
  const data: RunData = { ...EMPTY_RUN, yt: [], tt: [], ch: [], cm: [], rd: [], x: [], xhs: [], dy: [], bili: [], wx: [], runs: [] };
  const log = (entry: RunsLog) => {
    data.runs.push(entry);
    options.onLog?.(entry);
    options.onData?.({ ...data });
  };
  const guard = sharedBrowserFallbackGuard;
  guard.beginRun();
  const browserFallback = async (url: string, platform: "tt" | "xhs" | "dy" | "yt" | "x" | "bili" | "wx", keyword: string): Promise<VideoItem[]> => {
    if (!deps.browserText) return [];
    const hosts = ["www.youtube.com", "m.youtube.com", "www.tiktok.com", "www.xiaohongshu.com", "www.douyin.com", "search.bilibili.com", "www.bilibili.com", "x.com", "twitter.com", "channels.weixin.qq.com", "mp.weixin.qq.com"];
    const decision = guard.canUse(platform);
    if (!decision.allowed) return [];
    guard.markUsed(platform);
    try {
      const text = await deps.browserText(url, hosts);
      return parseBrowserText(text, platform, keyword);
    } catch {
      return [];
    }
  };

  const track = async <T,>(label: string, source: string, work: () => Promise<T[]>, notes?: () => string[]): Promise<T[]> => {
    const started = Date.now();
    const run = () => work();
    const suffix = () => {
      const list = notes?.() ?? [];
      return list.length ? `（${[...new Set(list)].slice(0, 3).join("；")}）` : "";
    };
    try {
      let items: T[];
      try {
        items = await run();
      } catch (first) {
        const message = errorText(first);
        if (!/429|5\d\d|timeout|temporar|fetch failed|network|ECONN|enotfound|Error invoking remote method|Failed to connect|socket|aborted/i.test(message)) throw first;
        await new Promise((resolve) => setTimeout(resolve, 800));
        items = await run();
      }
      if (!items.length) {
        log({ label: `${label}${suffix()}`, source, ok: false, count: 0, err: "没有解析到内容（页面可能是 JS 渲染、登录墙或被风控）", ms: Date.now() - started });
        return [];
      }
      log({ label: `${label}${suffix()}`, source, ok: true, count: items.length, ms: Date.now() - started });
      return items;
    } catch (error) {
      log({ label, source, ok: false, err: `${friendlyNetworkError(errorText(error))}${suffix()}`, ms: Date.now() - started });
      return [];
    }
  };

  const keywords = list(input.keywords);
  const channel = input.channel.trim();
  const subreddits = list(input.reddit);
  const xAccounts = list(input.xAccounts).map((x) => x.replace(/^@/, ""));
  const xhsKeywords = list(input.xhsKeywords);
  const dyKeywords = list(input.douyinKeywords);
  const wxKeywords = list(input.wechatKeywords);

  const desktopApps = deps.desktopDomestic ? await deps.desktopDomestic.detect().catch(() => []) : [];
  const desktopPlatforms = new Set(desktopApps.map((app) => app.platform));
  /** 国内平台自动化访问顺序：已登录桌面客户端 → 宿主浏览器登录态；统一节流并按问题写说明。 */
  const domesticMachineAccess = async (platform: DomesticPlatform, kw: string, notes: string[]): Promise<VideoItem[]> => {
    const meta = DOMESTIC_META[platform];
    if (deps.desktopDomestic) {
      if (!desktopPlatforms.has(platform)) {
        notes.push(`未检测到${meta.label}桌面客户端`);
      } else {
        const decision = guard.canUse(platform);
        if (!decision.allowed) {
          notes.push(`桌面端跳过：${decision.reason}`);
        } else {
          const outcome = await deps.desktopDomestic.search(platform, kw).catch((error) => ({ items: [] as VideoItem[], operated: false, note: `桌面端访问异常：${errorText(error)}` }));
          if (outcome.operated) guard.markUsed(platform);
          if (outcome.note) notes.push(outcome.note);
          if (outcome.items.length) return outcome.items.map((item) => ({ ...item, q: kw }));
        }
      }
    }
    if (deps.browserDomestic && platform !== "wx") {
      const decision = guard.canUse(platform);
      if (!decision.allowed) {
        notes.push(`浏览器登录态跳过：${decision.reason}`);
      } else {
        const outcome = await deps.browserDomestic.search(platform, kw).catch((error) => ({ items: [] as VideoItem[], operated: false, note: `浏览器登录态访问异常：${errorText(error)}` }));
        if (outcome.operated) guard.markUsed(platform);
        if (outcome.note) notes.push(outcome.note);
        if (outcome.items.length) return outcome.items.map((item) => ({ ...item, q: kw }));
      }
    }
    return [];
  };

  const tasks: Array<() => Promise<void>> = [];
  for (const kw of keywords) {
    tasks.push(async () => {
      data.yt.push(
        ...(await track(`YouTube 搜「${kw}」`, "yt", async () => {
          const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(kw)}&hl=zh-CN&gl=CN`;
          const res = await deps.fetchText(url, { headers: { "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8" } });
          let items: VideoItem[] = res.ok ? youtubeVideosFromHtml(res.body).map((x) => ({ ...x, q: kw })) : [];
          if (!items.length) {
            const mobile = await deps.fetchText(`https://m.youtube.com/results?search_query=${encodeURIComponent(kw)}&hl=zh-CN`, {
              headers: {
                "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
                "Accept-Language": "zh-CN,zh;q=0.9",
              },
            });
            if (mobile.ok) items = youtubeVideosFromHtml(mobile.body).map((x) => ({ ...x, q: kw }));
          }
          if (!items.length) items = await browserFallback(url, "yt", kw);
          if (!items.length) throw new Error(res.ok ? "YouTube 搜索页没有解析到视频（可在设置授予 browser.read 用宿主浏览器兜底）" : `YouTube HTTP ${res.status}`);
          return items;
        })),
      );
      options.onData?.({ ...data });
    });
    tasks.push(async () => {
      const notes: string[] = [];
      data.bili.push(
        ...(await track(`B 站搜「${kw}」`, "bili", async () => {
          const viaMachine = await domesticMachineAccess("bili", kw, notes);
          if (viaMachine.length) return viaMachine;
          const headers: Record<string, string> = {
            Referer: "https://search.bilibili.com/",
            Origin: "https://search.bilibili.com",
            Accept: "application/json, text/plain, */*",
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
            "Accept-Language": "zh-CN,zh;q=0.9",
          };
          const cookie = await fetchBilibiliCookie(deps);
          if (cookie) headers.Cookie = cookie;
          let items: VideoItem[] = [];
          let status = 0;
          try {
            const res = await deps.fetchText(`https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=${encodeURIComponent(kw)}&page=1`, { headers, timeoutMs: 15_000 });
            status = res.status;
            if (res.ok) {
              try {
                const json = JSON.parse(res.body) as unknown;
                items = parseBilibiliSearch(json).map((x) => ({ ...x, q: kw }));
              } catch {
                items = [];
              }
            }
          } catch {
            items = [];
          }
          if (!items.length) {
            // HTTP 412/风控时尝试搜索 HTML 页与宿主浏览器兜底
            try {
              const htmlRes = await deps.fetchText(`https://search.bilibili.com/all?keyword=${encodeURIComponent(kw)}`, {
                headers: { ...headers, Accept: "text/html,application/xhtml+xml" },
                timeoutMs: 15_000,
              });
              if (htmlRes.ok) items = parseBilibiliHtmlSearch(htmlRes.body, kw).map((x) => ({ ...x, q: kw }));
            } catch {
              /* ignore html fallback error */
            }
          }
          if (items.length < 3) {
            const extra = await bingPlatformSearch(deps, "bili", kw);
            items = dedupeBy([...items, ...extra], (x) => x.url);
          }
          if (!items.length) items = await browserFallback(`https://search.bilibili.com/all?keyword=${encodeURIComponent(kw)}`, "bili", kw);
          if (!items.length) {
            throw new Error(status === 412 ? "B 站搜索被风控（HTTP 412），且浏览器/公开索引兜底未取到结果，请稍后重试或改用链接解析" : "B 站搜索没有返回视频（可检查网络或授予 browser.read 使用宿主浏览器兜底）");
          }
          return dedupeBy(items, (x) => x.url);
        }, () => notes)),
      );
      options.onData?.({ ...data });
    });
    tasks.push(async () => {
      data.tt.push(
        ...(await track(`TikTok 搜「${kw}」`, "tt", async () => {
          let items: VideoItem[] = [];
          for (const url of [
            `https://www.tiktok.com/search/video?q=${encodeURIComponent(kw)}`,
            `https://www.tiktok.com/search?q=${encodeURIComponent(kw)}`,
          ]) {
            const res = await deps.fetchText(url, { headers: { "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8" } });
            if (res.ok) items = parseTikTokHtml(res.body, kw).map((x) => ({ ...x, q: kw }));
            if (items.length) break;
          }
          if (!items.length) items = await browserFallback(`https://www.tiktok.com/search?q=${encodeURIComponent(kw)}`, "tt", kw);
          if (!items.length) throw new Error("TikTok 搜索页没有返回视频（可能被风控，需登录）");
          return items;
        })),
      );
      options.onData?.({ ...data });
    });
  }
  if (channel) {
    tasks.push(async () => {
      data.ch.push(
        ...(await track(`YouTube 频道 ${channel}`, "ch", async () => {
          const handle = channel.startsWith("@") ? channel : channel.startsWith("UC") ? `channel/${channel}` : `@${channel}`;
          const res = await deps.fetchText(`https://www.youtube.com/${handle}/videos?hl=zh-CN&gl=CN`, {
            headers: { "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8" },
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          let items = youtubeVideosFromHtml(res.body);
          if (!items.length) {
            const channelId = /"externalId":"(UC[\w-]{10,})"/.exec(res.body)?.[1] ?? (/^UC[\w-]+$/.test(channel) ? channel : "");
            if (channelId) {
              const rss = await deps.fetchText(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`);
              if (rss.ok) items = parseYouTubeRss(rss.body);
            }
          }
          if (!items.length) throw new Error("频道页没有解析到视频（可能需要登录或频道不存在）");
          return items;
        })),
      );
      options.onData?.({ ...data });
    });
  }
  for (const sub of subreddits) {
    tasks.push(async () => {
      const clean = sub.replace(/^\/?r\//, "");
      data.rd.push(
        ...(await track(`Reddit r/${clean}`, "rd", async () => {
          let items: RedditItem[] = [];
          for (const host of ["www.reddit.com", "old.reddit.com"]) {
            try {
              const json = await fetchJson<unknown>(deps, `https://${host}/r/${encodeURIComponent(clean)}/hot.json?limit=25&raw_json=1`, {
                "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
                Accept: "application/json",
              });
              items = parseRedditListing(json);
              if (items.length) break;
            } catch {
              /* try next host */
            }
          }
          if (!items.length) throw new Error("Reddit 没有返回热帖（可能被限流或社区不存在）");
          return items;
        })),
      );
      options.onData?.({ ...data });
    });
  }
  for (const handle of xAccounts) {
    tasks.push(async () => {
      data.x.push(
        ...(await track(`X @${handle}`, "x", async () => {
          const res = await deps.fetchText(`https://syndication.twitter.com/srv/timeline-profile/screen-name/${encodeURIComponent(handle)}`, {
            headers: { "Accept": "text/html", "Accept-Language": "en-US,en;q=0.9" },
          });
          if (!res.ok) throw new Error(`X @${handle} HTTP ${res.status}（syndication 无需登录的公开时间线被限制）`);
          let items = parseSyndicationTweets(res.body, handle);
          if (!items.length) {
            const jsonRes = await deps.fetchText(`https://cdn.syndication.twimg.com/timeline/profile?screen_name=${encodeURIComponent(handle)}`, {
              headers: { Accept: "application/json" },
            });
            if (jsonRes.ok) {
              try {
                const json = JSON.parse(jsonRes.body) as unknown;
                const tweets = deepFind(json, (o) => typeof o.full_text === "string");
                items = dedupeBy(
                  tweets.map((t) => {
                    const id = String(t.id_str ?? t.id ?? "");
                    return {
                      title: String(t.full_text).replace(/\s+/g, " ").slice(0, 200),
                      ch: handle,
                      views: Number((isObj(t.public_metrics) ? t.public_metrics.impression_count : 0) ?? t.views ?? 0) || undefined,
                      likes: Number(t.favorite_count ?? 0),
                      url: id ? `https://x.com/${handle}/status/${id}` : `https://x.com/${handle}`,
                      date: typeof t.created_at === "string" ? t.created_at.slice(0, 10) : "",
                      q: handle,
                    };
                  }),
                  (x) => x.url,
                );
              } catch {
                /* ignore fallback parse errors */
              }
            }
          }
          return items;
        })),
      );
      options.onData?.({ ...data });
    });
  }
  for (const kw of xhsKeywords) {
    tasks.push(async () => {
      const notes: string[] = [];
      data.xhs.push(
        ...(await track(`小红书搜「${kw}」`, "xhs", async () => {
          const viaMachine = await domesticMachineAccess("xhs", kw, notes);
          if (viaMachine.length) return viaMachine;
          let items: VideoItem[] = [];
          let status = 0;
          try {
            const res = await deps.fetchText(`https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(kw)}&source=web_search_result_notes`, {
              headers: {
                "Accept-Language": "zh-CN,zh;q=0.9",
                Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                Referer: "https://www.xiaohongshu.com/",
                "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
              },
              timeoutMs: 15_000,
            });
            status = res.status;
            if (res.ok) items = [...parseXiaohongshuHtml(res.body, kw), ...parseGenericCards(res.body, "xhs", kw)];
          } catch {
            items = [];
          }
          if (items.length < 3) {
            const extra = await bingPlatformSearch(deps, "xhs", kw);
            items = dedupeBy([...items, ...extra], (x) => x.url);
          }
          if (!items.length) items = await browserFallback(`https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(kw)}`, "xhs", kw);
          if (!items.length) {
            throw new Error(status ? `小红书搜索页 HTTP ${status} 未返回笔记数据（需要登录或被风控；可授予 browser.read 用宿主浏览器兜底或粘贴笔记链接解析）` : "小红书搜索未取到笔记（网络不可用或页面需要登录；可授予 browser.read 用宿主浏览器兜底）");
          }
          return dedupeBy(items, (x) => x.url);
        }, () => notes)),
      );
      options.onData?.({ ...data });
    });
  }
  for (const kw of dyKeywords) {
    tasks.push(async () => {
      const notes: string[] = [];
      data.dy.push(
        ...(await track(`抖音搜「${kw}」`, "dy", async () => {
          const viaMachine = await domesticMachineAccess("dy", kw, notes);
          if (viaMachine.length) return viaMachine;
          let items: VideoItem[] = [];
          let status = 0;
          try {
            const res = await deps.fetchText(`https://www.douyin.com/search/${encodeURIComponent(kw)}?type=video`, {
              headers: {
                "Accept-Language": "zh-CN,zh;q=0.9",
                Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                Referer: "https://www.douyin.com/",
                "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
              },
              timeoutMs: 15_000,
            });
            status = res.status;
            if (res.ok) items = [...parseDouyinHtml(res.body, kw), ...parseGenericCards(res.body, "dy", kw)];
          } catch {
            items = [];
          }
          if (items.length < 3) {
            const extra = await bingPlatformSearch(deps, "dy", kw);
            items = dedupeBy([...items, ...extra], (x) => x.url);
          }
          if (!items.length) items = await browserFallback(`https://www.douyin.com/search/${encodeURIComponent(kw)}?type=video`, "dy", kw);
          if (!items.length) {
            throw new Error(status ? `抖音搜索页 HTTP ${status} 未返回视频数据（需要登录或被风控；可授予 browser.read 用宿主浏览器兜底或粘贴视频链接解析）` : "抖音搜索未取到视频（网络不可用或页面需要登录；可授予 browser.read 用宿主浏览器兜底）");
          }
          return dedupeBy(items, (x) => x.url);
        }, () => notes)),
      );
      options.onData?.({ ...data });
    });
  }

  for (const kw of wxKeywords) {
    tasks.push(async () => {
      data.wx.push(
        ...(await track(`视频号搜「${kw}」`, "wx", async () => {
          let items = await bingPlatformSearch(deps, "wx", kw);
          if (!items.length) {
            try {
              const broad = await deps.fetchText(`https://www.bing.com/search?q=${encodeURIComponent(`微信视频号 ${kw}`)}&setlang=zh-CN&count=20`, {
                headers: { "Accept-Language": "zh-CN,zh;q=0.9", "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36" },
                timeoutMs: 12_000,
              });
              if (broad.ok) items = parseBingWechatResults(broad.body, kw).filter((x) => /weixin\.qq\.com|channels\.weixin/i.test(x.url));
            } catch {
              items = [];
            }
          }
          if (!items.length) throw new Error("Bing 公开索引没有返回视频号内容（可直接粘贴视频号链接解析）");
          return items;
        })),
      );
      options.onData?.({ ...data });
    });
  }

  await pool(tasks, 3);

  data.yt = dedupeBy(data.yt, (x) => x.url).sort((a, b) => (b.views ?? 0) - (a.views ?? 0));
  data.tt = dedupeBy(data.tt, (x) => x.url).sort((a, b) => (b.views ?? 0) - (a.views ?? 0));
  data.ch = dedupeBy(data.ch, (x) => x.url).sort((a, b) => (b.views ?? 0) - (a.views ?? 0));
  data.rd = dedupeBy(data.rd, (x) => x.url).sort((a, b) => b.likes - a.likes);
  data.x = dedupeBy(data.x, (x) => x.url).sort((a, b) => (b.views ?? 0) - (a.views ?? 0));
  data.xhs = dedupeBy(data.xhs, (x) => x.url).sort((a, b) => ((b.likes ?? 0) * 2 + (b.heat ?? 0)) - ((a.likes ?? 0) * 2 + (a.heat ?? 0)));
  data.dy = dedupeBy(data.dy, (x) => x.url).sort((a, b) => ((b.likes ?? 0) * 2 + (b.heat ?? 0)) - ((a.likes ?? 0) * 2 + (a.heat ?? 0)));
  data.bili = dedupeBy(data.bili, (x) => x.url).sort((a, b) => ((b.views ?? 0) + (b.heat ?? 0)) - ((a.views ?? 0) + (a.heat ?? 0)));
  data.wx = dedupeBy(data.wx, (x) => x.url).sort((a, b) => (b.heat ?? 0) - (a.heat ?? 0));

  if (input.deep) {
    const ttTargets = data.tt.slice(0, 3);
    const ytTargets = (data.ch.length ? data.ch : data.yt).slice(0, 3);
    const deepTasks: Array<() => Promise<void>> = [];
    for (const target of ytTargets) {
      if (!target.id && !target.url.includes("watch?v=")) continue;
      const id = target.id ?? /watch\?v=([\w-]+)/.exec(target.url)?.[1] ?? "";
      if (!id) continue;
      deepTasks.push(async () => {
        const comments = await track(`YouTube 热评：${target.title.slice(0, 20)}`, "cm", async () => {
          const res = await deps.fetchText(`https://www.youtube.com/watch?v=${encodeURIComponent(id)}&hl=zh-CN&gl=CN`, {
            headers: { "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8" },
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return parseYouTubeComments(res.body).map((c) => ({ title: c.title.slice(0, 200), likes: c.likes, from: target.title }));
        });
        data.cm.push(...comments);
        options.onData?.({ ...data });
      });
    }
    for (const target of ttTargets) {
      if (!target.id) continue;
      deepTasks.push(async () => {
        await track(`TikTok 字幕：${target.title.slice(0, 20)}`, "tt", async () => {
          const res = await deps.fetchText(`https://www.tiktok.com/@${encodeURIComponent(target.ch ?? "")}/video/${encodeURIComponent(target.id ?? "")}`);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const text = extractTikTokCaption(res.body) || target.title;
          target.open = text.slice(0, 240);
          return [text];
        });
        options.onData?.({ ...data });
      });
    }
    await pool(deepTasks, 3);
    data.cm = dedupeBy(data.cm, (x) => `${x.from}:${x.title}`).sort((a, b) => b.likes - a.likes);
  }
  options.onData?.({ ...data });
  return data;
}

export function parseYouTubeComments(html: string): CommentItem[] {
  const data = parseYouTubeInitialData(html);
  if (!data) return [];
  const out: CommentItem[] = [];
  // legacy commentRenderer
  for (const c of deepFind(data, (o) => isObj(o.commentRenderer))) {
    const cr = c.commentRenderer as Obj;
    const text = textRuns(cr.contentText);
    if (!text) continue;
    const vote = textRuns(cr.voteCount);
    out.push({ title: text.slice(0, 200), likes: parseCount(vote) ?? 0, from: "" });
  }
  // new commentEntityPayload.properties.content.content
  for (const c of deepFind(data, (o) => isObj(o.commentEntityPayload))) {
    const p = c.commentEntityPayload as Obj;
    const props = isObj(p.properties) ? p.properties : {};
    const content = isObj(props.content) ? String(props.content.content ?? "") : "";
    const toolbar = isObj(p.toolbar) ? p.toolbar : isObj(props.toolbar) ? props.toolbar : {};
    const likes = textRuns(toolbar.likeCountNotliked ?? toolbar.likeCountLiked);
    if (content) out.push({ title: content.slice(0, 200), likes: parseCount(likes) ?? 0, from: "" });
  }
  return out.slice(0, 20);
}

export function extractTikTokCaption(html: string): string {
  const items = parseTikTokHtml(html);
  return items[0]?.open ?? "";
}
