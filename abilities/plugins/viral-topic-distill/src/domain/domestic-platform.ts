import type { VideoItem } from "./types";

/** 国内重点平台：访问优先级为「桌面已登录应用 → 浏览器持久登录态 → 公开页面/API → Bing 公开索引」。 */
export type DomesticPlatform = "xhs" | "dy" | "bili" | "wx";

export interface DomesticPlatformMeta {
  label: string;
  hosts: readonly string[];
  appNames: RegExp;
  webSearchUrl: (keyword: string) => string;
  contentUrlPattern: RegExp;
  /** 页面出现这些提示时视为未登录/风控，停止自动读取并提示用户。 */
  loginWallPattern: RegExp;
}

export const DOMESTIC_META: Record<DomesticPlatform, DomesticPlatformMeta> = {
  xhs: {
    label: "小红书",
    hosts: ["www.xiaohongshu.com", "xiaohongshu.com", "xhslink.com"],
    appNames: /小红书|xiaohongshu|\bRED\b/i,
    webSearchUrl: (keyword) => `https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(keyword)}&source=web_search_result_notes`,
    contentUrlPattern: /https?:\/\/(?:www\.)?xiaohongshu\.com\/(?:explore|discovery\/item)\/([0-9a-zA-Z]+)/i,
    loginWallPattern: /扫码登录|登录后查看|请先登录|登录\/注册|安全验证|滑动验证|验证码|访问异常|操作频繁/i,
  },
  dy: {
    label: "抖音",
    hosts: ["www.douyin.com", "douyin.com", "www.iesdouyin.com", "v.douyin.com"],
    appNames: /抖音|douyin/i,
    webSearchUrl: (keyword) => `https://www.douyin.com/search/${encodeURIComponent(keyword)}?type=video`,
    contentUrlPattern: /https?:\/\/(?:www\.)?douyin\.com\/(?:video|note)\/(\d+)/i,
    loginWallPattern: /扫码登录|登录后查看|请先登录|登录\/注册|安全验证|滑动验证|验证码|访问异常|操作频繁/i,
  },
  bili: {
    label: "B 站",
    hosts: ["www.bilibili.com", "bilibili.com", "search.bilibili.com", "api.bilibili.com", "b23.tv"],
    appNames: /哔哩哔哩|bilibili|b站/i,
    webSearchUrl: (keyword) => `https://search.bilibili.com/all?keyword=${encodeURIComponent(keyword)}`,
    contentUrlPattern: /https?:\/\/(?:www\.|m\.)?bilibili\.com\/video\/(BV[0-9A-Za-z]+)/i,
    loginWallPattern: /扫码登录|登录后查看|请先登录|安全验证|滑动验证|验证码|访问异常|操作频繁/i,
  },
  wx: {
    label: "视频号",
    hosts: ["channels.weixin.qq.com", "mp.weixin.qq.com", "weixin.qq.com"],
    appNames: /微信|wechat|weixin/i,
    webSearchUrl: (keyword) => `https://channels.weixin.qq.com/finder-preview/pages/sph?query=${encodeURIComponent(keyword)}`,
    contentUrlPattern: /https?:\/\/(?:channels\.weixin\.qq\.com|mp\.weixin\.qq\.com\/s)/i,
    loginWallPattern: /扫码登录|请先登录|安全验证|验证码|访问异常|操作频繁/i,
  },
};

const UI_NOISE = /^(首页|推荐|搜索|关注|朋友|消息|我|登录|注册|发现|购物|会员购|直播|热门|收藏|评论|点赞|分享|转发|更多|取消|确定|返回|刷新|筛选|全部|综合|视频|用户|商品|话题|合集|关注|粉丝)$/;

/** 桌面端应用名称 → 平台。 */
export function domesticPlatformForApp(name: string): DomesticPlatform | null {
  for (const key of Object.keys(DOMESTIC_META) as DomesticPlatform[]) {
    if (DOMESTIC_META[key].appNames.test(name)) return key;
  }
  return null;
}

/** 解析宿主浏览器渲染文本/快照里的平台条目（支持 Markdown 链接、裸 URL 与桌面端输出的标题行）。 */
export function parseDomesticRenderedText(content: string, platform: DomesticPlatform, keyword: string): VideoItem[] {
  const meta = DOMESTIC_META[platform];
  const out: VideoItem[] = [];
  const seen = new Set<string>();
  const lines = String(content ?? "").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    // 桌面端输出格式：标题||链接
    const desktopMatch = /^(.+?)\|\|(https?:\/\/\S+)$/.exec(line);
    if (desktopMatch) {
      const title = desktopMatch[1]!.trim();
      const url = desktopMatch[2]!.trim();
      if (!title || seen.has(url)) continue;
      seen.add(url);
      out.push({ id: extractDomesticId(platform, url) ?? undefined, title: title.slice(0, 140), url, q: keyword });
      continue;
    }
    const urls = [...line.matchAll(/https?:\/\/[^\s)"'>\]]+/g)].map((m) => m[0]);
    const contentUrl = urls.find((url) => meta.contentUrlPattern.test(url));
    if (contentUrl) {
      if (seen.has(contentUrl)) continue;
      seen.add(contentUrl);
      const title = line
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(contentUrl, "")
        .replace(/^[-*•\s\d.]+/, "")
        .replace(/["'`<>]/g, "")
        .trim()
        .slice(0, 120);
      out.push({
        id: extractDomesticId(platform, contentUrl) ?? undefined,
        title: title || keyword,
        url: contentUrl,
        q: keyword,
      });
    }
  }
  if (platform !== "wx" && out.length < 3) {
    // 桌面端纯文本结果（无 URL 时）：过滤 UI 标签，用搜索页作为可点击兜底链接
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.includes("||") || line.includes("http")) continue;
      if (line.length < 6 || line.length > 120 || UI_NOISE.test(line)) continue;
      const title = line.slice(0, 120);
      if (seen.has(title) || out.some((item) => item.title === title)) continue;
      seen.add(title);
      out.push({ title, url: meta.webSearchUrl(keyword), q: keyword });
      if (out.length >= 12) break;
    }
  }
  return out;
}

export function extractDomesticId(platform: DomesticPlatform, url: string): string | null {
  const match = DOMESTIC_META[platform].contentUrlPattern.exec(url);
  if (!match) return null;
  return match[1] ?? url;
}

/** 判断是否进入登录墙 / 风控页（此时停止自动操作并向用户给出指引）。 */
export function detectLoginWall(content: string, platform: DomesticPlatform): boolean {
  const text = String(content ?? "");
  if (!text.trim()) return false;
  return DOMESTIC_META[platform].loginWallPattern.test(text);
}

/** 宿主浏览器持久登录态 profile 的逻辑 id（不同平台分开保存）。 */
export function browserLoginProfileId(platform: DomesticPlatform): string {
  return `domestic-login-${platform}`;
}
