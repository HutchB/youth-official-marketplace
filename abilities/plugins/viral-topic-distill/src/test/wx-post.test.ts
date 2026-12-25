import { describe, expect, it } from "vitest";
import { extractEmbeddedCover, parseDouyinPostHtml, parsePost, parseWeixinChannelsPayload, parseWeixinChannelsRenderedText, parseWeixinCountText, weixinChannelsShortUri } from "../features/workbench/services/post-parser";
import { parseBingWechatResults } from "../features/workbench/services/collectors";
import { parseRemakePlan } from "../domain/remake-text";
import { WorkbenchStore } from "../features/workbench/services/store";
import { createFakeDeps, REMAKE_PLAN_JSON } from "./fake-deps";

const DY_HTML = `<html><body><script>window._ROUTER_DATA = ${JSON.stringify({
  loaderData: {
    "video_(id)/page": {
      videoInfoRes: {
        item_list: [
          {
            aweme_id: "7715004644791045427",
            desc: "深度解析《新僵尸先生》最好看的一部灵幻片 #林正英 #抖音精选",
            author: { nickname: "朝阳.Films", unique_id: "chaoyang" },
            statistics: { digg_count: 56165, comment_count: 320, share_count: 100, collect_count: 800 },
            video: {
              cover: { url_list: ["https://p26-sign.douyinpic.com/cover.webp"] },
              play_addr: { url_list: ["https://aweme.snssdk.com/aweme/v1/playwm/?video_id=1"] },
            },
          },
        ],
      },
    },
  },
})};</script></body></html>`;

