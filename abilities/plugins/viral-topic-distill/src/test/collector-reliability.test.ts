import { beforeEach, describe, expect, it, vi } from "vitest";
import { collectRun, extractEngagementSignals, friendlyNetworkError, parseBilibiliHtmlSearch, parseBingPlatformResults } from "../features/workbench/services/collectors";
import { BrowserFallbackGuard, sharedBrowserFallbackGuard } from "../domain/browser-fallback-guard";
import { domesticPlatformForApp, parseDomesticRenderedText } from "../domain/domestic-platform";
import type { CollectInput } from "../domain/types";
import { createFakeDeps } from "./fake-deps";
import { extractTopicKeywords, inferCollectForm } from "../tools/pipeline-tool";

function emptyForm(patch: Partial<CollectInput> = {}): CollectInput {
  return { keywords: "", channel: "", reddit: "", tiktokRange: "", deep: false, xAccounts: "", xhsKeywords: "", douyinKeywords: "", wechatKeywords: "", ...patch };
}

const XHS_BING = `<html><body><ol><li class="b_algo"><h2><a href="https://www.xiaohongshu.com/explore/64abc123def">兵马俑历史必看攻略 - 小红书</a></h2><p>真实笔记摘要</p></li></ol></body></html>`;
const DY_BING = `<html><body><ol><li class="b_algo"><h2><a href="https://www.douyin.com/video/7400000000000000001">一分钟看懂兵马俑 - 抖音</a></h2><p>视频摘要</p></li></ol></body></html>`;

function response(body: string, status = 200) {
  return { ok: status < 400, status, statusText: status === 200 ? "OK" : "Error", headers: {}, body };
}

beforeEach(() => sharedBrowserFallbackGuard.reset());

