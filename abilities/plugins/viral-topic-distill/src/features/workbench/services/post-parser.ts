import type { RemakePost } from "../../../domain/types";
import { decodeHtml, parseYouTubeInitialData } from "./collectors";
import { guessPlatform } from "../../../domain/format";
import { fetchJson, type AppDeps } from "./deps";

function firstMatch(html: string, re: RegExp): string | undefined {
  const m = re.exec(html);
  return m?.[1] ? decodeHtml(m[1].trim()) : undefined;
}

export function metaFromHtml(html: string): { title?: string; description?: string; image?: string; video?: string; author?: string; tags: string[] } {
  const title = firstMatch(html, /<meta[^>]+(?:property|name)=["']og:title["'][^>]+content=["']([^"']*)["']/i) ?? firstMatch(html, /<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']og:title["']/i) ?? firstMatch(html, /<title[^>]*>([^<]*)<\/title>/i);
  const description =
    firstMatch(html, /<meta[^>]+(?:property|name)=["']og:description["'][^>]+content=["']([^"']*)["']/i) ??
    firstMatch(html, /<meta[^>]+(?:property|name)=["']description["'][^>]+content=["']([^"']*)["']/i) ??
    firstMatch(html, /<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["'](?:og:description|description)["']/i);
  const image =
    firstMatch(html, /<meta[^>]+(?:property|name)=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']*)["']/i) ??
    firstMatch(html, /<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']og:image["']/i);
  const video = firstMatch(html, /<meta[^>]+(?:property|name)=["']og:video(?::url|:secure_url)?["'][^>]+content=["']([^"']*)["']/i);
  const author = firstMatch(html, /<meta[^>]+(?:property|name)=["']author["'][^>]+content=["']([^"']*)["']/i);
  const tags = [...html.matchAll(/<meta[^>]+(?:property|name)=["']article:tag["'][^>]+content=["']([^"']*)["']/gi)].map((m) => decodeHtml(m[1] ?? "")).filter(Boolean);
  return { title, description, image, video, author, tags };
}

function urlListFirst(value: unknown): string | undefined {
  if (!value || typeof value !== "object") return undefined;
  const obj = value as Record<string, unknown>;
  const list = Array.isArray(obj.url_list) ? obj.url_list : Array.isArray(obj.urlList) ? obj.urlList : [];
  const first = list.find((u): u is string => typeof u === "string" && /^https?:\/\//i.test(u));
  if (first) return first;
  return typeof obj.url === "string" ? obj.url : undefined;
}

function deepObjects(value: unknown, out: Record<string, unknown>[] = [], depth = 0): Record<string, unknown>[] {
  if (depth > 12 || !value || typeof value !== "object") return out;
  if (Array.isArray(value)) {
    for (const item of value.slice(0, 80)) deepObjects(item, out, depth + 1);
    return out;
  }
  const obj = value as Record<string, unknown>;
  out.push(obj);
  for (const child of Object.values(obj)) deepObjects(child, out, depth + 1);
  return out;
}

/** 从抖音分享页的 RENDER_DATA / _ROUTER_DATA 中解析真实封面、标题、作者与视频信息。 */
export function parseDouyinPostHtml(html: string, url: string): RemakePost | null {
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
      candidates.push(JSON.parse(router[1].trim().replace(/;\s*$/, "")));
    } catch {
      /* ignore */
    }
  }
  for (const candidate of candidates) {
    const nodes = deepObjects(candidate);
    const node = nodes.find((o) => (typeof o.aweme_id === "string" || typeof o.awemeId === "string") && (o.desc !== undefined || o.title !== undefined || o.video !== undefined || Array.isArray(o.images)));
    if (!node) continue;
    const id = String(node.aweme_id ?? node.awemeId ?? "");
    const video = (node.video && typeof node.video === "object" ? node.video : undefined) as Record<string, unknown> | undefined;
    const rawImages = Array.isArray(node.images) ? node.images : [];
    const imageUrls: string[] = [];
    for (const img of rawImages.slice(0, 9)) {
      const u = urlListFirst(img) ?? urlListFirst((img as Record<string, unknown>)?.display_image);
      if (u) imageUrls.push(u);
    }
    const cover = video ? urlListFirst(video.origin_cover) ?? urlListFirst(video.originCover) ?? urlListFirst(video.cover) ?? urlListFirst(video.dynamic_cover) ?? urlListFirst(video.dynamicCover) : undefined;
    const rateList = Array.isArray(video?.bit_rate) ? video.bit_rate : Array.isArray(video?.bitRate) ? video.bitRate : [];
    const playCandidates = [
      urlListFirst(video?.play_addr_h264),
      urlListFirst(video?.playAddrH264),
      urlListFirst(video?.play_addr),
      urlListFirst(video?.playAddr),
      ...rateList.map((item) => urlListFirst((item as Record<string, unknown>)?.play_addr ?? (item as Record<string, unknown>)?.playAddr)),
    ].filter((u): u is string => Boolean(u));
    const rawVideoUrl = playCandidates.find((u) => !/playwm/i.test(u)) ?? playCandidates[0];
    // 分享页通常只给带水印的 playwm 地址；改为 /play/ 可拿到无水印直链，直接给预览播放器用。
    const videoUrl = rawVideoUrl ? rawVideoUrl.replace(/\/playwm\//i, "/play/") : undefined;
    const coverUrl = cover ?? imageUrls[0] ?? urlListFirst(node.cover);
    const desc = String(node.desc ?? node.title ?? "").trim();
    const authorObj = (node.author && typeof node.author === "object" ? node.author : undefined) as Record<string, unknown> | undefined;
    const stats = (node.statistics && typeof node.statistics === "object" ? node.statistics : {}) as Record<string, unknown>;
    const n = (key: string) => {
      const v = stats[key] ?? stats[key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())];
      return Number(v) || undefined;
    };
    if (!coverUrl && !desc) continue;
    return {
      id: id || undefined,
      url,
      platform: "抖音",
      kind: videoUrl || video ? "video" : imageUrls.length ? "images" : "video",
      title: desc.split(/\s*#/)[0]?.trim().slice(0, 120) || desc.slice(0, 120) || undefined,
      text: desc || undefined,
      author: authorObj?.nickname ? { name: String(authorObj.nickname), handle: authorObj.unique_id ? String(authorObj.unique_id) : undefined } : undefined,
      images: coverUrl ? [{ url: coverUrl }] : imageUrls.map((u) => ({ url: u })),
      videoUrl,
      stats: { likes: n("digg_count"), comments: n("comment_count"), shares: n("share_count"), saves: n("collect_count") },
      tags: [...desc.matchAll(/#([^\s#]+)/g)].map((m) => m[1] ?? "").filter(Boolean),
    };
  }
  return null;
}

/** 从页面内嵌 JSON / 正则中尽量提取真实封面地址（小红书、抖音、通用页面兜底）。 */
export function extractEmbeddedCover(html: string, baseUrl: string): string | undefined {
  const normalized = html.replace(/\\u002F/gi, "/").replace(/\\\//g, "/");
  const patterns = [
    /"origin_cover"\s*:\s*\{[\s\S]{0,500}?"url_list"\s*:\s*\[\s*"(https?:[^"]+)"/i,
    /"dynamic_cover"\s*:\s*\{[\s\S]{0,500}?"url_list"\s*:\s*\[\s*"(https?:[^"]+)"/i,
    /"cover"\s*:\s*\{[\s\S]{0,500}?"url_list"\s*:\s*\[\s*"(https?:[^"]+)"/i,
    /"coverUrl"\s*:\s*"(https?:[^"]+)"/i,
    /"imageList"\s*:\s*\[\s*\{\s*"urlDefault"\s*:\s*"(https?:[^"]+)"/i,
    /"urlDefault"\s*:\s*"(https?:[^"]+xhscdn[^"]*)"/i,
    /<meta[^>]+(?:property|name)=["']twitter:image["'][^>]+content=["']([^"']+)["']/i,
  ];
  for (const re of patterns) {
    const m = re.exec(normalized);
    if (m?.[1]) {
      const u = absoluteUrl(decodeHtml(m[1].replace(/\\u0026/g, "&")), baseUrl);
      if (u) return u;
    }
  }
  return undefined;
}

function youtubeId(url: string): string {
  const m = /(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{6,})/.exec(url);
  return m?.[1] ?? "";
}

function absoluteUrl(url: string | undefined, base: string): string | undefined {
  if (!url) return undefined;
  if (url.startsWith("//")) return `https:${url}`;
  try {
    return new URL(url, base).toString();
  } catch {
    return undefined;
  }
}


/** 把 “3501 / 2.7万 / 1.2w / 3亿” 这类视频号计数文案解析为数字。 */
export function parseWeixinCountText(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return Math.round(value);
  if (typeof value !== "string") return undefined;
  const cleaned = value.replace(/[,\s]/g, "").replace(/[+＋]/g, "");
  const m = /^(\d+(?:\.\d+)?)(万|w|W|亿)?$/.exec(cleaned);
  if (!m) return undefined;
  const n = Number(m[1]);
  if (!Number.isFinite(n)) return undefined;
  if (m[2] === "亿") return Math.round(n * 100_000_000);
  if (m[2]) return Math.round(n * 10_000);
  return Math.round(n);
}

/** 从 weixin.qq.com/sph/<id> 或 channels.weixin.qq.com/finder-preview/...?id=<id> 中取出 shortUri。 */
export function weixinChannelsShortUri(url: string): string | undefined {
  const raw =
    /weixin\.qq\.com\/sph\/([A-Za-z0-9_-]+)/i.exec(url)?.[1] ??
    /[?&](?:id|eid)=([A-Za-z0-9_-]+)/i.exec(url)?.[1] ??
    /\/sph\/([A-Za-z0-9_-]+)/i.exec(url)?.[1];
  if (!raw) return undefined;
  // 预览页只把开头的字母数字作为 shortUri（对齐 finder-preview 前端处理）。
  return /^[A-Za-z0-9]+/.exec(raw)?.[0] || undefined;
}

/** 解析微信视频号 finder-preview 的 get_feed_info 返回（作者 / 描述 / 封面 / 图片 / 视频 / 互动数据）。 */
export function parseWeixinChannelsPayload(payload: unknown, url: string): RemakePost | null {
  const root = (payload ?? {}) as Record<string, unknown>;
  const data = (root.data && typeof root.data === "object" ? root.data : root) as Record<string, unknown>;
  const feed = (data.feedInfo && typeof data.feedInfo === "object" ? data.feedInfo : {}) as Record<string, unknown>;
  const authorInfo = (data.authorInfo && typeof data.authorInfo === "object" ? data.authorInfo : {}) as Record<string, unknown>;
  const errCode = Number(root.errCode ?? 0);
  const errMsg = root.errMsg;
  if (Number.isFinite(errCode) && errCode !== 0) return null;
  if (typeof errMsg === "string" && errMsg.trim() && !Object.keys(feed).length) return null;
  const picInfo = Array.isArray(feed.picInfo) ? (feed.picInfo as unknown[]) : [];
  const imageUrls: string[] = [];
  for (const item of picInfo.slice(0, 9)) {
    if (typeof item === "string") {
      if (/^https?:\/\//i.test(item)) imageUrls.push(item);
    } else if (item && typeof item === "object") {
      const obj = item as Record<string, unknown>;
      const u = urlListFirst(obj) ?? urlListFirst(obj.thumbUrl) ?? urlListFirst(obj.thumb) ?? urlListFirst(obj.url);
      if (u) imageUrls.push(u);
    }
  }
  const coverUrl =
    (typeof feed.coverUrl === "string" && /^https?:\/\//i.test(feed.coverUrl) ? feed.coverUrl : undefined) ??
    (typeof feed.cover === "string" && /^https?:\/\//i.test(feed.cover) ? feed.cover : undefined);
  const videoUrl = (() => {
    if (typeof feed.videoUrl === "string" && /^https?:\/\//i.test(feed.videoUrl)) return feed.videoUrl;
    for (const key of ["h264VideoInfo", "h265VideoInfo", "videoInfo"]) {
      const v = feed[key];
      if (v && typeof v === "object") {
        const u = (v as Record<string, unknown>).videoUrl;
        if (typeof u === "string" && /^https?:\/\//i.test(u)) return u;
      }
    }
    return undefined;
  })();
  const desc = String(feed.description ?? feed.desc ?? feed.title ?? "").trim();
  const nickname = typeof authorInfo.nickname === "string" ? authorInfo.nickname.trim() : "";
  const handle = typeof authorInfo.username === "string" ? authorInfo.username.trim() : typeof authorInfo.finderUsername === "string" ? authorInfo.finderUsername.trim() : "";
  const createtime = Number(feed.createtime) || undefined;
  const stats = {
    likes: parseWeixinCountText(feed.likeCountFmt ?? feed.likeCount),
    comments: parseWeixinCountText(feed.commentCountFmt ?? feed.commentCount),
    shares: parseWeixinCountText(feed.forwardCountFmt ?? feed.forwardCount),
    saves: parseWeixinCountText(feed.favCountFmt ?? feed.favCount),
  };
  if (!desc && !coverUrl && !imageUrls.length && !videoUrl && !nickname) return null;
  const titleLine = desc.split(/\r?\n/)[0]?.trim() ?? "";
  const title = titleLine.replace(/#[^\s#]+/g, "").trim().slice(0, 120) || titleLine.slice(0, 120) || undefined;
  const gallery = [...(coverUrl ? [{ url: coverUrl }] : []), ...imageUrls.filter((u) => u !== coverUrl).map((u) => ({ url: u }))];
  return {
    id: weixinChannelsShortUri(url),
    url,
    platform: "视频号",
    kind: videoUrl || !imageUrls.length ? "video" : "images",
    title,
    text: desc || undefined,
    author: nickname || handle ? { name: nickname || handle, handle: handle || undefined } : undefined,
    images: gallery,
    videoUrl,
    stats: Object.values(stats).some((v) => v != null) ? stats : undefined,
    tags: [...desc.matchAll(/#([^\s#]+)/g)].map((m) => m[1] ?? "").filter(Boolean),
    createdAt: createtime && Number.isFinite(createtime) ? createtime * 1000 : undefined,
  };
}

/** 解析浏览器渲染后的视频号预览页可见文本（get_feed_info 接口不可用时的兜底）。 */
export function parseWeixinChannelsRenderedText(raw: string, url: string): RemakePost | null {
  const text = String(raw ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, " ")
    .trim();
  if (!text) return null;
  const dateMatch = /\d{4}年\d{1,2}月\d{1,2}日/.exec(text);
  let description = "";
  let authorName = "";
  let tail = "";
  if (dateMatch && dateMatch.index > 0) {
    description = text.slice(0, dateMatch.index).replace(/^\s*(视频号\s*)+/i, "").trim();
    tail = text.slice(dateMatch.index + dateMatch[0].length);
    const authorMatch = /^\s*([^\s]{1,40})/.exec(tail);
    authorName = authorMatch?.[1]?.trim() ?? "";
  } else {
    description = text.replace(/^\s*(视频号\s*)+/i, "").split(/\s{2,}/)[0]?.trim() ?? "";
  }
  description = description.replace(/\s*(?:可前往微信观看此内容|取消|前往微信).*$/s, "").trim();
  if (!description && !authorName) return null;
  const stats: NonNullable<RemakePost["stats"]> = {};
  // 有文字标签的渲染（aria snapshot 等）优先按标签取值。
  for (const m of text.matchAll(/(点赞|赞|收藏|转发|分享|评论)\s*[:：]?\s*(\d[\d,.]*\s*(?:万|亿|[wW])?)/g)) {
    const label = m[1];
    const value = parseWeixinCountText(m[2]?.replace(/\s+/g, ""));
    if (value == null) continue;
    if (label.includes("赞")) stats.likes = value;
    else if (label.includes("收藏")) stats.saves = value;
    else if (label.includes("转发") || label.includes("分享")) stats.shares = value;
    else if (label.includes("评论")) stats.comments = value;
  }
  if (Object.keys(stats).length < 4 && authorName) {
    const authorAt = text.indexOf(authorName, dateMatch ? dateMatch.index + dateMatch[0].length - 1 : 0);
    const countText = authorAt >= 0 ? text.slice(authorAt + authorName.length) : tail;
    const nums: number[] = [];
    for (const m of countText.matchAll(/(\d[\d,.]*\s*(?:万|亿|[wW])?)/g)) {
      const value = parseWeixinCountText(m[1]?.replace(/\s+/g, ""));
      if (value != null) nums.push(value);
      if (nums.length >= 4) break;
    }
    // 预览页操作栏顺序：收藏(thumb) → 转发(share) → 点赞(heart) → 评论(bubble)
    if (nums.length >= 4) {
      stats.saves ??= nums[0];
      stats.shares ??= nums[1];
      stats.likes ??= nums[2];
      stats.comments ??= nums[3];
    }
  }
  const titleLine = description.split(/\r?\n/)[0]?.trim() ?? "";
  return {
    url,
    platform: "视频号",
    kind: "video",
    title: titleLine.replace(/#[^\s#]+/g, "").trim().slice(0, 120) || titleLine.slice(0, 120) || undefined,
    text: description || undefined,
    author: authorName ? { name: authorName } : undefined,
    images: [],
    stats: Object.values(stats).some((v) => v != null) ? stats : undefined,
    tags: [...description.matchAll(/#([^\s#]+)/g)].map((m) => m[1] ?? "").filter(Boolean),
  };
}

function weixinApiError(payload: unknown): string {
  const record = (payload && typeof payload === "object" ? payload : {}) as Record<string, unknown>;
  const msg = record.errMsg;
  if (typeof msg === "string" && msg.trim()) return msg.trim();
  if (msg && typeof msg === "object") {
    const inner = (msg as Record<string, unknown>).message ?? (msg as Record<string, unknown>).msg;
    if (typeof inner === "string" && inner.trim()) return inner.trim();
  }
  return "";
}

async function fetchWeixinFeed(deps: AppDeps, shortUri: string, url: string, timeoutMs: number): Promise<RemakePost> {
  // get_feed_info 要求同时携带 Origin 与 Referer（否则 401 permission verification failed），不可省略。
  const res = await deps.fetchText("https://channels.weixin.qq.com/finder-preview/api/feed/get_feed_info", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/plain, */*",
      Origin: "https://channels.weixin.qq.com",
      Referer: `https://channels.weixin.qq.com/finder-preview/pages/sph?id=${shortUri}`,
      "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    },
    json: { baseReq: { generalToken: "" }, shortUri },
    timeoutMs,
  });
  if (!res.ok) throw new Error(`接口返回 HTTP ${res.status} ${res.statusText}`.trim());
  let payload: unknown;
  try {
    payload = JSON.parse(res.body);
  } catch {
    throw new Error("接口返回的不是有效 JSON");
  }
  const parsed = parseWeixinChannelsPayload(payload, url);
  if (parsed) return parsed;
  const detail = weixinApiError(payload);
  throw new Error(detail ? `接口未返回内容：${detail}` : "接口未返回视频号内容（链接可能已过期）");
}

async function parseWeixinChannels(deps: AppDeps, url: string): Promise<RemakePost> {
  const shortUri = weixinChannelsShortUri(url);
  if (!shortUri) throw new Error("没有从链接里识别到视频号短链 ID，请粘贴完整的视频号分享链接。");
  let apiError = "";
  // 主路径：预览页自身使用的 get_feed_info 接口。宿主网络栈超时（常见于代理/跨境网络）时 10s 即切换兜底，不干等。
  try {
    return await fetchWeixinFeed(deps, shortUri, url, 10_000);
  } catch (error) {
    apiError = error instanceof Error ? error.message : String(error);
  }
  // 兜底：用宿主浏览器渲染预览页（SPA 会在页内完成同一接口调用），再从可见文本里提取描述 / 作者 / 互动数据。
  if (deps.browserText) {
    try {
      const previewUrl = `https://channels.weixin.qq.com/finder-preview/pages/sph?id=${encodeURIComponent(shortUri)}`;
      const rendered = await deps.browserText(previewUrl, ["channels.weixin.qq.com", "weixin.qq.com"]);
      const parsed = parseWeixinChannelsRenderedText(rendered, url);
      if (parsed) return parsed;
    } catch {
      /* 兜底也失败时给出下面的统一错误 */
    }
  }
  throw new Error(
    `视频号解析失败${apiError ? `：${apiError}` : ""}。已尝试浏览器渲染兜底仍未拿到内容；链接可能已过期，或当前网络/代理无法访问微信视频号。可把视频号分享文案或主题填到第 1 步「我的内容是」后直接生成方案。`,
  );
}

export async function parsePost(deps: AppDeps, rawUrl: string): Promise<RemakePost> {
  const url = rawUrl.trim();
  if (!/^https?:\/\//i.test(url)) throw new Error("链接格式不对，检查是不是完整的帖子链接");
  const platform = guessPlatform(url);
  if (platform === "视频号" || /weixin\.qq\.com\/sph\b|channels\.weixin\.qq\.com\/finder-preview/i.test(url)) {
    return parseWeixinChannels(deps, url);
  }
  if (/douyin\.com|iesdouyin/i.test(url)) {
    try {
      const res = await deps.fetchText(url, {
        headers: {
          "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
          "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
        },
      });
      if (res.ok) {
        const parsed = parseDouyinPostHtml(res.body, url);
        if (parsed) return parsed;
      }
    } catch {
      /* 继续走通用 meta 解析 */
    }
  }
  if (platform === "YouTube") {
    const id = youtubeId(url);
    const res = await deps.fetchText(url, { headers: { "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const meta = metaFromHtml(res.body);
    const data = parseYouTubeInitialData(res.body);
    let author = meta.author;
    let views: number | undefined;
    if (data) {
      const player = data as Record<string, unknown>;
      const details = player.playerResponse as Record<string, unknown> | undefined;
      const vd = details?.videoDetails as Record<string, unknown> | undefined;
      if (vd) {
        author = author ?? String(vd.author ?? "");
        views = Number(vd.viewCount ?? 0) || undefined;
      }
    }
    const title = meta.title ?? `YouTube ${id}`;
    return {
      id,
      url,
      platform,
      kind: "video",
      title,
      text: meta.description,
      author: { name: author },
      images: meta.image ? [{ url: meta.image }] : id ? [{ url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` }] : [],
      stats: views ? { views } : undefined,
      tags: meta.tags,
    };
  }
  if (platform === "TikTok") {
    try {
      const oembed = await fetchJson<Record<string, unknown>>(deps, `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`);
      const thumb = typeof oembed.thumbnail_url === "string" ? oembed.thumbnail_url : undefined;
      return {
        url,
        platform,
        kind: "video",
        title: typeof oembed.title === "string" ? oembed.title.slice(0, 140) : undefined,
        text: typeof oembed.title === "string" ? oembed.title : undefined,
        author: { name: String(oembed.author_name ?? ""), profileUrl: typeof oembed.author_url === "string" ? oembed.author_url : undefined },
        images: thumb ? [{ url: thumb }] : [],
      };
    } catch {
      /* fall back to page meta */
    }
  }
  if (platform === "X") {
    const res = await deps.fetchText(`https://publish.twitter.com/oembed?url=${encodeURIComponent(url)}`, { headers: { Accept: "application/json" } });
    if (res.ok) {
      try {
        const j = JSON.parse(res.body) as Record<string, unknown>;
        const html = String(j.html ?? "");
        const text = decodeHtml(html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
        return {
          url,
          platform,
          kind: "images",
          title: text.slice(0, 120),
          text,
          author: { name: String(j.author_name ?? "") },
          images: [],
        };
      } catch {
        /* fall back */
      }
    }
  }
  const res = await deps.fetchText(url, { headers: { "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8", "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15" } });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`.trim());
  const meta = metaFromHtml(res.body);
  const image = absoluteUrl(meta.image, url) ?? extractEmbeddedCover(res.body, url);
  const video = absoluteUrl(meta.video, url);
  const isImages = /xiaohongshu|xhslink/.test(url);
  const isDouyin = platform === "抖音";
  return {
    url,
    platform,
    kind: isDouyin ? (res.body.includes('"video"') || video ? "video" : "images") : isImages || !video ? "images" : "video",
    title: meta.title,
    text: meta.description,
    author: meta.author ? { name: meta.author } : undefined,
    images: image ? [{ url: image }] : [],
    videoUrl: video,
    tags: meta.tags,
  };
}
