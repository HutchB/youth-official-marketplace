import { describe, expect, it } from "vitest";
import { WorkbenchStore } from "../features/workbench/services/store";
import { createFakeDeps, YT_SEARCH_HTML, REDDIT_JSON, TIKTOK_HTML, REMAKE_PLAN_JSON, type FakeState } from "./fake-deps";
import { ALL_TEMPLATES } from "../reference/template-index";

function routedFetch() {
  return (url: string, init?: { method?: string }) => {
    if (url.includes("youtube.com/results")) return { ok: true, status: 200, statusText: "OK", headers: {}, body: YT_SEARCH_HTML };
    if (url.includes("youtube.com/@") || url.includes("youtube.com/channel")) return { ok: true, status: 200, statusText: "OK", headers: {}, body: YT_SEARCH_HTML };
    if (url.includes("youtube.com/watch")) return { ok: true, status: 200, statusText: "OK", headers: {}, body: YT_SEARCH_HTML };
    if (url.includes("reddit.com")) return { ok: true, status: 200, statusText: "OK", headers: {}, body: REDDIT_JSON };
    if (url.includes("tiktok.com/search")) return { ok: true, status: 200, statusText: "OK", headers: {}, body: TIKTOK_HTML };
    if (url.includes("tiktok.com/@")) return { ok: true, status: 200, statusText: "OK", headers: {}, body: TIKTOK_HTML };
    if (url.includes("v.douyin.com") || url.includes("example.com/post")) {
      return {
        ok: true,
        status: 200,
        statusText: "OK",
        headers: {},
        body: `<html><head><meta property="og:title" content="抖音爆款"><meta property="og:description" content="一个爆款文案"><meta property="og:image" content="https://cdn.example/cover.jpg"></head></html>`,
      };
    }
    return { ok: false, status: 404, statusText: "Not Found", headers: {}, body: "" };
  };
}

function complete(request: { prompt: string }) {
  if (request.prompt.includes("选题策划")) return JSON.stringify([{ t: "做一条 AI 视频教程", why: "YouTube 123万播放", fmt: "短视频" }]);
  if (request.prompt.includes("复刻导演")) return REMAKE_PLAN_JSON;
  return "{}";
}

describe("workbench store with host models and public pages", () => {
  async function setup() {
    const fake = createFakeDeps({ fetch: routedFetch(), complete });
    const store = new WorkbenchStore(fake.deps);
    store.setTemplateCatalog(ALL_TEMPLATES);
    await store.load();
    return { store, fake };
  }

  it("loads settings and resolves host text/image/video models with no API key", async () => {
    const { store } = await setup();
    const state = store.getState();
    expect(state.loaded).toBe(true);
    expect(state.settings.textModel).toBe("text-1");
    expect(state.imageOptions[0]).toMatchObject({ providerId: "host-image", modelId: "img-1" });
    expect(state.videoOptions[0]).toMatchObject({ providerId: "host-video", modelId: "vid-1" });
  });

  it("collects public pages, logs each source, and generates topics through the host text model", async () => {
    const { store, fake } = await setup();
    await store.updateForm({ keywords: "ai video", channel: "@TheoreticallyMedia", reddit: "aivideo", xAccounts: "", xhsKeywords: "", douyinKeywords: "", deep: false });
    await store.collect();
    const afterCollect = store.getState();
    expect(afterCollect.busy).toBeNull();
    expect(afterCollect.data.yt.length).toBeGreaterThan(0);
    expect(afterCollect.data.tt.length).toBeGreaterThan(0);
    expect(afterCollect.data.rd.length).toBeGreaterThan(0);
    expect(afterCollect.logs.every((l) => l.source && l.label)).toBe(true);
    expect(afterCollect.history).toHaveLength(1);

    await store.generateTopics();
    const afterTopics = store.getState();
    expect(afterTopics.topics).toEqual([{ t: "做一条 AI 视频教程", why: "YouTube 123万播放", fmt: "短视频" }]);
    expect(fake.state.completeRequests.at(-1)?.modelKey).toBe("text-1");
    expect(afterTopics.history[0]?.topics).toHaveLength(1);
  });

  it("loads the bundled sample, favorites topics, and persists history/favorites to plugin storage", async () => {
    const { store, fake } = await setup();
    store.loadDemo();
    expect(store.getState().demo).toBe(true);
    expect(store.getState().topics.length).toBe(10);
    const topic = store.getState().topics[0]!;
    store.toggleFavorite(topic, 0);
    expect(store.getState().favorites).toHaveLength(1);
    await new Promise((r) => setTimeout(r, 0));
    expect(Object.keys(fake.state.files)).toContain("favorites.json");
  });

  it("generates a topic cover with the host image provider", async () => {
    const { store, fake } = await setup();
    store.loadDemo();
    await store.generateCover(0, "9:16");
    expect(fake.state.mediaJobs).toBe(1);
    expect(store.getState().covers[0]?.[0]?.url).toContain("https://cdn.example/");
  });

  it("parses a viral link, builds a remake plan, and generates remake media with host providers", async () => {
    const { store, fake } = await setup();
    store.updateRemake({ url: "https://v.douyin.com/abc123/", brief: "老街茶庄的新茶", targetPlatform: "小红书图文", language: "中文", sound: "保留台词，换成自己的声音" });
    await store.parseRemake();
    expect(store.getState().remake.post?.platform).toBe("抖音");
    expect(store.getState().remake.post?.title).toBe("抖音爆款");

    await store.planRemake();
    const remake = store.getState().remake;
    expect(remake.plan?.shots[0]?.visualPrompt).toBe("a teacup on a wooden table");
    expect(remake.plan?.instruction).toBe("完整的复刻指令");
    expect(store.getState().remakeHistory).toHaveLength(1);

    await store.generateRemakeMedia("image");
    await store.generateRemakeMedia("video");
    expect(store.getState().remake.assets.map((a) => a.kind)).toEqual(["video", "image"]);
    expect(fake.state.mediaJobs).toBe(2);
  });

  it("backs up and restores history, favorites and remake records", async () => {
    const { store } = await setup();
    store.loadDemo();
    store.toggleFavorite(store.getState().topics[0]!, 0);
    const backup = await store.exportBackup();
    const parsed = JSON.parse(backup);
    expect(Array.isArray(parsed.favorites)).toBe(true);
    const ok = await store.importBackup(backup);
    expect(ok).toBe(true);
    expect(store.getState().favorites).toHaveLength(1);
  });
});