describe("collector reliability", () => {
  it("extracts a short topic keyword from a full one-sentence request", () => {
    expect(extractTopicKeywords("我需要做一个讲解兵马俑历史的视频，请你搜集素材开始选题完成流水线")).toBe("兵马俑历史");
    expect(extractTopicKeywords("做一条 AI 视频教程的小红书图文和复刻视频")).toBe("AI 视频教程");
    expect(extractTopicKeywords("做一个咖啡拉花教程的抖音视频")).toBe("咖啡拉花教程");
    const form = inferCollectForm("我需要做一个讲解兵马俑历史的视频，请你搜集素材开始选题完成流水线");
    expect(form.keywords).toBe("兵马俑历史");
    expect(form.xhsKeywords).toBe("兵马俑历史");
    expect(form.douyinKeywords).toBe("兵马俑历史");
    expect(form.wechatKeywords).toBe("兵马俑历史");
    expect(form.channel).toBe("@history");
    expect(form.reddit).toContain("AskHistorians");
    expect(form.xAccounts.length).toBeGreaterThan(0);
    expect(form.tiktokRange.length).toBeGreaterThan(0);
    expect(form.deep).toBe(true);
  });

  it("maps raw host network errors to an actionable VPN/proxy hint", () => {
    const message = friendlyNetworkError("Error invoking remote method 'youth:plugins:network.request': Error: connect ECONNREFUSED");
    expect(message).toContain("网络连接失败");
    expect(message).toContain("VPN");
    expect(friendlyNetworkError("B 站搜索没有返回视频")).toBe("B 站搜索没有返回视频");
  });

  it("parses Bing fallback results for 小红书 and 抖音", () => {
    const xhs = parseBingPlatformResults(XHS_BING, "xhs", "兵马俑");
    expect(xhs).toHaveLength(1);
    expect(xhs[0]?.id).toBe("64abc123def");
    expect(xhs[0]?.url).toBe("https://www.xiaohongshu.com/explore/64abc123def");
    expect(xhs[0]?.title).toBe("兵马俑历史必看攻略");
    const dy = parseBingPlatformResults(DY_BING, "dy", "兵马俑");
    expect(dy[0]?.id).toBe("7400000000000000001");
    expect(dy[0]?.url).toBe("https://www.douyin.com/video/7400000000000000001");
  });

  it("parses Bilibili HTML search results when the API is risk-controlled", () => {
    const html = `<html><body><script>window.__INITIAL_STATE__=${JSON.stringify({ search: { data: [{ bvid: "BV1xx411c7mD", title: "兵马俑<em>历史</em>讲解", author: "博物馆", stat: { view: 12345 } }] } })};</script></body></html>`;
    const items = parseBilibiliHtmlSearch(html, "兵马俑历史");
    expect(items[0]?.id).toBe("BV1xx411c7mD");
    expect(items[0]?.title).toBe("兵马俑历史讲解");
    const raw = `<a href="https://www.bilibili.com/video/BV1yy411c7mE" title="另一个兵马俑视频">x</a><script>{"bvid":"BV1yy411c7mE","title":"另一个兵马俑视频"}</script>`;
    expect(parseBilibiliHtmlSearch(raw, "兵马俑")[0]?.id).toBe("BV1yy411c7mE");
  });

  it("falls back to Bing for 小红书 and 抖音 when direct search pages are blocked", async () => {
    const fake = createFakeDeps({
      fetch: (url) => {
        if (url.includes("xiaohongshu.com/search_result")) return response("login required", 403);
        if (url.includes("douyin.com/search/")) return response("", 500);
        if (url.includes("bing.com/search") && url.includes("xiaohongshu")) return response(XHS_BING);
        if (url.includes("bing.com/search") && url.includes("douyin")) return response(DY_BING);
        return response("", 404);
      },
    });
    fake.deps.browserText = async () => "";
    const data = await collectRun(fake.deps, emptyForm({ xhsKeywords: "兵马俑", douyinKeywords: "兵马俑" }));
    expect(data.xhs).toHaveLength(1);
    expect(data.xhs[0]?.title).toContain("兵马俑");
    expect(data.dy).toHaveLength(1);
    expect(data.dy[0]?.title).toBe("一分钟看懂兵马俑");
    expect(data.runs.every((run) => run.ok)).toBe(true);
  });

  it("sends a buvid cookie and uses HTML fallback when Bilibili returns 412", async () => {
    let cookieHeader = "";
    const html = `<html><body><script>window.__INITIAL_STATE__=${JSON.stringify({ search: { data: [{ bvid: "BV1xx411c7mD", title: "兵马俑历史讲解", author: "博物馆" }] } })};</script></body></html>`;
    const fake = createFakeDeps({
      fetch: (url, init) => {
        if (url.includes("finger/spi")) return response(JSON.stringify({ code: 0, data: { b_3: "buvid-test", b_4: "buvid4-test" } }));
        if (url.includes("api.bilibili.com/x/web-interface/search/type")) {
          cookieHeader = String((init?.headers as Record<string, string> | undefined)?.Cookie ?? "");
          return response("blocked", 412);
        }
        if (url.includes("search.bilibili.com/all")) return response(html);
        if (url.includes("youtube.com/results")) return response("", 200);
        if (url.includes("tiktok.com")) return response("", 404);
        return response("", 404);
      },
    });
    fake.deps.browserText = async () => "";
    const data = await collectRun(fake.deps, emptyForm({ keywords: "兵马俑历史" }));
    expect(cookieHeader).toContain("buvid3=buvid-test");
    expect(data.bili[0]?.id).toBe("BV1xx411c7mD");
    expect(data.bili[0]?.title).toBe("兵马俑历史讲解");
    expect(data.runs.find((run) => run.label.includes("B 站"))?.ok).toBe(true);
  });
});