describe("Douyin post cover parsing and WeChat Channels", () => {
  it("extracts the real cover, author and stats from Douyin router data", () => {
    const post = parseDouyinPostHtml(DY_HTML, "https://v.douyin.com/kjTp8PV5wCU/");
    expect(post).not.toBeNull();
    expect(post?.platform).toBe("抖音");
    expect(post?.kind).toBe("video");
    expect(post?.images[0]?.url).toBe("https://p26-sign.douyinpic.com/cover.webp");
    expect(post?.author?.name).toBe("朝阳.Films");
    expect(post?.stats?.likes).toBe(56165);
    expect(post?.title).toContain("深度解析");
    // 分享页给的 playwm 地址会被规范化成可播放的 /play/ 直链，供原帖预览播放使用。
    expect(post?.videoUrl).toBe("https://aweme.snssdk.com/aweme/v1/play/?video_id=1");
  });

  it("parses Douyin short links through the real parser and extracts embedded fallback covers", async () => {
    const fake = createFakeDeps({
      fetch: async (url) => ({ ok: true, status: 200, statusText: "OK", headers: {}, body: url.includes("douyin") ? DY_HTML : "" }),
    });
    const post = await parsePost(fake.deps, "https://v.douyin.com/kjTp8PV5wCU/");
    expect(post.images[0]?.url).toContain("douyinpic.com/cover.webp");
    expect(extractEmbeddedCover('<script>{"imageList":[{"urlDefault":"https://sns-webpic-qc.xhscdn.com/a.jpg"}]}</script>', "https://www.xiaohongshu.com/explore/1")).toContain("xhscdn.com/a.jpg");
  });

  it("parses WeChat Channels results from Bing public index and collects them with wechatKeywords", async () => {
    const bing = `<ol><li class="b_algo"><h2><a href="https://channels.weixin.qq.com/web/pages/feed?eid=abc">AI 视频号运营教程</a></h2><p>三分钟讲清视频号推荐机制</p></li><li class="b_algo"><h2><a href="https://mp.weixin.qq.com/s/xyz">视频号爆款拆解</a></h2><p>真实案例复盘</p></li></ol>`;
    const parsed = parseBingWechatResults(bing, "AI 视频");
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({ title: "AI 视频号运营教程", ch: "视频号" });

    const fake = createFakeDeps({ fetch: async () => ({ ok: true, status: 200, statusText: "OK", headers: {}, body: bing }) });
    const store = new WorkbenchStore(fake.deps);
    await store.load();
    await store.updateForm({ keywords: "", channel: "", reddit: "", xAccounts: "", xhsKeywords: "", douyinKeywords: "", wechatKeywords: "AI 视频", deep: false });
    await store.collect();
    expect(store.getState().data.wx).toHaveLength(2);
    expect(store.getState().data.wx[0]?.title).toBe("AI 视频号运营教程");
    expect(store.getState().logs.some((l) => l.source === "wx" && l.ok)).toBe(true);
  });

  it("parses WeChat Channels short links through get_feed_info (cover, description, author, formatted stats)", async () => {
    const payload = {
      errCode: 0,
      errMsg: "",
      data: {
        authorInfo: { nickname: "高老师的分享局", headImgUrl: "https://wx.qlogo.cn/a.jpg" },
        feedInfo: {
          description: "碎纸机也靠不住了😱 #碎纸机 #人工智能",
          coverUrl: "https://finder.video.qq.com/cover.jpg",
          likeCountFmt: "3501",
          favCountFmt: "8705",
          forwardCountFmt: "2.7万",
          commentCountFmt: "633",
          picInfo: [],
        },
      },
    };
    expect(weixinChannelsShortUri("https://weixin.qq.com/sph/AF229kWghL")).toBe("AF229kWghL");
    expect(parseWeixinCountText("2.7万")).toBe(27000);
    expect(parseWeixinCountText("1.2亿")).toBe(120000000);
    const direct = parseWeixinChannelsPayload(payload, "https://weixin.qq.com/sph/AF229kWghL");
    expect(direct).toMatchObject({
      platform: "视频号",
      title: "碎纸机也靠不住了😱",
      author: { name: "高老师的分享局" },
      images: [{ url: "https://finder.video.qq.com/cover.jpg" }],
      stats: { likes: 3501, saves: 8705, shares: 27000, comments: 633 },
    });
    if (!direct) throw new Error("unexpected null post");
    expect(direct.tags).toEqual(["碎纸机", "人工智能"]);

    const called: { url?: string; method?: string; json?: unknown } = {};
    const fake = createFakeDeps({
      fetch: async (url, init) => {
        called.url = url;
        called.method = init?.method;
        called.json = init?.json;
        return { ok: true, status: 201, statusText: "Created", headers: {}, body: JSON.stringify(payload) };
      },
    });
    const post = await parsePost(fake.deps, "https://weixin.qq.com/sph/AF229kWghL");
    expect(called.url).toContain("/finder-preview/api/feed/get_feed_info");
    expect(called.method).toBe("POST");
    expect(called.json).toMatchObject({ shortUri: "AF229kWghL" });
    expect(post.platform).toBe("视频号");
    expect(post.title).toBe("碎纸机也靠不住了😱");
  });

  it("surfaces a clear error when WeChat Channels returns no feed data", async () => {
    const fake = createFakeDeps({
      fetch: async () => ({ ok: true, status: 201, statusText: "Created", headers: {}, body: JSON.stringify({ errCode: 0, data: { feedInfo: {} }, errMsg: "" }) }),
    });
    await expect(parsePost(fake.deps, "https://weixin.qq.com/sph/INVALID123")).rejects.toThrow(/视频号解析失败/);
  });

  it("falls back to the host browser (rendered page) when the get_feed_info API times out", async () => {
    const rendered = [
      "视频号 视频号 碎纸机也靠不住了😱 #碎纸机 #人工智能 2026年12月16日 高老师的分享局 8705 2.7万 3501 633 可前往微信观看此内容 取消 前往微信",
    ].join(" ");
    expect(parseWeixinChannelsRenderedText(rendered, "https://weixin.qq.com/sph/Arls2Oc1Ya")).toMatchObject({
      platform: "视频号",
      title: "碎纸机也靠不住了😱",
      author: { name: "高老师的分享局" },
      stats: { saves: 8705, shares: 27000, likes: 3501, comments: 633 },
      tags: ["碎纸机", "人工智能"],
    });
    const fake = createFakeDeps({
      fetch: async () => {
        throw new Error("Plugin network request timed out");
      },
    });
    fake.deps.browserText = async (url) => {
      expect(url).toContain("/finder-preview/pages/sph?id=Arls2Oc1Ya");
      return rendered;
    };
    const post = await parsePost(fake.deps, "https://weixin.qq.com/sph/Arls2Oc1Ya");
    expect(post.platform).toBe("视频号");
    expect(post.author?.name).toBe("高老师的分享局");
    expect(post.title).toBe("碎纸机也靠不住了😱");
  });

  it("auto-fills AI-recommended continuity when generating a remake plan, but keeps user edits", async () => {
    const prompts: string[] = [];
    const fake = createFakeDeps({
      complete: (req) => {
        prompts.push(req.prompt);
        return JSON.stringify({
          ...JSON.parse(REMAKE_PLAN_JSON),
          continuity: "女主小雨，米色针织衫；老街茶庄，木质门头",
          briefSuggestion: "我的内容：小雨穿米色针织衫，在老街茶庄门口介绍新茶",
        });
      },
    });
    const store = new WorkbenchStore(fake.deps);
    await store.load();
    store.updateRemake({
      url: "",
      brief: "",
      post: { url: "", platform: "原创 · 无链接", kind: "video", title: "原帖标题", text: "原帖文案", images: [] },
      targetPlatform: "小红书图文",
      language: "中文",
      sound: "",
    });
    await store.planRemake();
    expect(prompts[0]).toContain('"continuity"');
    expect(prompts[0]).toContain('"briefSuggestion"');
    expect(store.getState().remake.plan?.continuity).toBe("女主小雨，米色针织衫；老街茶庄，木质门头");
    expect(store.getState().remake.continuity).toBe("女主小雨，米色针织衫；老街茶庄，木质门头");
    expect(store.getState().remake.plan?.briefSuggestion).toBe("我的内容：小雨穿米色针织衫，在老街茶庄门口介绍新茶");
    expect(store.getState().remake.brief).toBe("我的内容：小雨穿米色针织衫，在老街茶庄门口介绍新茶");

    // 用户改过的内容不会被下一轮 AI 推荐覆盖；没改过的另一个字段仍跟随新推荐。
    store.updateRemake({ continuity: "我自己写的连贯性设定" });
    await store.planRemake();
    expect(store.getState().remake.continuity).toBe("我自己写的连贯性设定");
    expect(store.getState().remake.brief).toBe("我的内容：小雨穿米色针织衫，在老街茶庄门口介绍新茶");
  });

  it("loads a playable blob URL for a video whose direct link cannot play", async () => {
    const bytes = Buffer.alloc(2048, 7).toString("base64");
    const fake = createFakeDeps({
      fetch: async (url, init) => {
        expect(url).toContain("snssdk.com");
        expect(init?.responseType).toBe("base64");
        return { ok: true, status: 200, statusText: "OK", headers: {}, body: bytes };
      },
    });
    const store = new WorkbenchStore(fake.deps);
    const original = URL.createObjectURL;
    URL.createObjectURL = () => "blob:preview-video";
    try {
      const result = await store.loadVideoPreview("https://aweme.snssdk.com/aweme/v1/play/?video_id=1");
      expect(result).toEqual({ ok: true, url: "blob:preview-video" });
      // 同一 URL 命中缓存，不重复走宿主网络。
      const cached = await store.loadVideoPreview("https://aweme.snssdk.com/aweme/v1/play/?video_id=1");
      expect(cached).toEqual({ ok: true, url: "blob:preview-video" });
    } finally {
      URL.createObjectURL = original;
    }
  });

  it("does not leak raw plan JSON into the remake instruction", () => {
    const raw = JSON.stringify({ analysis: { hook: "冲突" }, keep: [], swap: [], shots: [{ no: 1, seconds: 3, visualPrompt: "street" }], title: "标题" });
    const parsed = parseRemakePlan(raw);
    expect(parsed.plan?.instruction).toBe("");
    expect(parsed.plan?.title).toBe("标题");
  });
});
