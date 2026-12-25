import { describe, expect, it } from "vitest";
import { WorkbenchStore } from "../features/workbench/services/store";
import { createFakeDeps, YT_SEARCH_HTML, TIKTOK_HTML, REMAKE_PLAN_JSON, type FakeState } from "./fake-deps";
import { buildDeliveryChecklist, buildHtmlExport, buildPdfFromJpegs, buildZip } from "../features/workbench/services/exporter";
import { ALL_TEMPLATES } from "../reference/template-index";

const REDDIT_JSON = JSON.stringify({ data: { children: [{ data: { title: "Need a viral hook", subreddit: "aivideo", score: 100, num_comments: 5, permalink: "/r/aivideo/comments/x/a/" } }] } });

function complete(req: { prompt: string }) {
  if (req.prompt.includes("选题策划")) return JSON.stringify([{ t: "选题一键", why: "YouTube 123万播放", fmt: "短视频" }]);
  if (req.prompt.includes("复刻导演")) return REMAKE_PLAN_JSON;
  if (req.prompt.includes("内容策略分析师")) return JSON.stringify([{ h: "做短片", p: "短片中位数更高" }]);
  if (req.prompt.includes("社媒图文")) return JSON.stringify({ title: "图文", pages: [{ heading: "封面", body: "副标题" }, { heading: "内容", bullets: ["一", "二"] }] });
  return "真的";
}

describe("start-collect fallback and full pipeline usability", () => {
  async function setup(fetchImpl: (url: string, init?: { method?: string; headers?: Record<string, string>; json?: unknown }) => { ok: boolean; status: number; statusText: string; headers: Record<string, string>; body: string }) {
    const fake = createFakeDeps({ fetch: fetchImpl, complete });
    const store = new WorkbenchStore(fake.deps);
    store.setTemplateCatalog(ALL_TEMPLATES);
    await store.load();
    return { store, fake };
  }

  it("falls back to mobile YouTube and old.reddit.com, records real logs, and supports the whole workflow", async () => {
    const calls: string[] = [];
    const { store, fake } = await setup((url) => {
      calls.push(url);
      if (url.includes("www.youtube.com/results")) return { ok: true, status: 200, statusText: "OK", headers: {}, body: "<html>consent page no data</html>" };
      if (url.includes("m.youtube.com/results")) return { ok: true, status: 200, statusText: "OK", headers: {}, body: YT_SEARCH_HTML };
      if (url.includes("www.tiktok.com/search/video")) return { ok: true, status: 403, statusText: "Forbidden", headers: {}, body: "" };
      if (url.includes("www.tiktok.com/search?q=")) return { ok: true, status: 200, statusText: "OK", headers: {}, body: TIKTOK_HTML };
      if (url.includes("www.reddit.com")) return { ok: false, status: 429, statusText: "Too Many Requests", headers: {}, body: "" };
      if (url.includes("old.reddit.com")) return { ok: true, status: 200, statusText: "OK", headers: {}, body: REDDIT_JSON };
      if (url.includes("v.douyin.com")) return { ok: true, status: 200, statusText: "OK", headers: {}, body: '<meta property="og:title" content="原帖"><meta property="og:image" content="https://cdn.example/c.jpg">' };
      return { ok: false, status: 404, statusText: "Not Found", headers: {}, body: "" };
    });
    await store.updateForm({ keywords: "ai video", reddit: "aivideo", channel: "", deep: false, xAccounts: "", xhsKeywords: "", douyinKeywords: "", tiktokRange: "" });
    await store.collect();
    const afterCollect = store.getState();
    expect(afterCollect.busy).toBeNull();
    expect(afterCollect.data.yt[0]?.title).toBe("AI Video Secret");
    expect(afterCollect.data.tt[0]?.id).toBe("7400000000000000001");
    expect(afterCollect.data.rd[0]?.title).toBe("Need a viral hook");
    expect(afterCollect.logs.some((l) => l.label.includes("YouTube 搜") && l.ok && l.count === 1)).toBe(true);
    expect(calls.some((u) => u.includes("m.youtube.com"))).toBe(true);
    expect(calls.some((u) => u.includes("old.reddit.com"))).toBe(true);
    expect(afterCollect.history).toHaveLength(1);

    // 出选题 → 洞察
    await store.generateTopics();
    expect(store.getState().topics[0]?.t).toBe("选题一键");
    await store.generateInsights();
    expect(store.getState().insights[0]?.h).toBe("做短片");

    // 封面
    await store.generateCover(0, "9:16");
    expect(store.getState().covers[0]?.[0]?.url).toContain("https://cdn.example/");

    // 复刻全流程
    store.updateRemake({ url: "https://v.douyin.com/abc/", brief: "茶庄", continuous: "" } as never);
    store.updateRemake({ continuity: "女主米色针织衫，同一只青瓷茶杯" });
    await store.parseRemake();
    await store.planRemake();
    expect(store.getState().remake.plan?.shots[0]?.visualPrompt).toBe("a teacup on a wooden table");
    await store.generateShotImage(0);
    await store.generateShotVideo(0);
    expect(store.getState().remake.assets.map((a) => a.kind)).toContain("video");
    const lastImgPrompt = store.getState().remake.assets.find((a) => a.kind === "image")?.prompt ?? "";
    expect(lastImgPrompt).toContain("连贯性设定");
    const checklist = buildDeliveryChecklist(store.getState().remake.plan!, store.getState().remake.assets, { continuity: "女主米色针织衫", hasVoiceover: false, hasMusic: false, targetPlatform: "同原平台" });
    expect(checklist).toContain("交付自检清单");
    expect(checklist).toContain("女主米色针织衫");

    // 图文画布
    await store.createCarouselFromRemake(false);
    const doc = store.getState().carousel!;
    expect(doc.pages.length).toBeGreaterThan(1);
    await store.generateCarouselPageImage(0);
    expect(store.getState().carousel?.pages[0]?.blocks.some((b) => b.type === "image" && b.src)).toBe(true);
    const html = buildHtmlExport(store.getState().carousel!);
    expect(html).toContain("vt-page");
    expect(buildZip([{ name: "a.txt", data: "ok" }])[0]).toBe(0x50);
    expect(new TextDecoder("latin1").decode(buildPdfFromJpegs([{ data: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), width: 100, height: 100 }]))).toContain("%PDF");
    expect(fake.state.mediaJobs).toBeGreaterThanOrEqual(4);
  });

  it("surfaces explicit failure logs when every public source fails, and accepts imported material JSON", async () => {
    const { store } = await setup(() => ({ ok: false, status: 503, statusText: "Service Unavailable", headers: {}, body: "" }));
    await store.updateForm({ keywords: "ai", reddit: "", channel: "", deep: false, xAccounts: "", xhsKeywords: "", douyinKeywords: "" });
    await store.collect();
    const failed = store.getState();
    expect(failed.logs.length).toBeGreaterThanOrEqual(2);
    expect(failed.logs.every((l) => !l.ok && l.err)).toBe(true);
    expect(failed.data.yt).toHaveLength(0);

    const imported = await store.importRunData(JSON.stringify({ yt: [{ title: "导入视频", views: 1000, url: "https://youtube.com/watch?v=1" }], rd: [] }));
    expect(imported).toBe(true);
    expect(store.getState().data.yt[0]?.title).toBe("导入视频");
    expect(store.getState().runId).toBeTruthy();
    expect(await store.importRunData('{"bad":true}')).toBe(false);
  });
});