describe("browser fallback safety and public-index hot ranking", () => {
  it("parses engagement signals and ranks hot Bing results by estimated heat", () => {
    const signals = extractEngagementSignals("兵马俑攻略 1.2万赞 3000收藏 10w+播放");
    expect(signals.likes).toBe(12000);
    expect(signals.collects).toBe(3000);
    expect(signals.views).toBe(100000);
    expect(signals.heat).toBeGreaterThan(40000);
    const html = `<ol>
      <li class="b_algo"><h2><a href="https://www.xiaohongshu.com/explore/aaaaaaaa">兵马俑冷知识 - 小红书</a></h2><p>普通笔记 &ensp; 几十赞</p></li>
      <li class="b_algo"><h2><a href="https://www.xiaohongshu.com/explore/bbbbbbbb">兵马俑爆款攻略 - 小红书</a></h2><p>1.2万赞 3000收藏</p></li>
      <li class="b_algo"><h2><a href="https://www.xiaohongshu.com/explore/cccccccc">兵马俑百科 - 小红书</a></h2><p>&nbsp;&nbsp;摘要 5000赞</p></li>
    </ol>`;
    const items = parseBingPlatformResults(html, "xhs", "兵马俑");
    const sorted = [...items].sort((a, b) => (b.heat ?? 0) - (a.heat ?? 0));
    expect(sorted[0]?.id).toBe("bbbbbbbb");
    expect(sorted[0]?.likes).toBe(12000);
    expect(items.find((item) => item.id === "cccccccc")?.open ?? "").not.toContain("&nbsp;");
  });

  it("guards logged-in browser fallback with per-platform cooldown and per-run budget", () => {
    let now = 1_000_000;
    const guard = new BrowserFallbackGuard({ cooldownMs: 60_000, maxPerRun: 1, now: () => now });
    guard.beginRun();
    expect(guard.canUse("xhs").allowed).toBe(true);
    guard.markUsed("xhs");
    expect(guard.canUse("xhs").allowed).toBe(false);
    expect(guard.canUse("dy").allowed).toBe(false);
    guard.beginRun();
    expect(guard.canUse("dy").allowed).toBe(true);
    expect(guard.canUse("xhs").allowed).toBe(false);
    now += 61_000;
    guard.beginRun();
    expect(guard.canUse("xhs").allowed).toBe(true);
  });

  it("does not touch the host browser repeatedly when direct and Bing fallback both fail", async () => {
    sharedBrowserFallbackGuard.reset();
    let browserCalls = 0;
    const fake = createFakeDeps({
      fetch: (url) => {
        if (url.includes("xiaohongshu.com/search_result")) return response("login", 403);
        if (url.includes("bing.com/search")) return response("<html><body></body></html>");
        return response("", 404);
      },
    });
    fake.deps.browserText = async () => {
      browserCalls += 1;
      return "";
    };
    const form = emptyForm({ xhsKeywords: "兵马俑", douyinKeywords: "兵马俑" });
    await collectRun(fake.deps, form);
    await collectRun(fake.deps, form);
    // 第二轮受冷却/每轮上限保护，不会再次访问宿主已登录站点
    expect(browserCalls).toBeLessThanOrEqual(2);
  });
});

describe("domestic source priority and safe desktop/browser access", () => {
  beforeEach(() => sharedBrowserFallbackGuard.reset());

  it("maps desktop app names and parses desktop/browser rendered text", () => {
    expect(domesticPlatformForApp("微信")).toBe("wx");
    expect(domesticPlatformForApp("Google Chrome")).toBeNull();
    const desktop = parseDomesticRenderedText("兵马俑十大秘密||https://www.xiaohongshu.com/explore/64abc\n另一条笔记标题", "xhs", "兵马俑");
    expect(desktop[0]?.url).toBe("https://www.xiaohongshu.com/explore/64abc");
    expect(desktop.some((item) => item.title === "另一条笔记标题")).toBe(true);
    const markdown = parseDomesticRenderedText("- [抖音热门视频](https://www.douyin.com/video/7400000000000000001) 兵马俑", "dy", "兵马俑");
    expect(markdown[0]?.id).toBe("7400000000000000001");
  });

  it("prefers a detected desktop client over browser login state and public index", async () => {
    const fake = createFakeDeps({ fetch: () => response("", 404) });
    const desktopSearch = vi.fn(async () => ({ items: [{ title: "兵马俑桌面端结果", url: "https://www.xiaohongshu.com/explore/aaaaaaaa", id: "aaaaaaaa" }], operated: true, note: "来自小红书桌面客户端" }));
    fake.deps.desktopDomestic = { detect: async () => [{ id: "/Applications/XHS.app", name: "小红书", platform: "xhs" }], search: desktopSearch };
    const browserSearch = vi.fn(async () => ({ items: [], note: "should not be called" }));
    fake.deps.browserDomestic = { search: browserSearch, openLogin: async () => ({ ok: true }) };
    fake.deps.browserText = async () => "";
    const data = await collectRun(fake.deps, emptyForm({ xhsKeywords: "兵马俑" }));
    expect(desktopSearch).toHaveBeenCalledTimes(1);
    expect(browserSearch).not.toHaveBeenCalled();
    expect(data.xhs[0]?.title).toBe("兵马俑桌面端结果");
    expect(data.runs.find((run) => run.source === "xhs")?.label).toContain("来自小红书桌面客户端");
  });

  it("uses browser login state when no desktop app is installed, with login guidance on failure", async () => {
    const fake = createFakeDeps({ fetch: () => response("", 404) });
    fake.deps.desktopDomestic = { detect: async () => [], search: async () => ({ items: [], operated: false, note: "未检测到小红书桌面客户端" }) };
    fake.deps.browserDomestic = { search: async () => ({ items: [], operated: true, loginRequired: true, note: "小红书浏览器页面需要登录；请先点侧栏「小红书登录」" }), openLogin: async () => ({ ok: true }) };
    fake.deps.browserText = async () => "";
    const data = await collectRun(fake.deps, emptyForm({ xhsKeywords: "兵马俑" }));
    expect(data.xhs).toHaveLength(0);
    const log = data.runs.find((run) => run.source === "xhs")!;
    expect(log.ok).toBe(false);
    expect(log.err).toContain("小红书浏览器页面需要登录");
    expect(log.err).toContain("小红书登录");
  });

  it("applies shared cooldown across desktop and browser machine access", async () => {
    const fake = createFakeDeps({ fetch: () => response("", 404) });
    const desktopSearch = vi.fn(async () => ({ items: [], operated: true, note: "来自小红书桌面客户端" }));
    const browserSearch = vi.fn(async () => ({ items: [], operated: true, note: "来自小红书浏览器登录态" }));
    fake.deps.desktopDomestic = { detect: async () => [{ id: "xhs", name: "小红书", platform: "xhs" }], search: desktopSearch };
    fake.deps.browserDomestic = { search: browserSearch, openLogin: async () => ({ ok: true }) };
    fake.deps.browserText = async () => "";
    await collectRun(fake.deps, emptyForm({ xhsKeywords: "兵马俑" }));
    await collectRun(fake.deps, emptyForm({ xhsKeywords: "兵马俑" }));
    // 第一轮桌面端已真实操作并标记冷却；同轮浏览器与第二轮机器访问都被节流跳过
    expect(desktopSearch).toHaveBeenCalledTimes(1);
    expect(browserSearch).not.toHaveBeenCalled();
  });

  it("falls through to Bing public index as the last level when machine access fails", async () => {
    const fake = createFakeDeps({
      fetch: (url) => {
        if (url.includes("bing.com/search") && url.includes("xiaohongshu")) return response(`<html><body><ol><li class="b_algo"><h2><a href="https://www.xiaohongshu.com/explore/64fallback">兵马俑 Bing 兜底 - 小红书</a></h2><p>1.2万赞</p></li></ol></body></html>`);
        return response("", 404);
      },
    });
    fake.deps.browserDomestic = { search: async () => ({ items: [], operated: true, note: "浏览器登录态未登录" }), openLogin: async () => ({ ok: true }) };
    fake.deps.browserText = async () => "";
    const data = await collectRun(fake.deps, emptyForm({ xhsKeywords: "兵马俑" }));
    expect(data.xhs[0]?.id).toBe("64fallback");
    const log = data.runs.find((run) => run.source === "xhs")!;
    expect(log.ok).toBe(true);
    expect(log.label).toContain("浏览器登录态未登录");
  });
});
