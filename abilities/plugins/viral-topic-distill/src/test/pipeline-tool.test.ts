import { describe, expect, it } from "vitest";
import { WorkbenchStore } from "../features/workbench/services/store";
import { createFakeDeps, YT_SEARCH_HTML, TIKTOK_HTML, REMAKE_PLAN_JSON } from "./fake-deps";
import { ALL_TEMPLATES } from "../reference/template-index";
import { createPipelineTool, inferCollectForm } from "../tools/pipeline-tool";

const REDDIT_JSON = JSON.stringify({ data: { children: [{ data: { title: "Need a viral hook", subreddit: "aivideo", score: 100, num_comments: 5, permalink: "/r/aivideo/comments/x/a/" } }] } });
const CAROUSEL_JSON = JSON.stringify({
  title: "AI 视频图文",
  pages: [
    { heading: "封面页", body: "一句话钩子", imagePrompt: "teacup on wooden table", layout: "cover" },
    { heading: "方法", bullets: ["要点一", "要点二"], layout: "list" },
    { heading: "行动", body: "收藏并关注", layout: "closing" },
  ],
});

function complete(req: { prompt: string }) {
  if (req.prompt.includes("选题策划")) return JSON.stringify([{ t: "选题一键", why: "YouTube 123万播放", fmt: "短视频" }]);
  if (req.prompt.includes("复刻导演")) return REMAKE_PLAN_JSON;
  if (req.prompt.includes("社媒图文")) return CAROUSEL_JSON;
  return "{}";
}

describe("viral_pipeline closed loop", () => {
  it("infers every sidebar form field from a one-sentence goal", () => {
    const form = inferCollectForm("做一条 AI 视频教程的小红书图文和复刻视频");
    expect(form.keywords).toBe("AI 视频教程");
    expect(form.channel).toBe("@aivideo");
    expect(form.reddit).toContain("artificial");
    expect(form.xAccounts).toContain("OpenAI");
    expect(form.xhsKeywords).toBe("AI 视频教程");
    expect(form.douyinKeywords).toBe("AI 视频制作");
    expect(form.wechatKeywords).toBe("AI 视频工具");
    expect(form.tiktokRange.length).toBeGreaterThan(0);
    expect(form.deep).toBe(true);
    const custom = inferCollectForm("做美食图文", { keywords: "自定义关键词" });
    expect(custom.keywords).toBe("自定义关键词");
    expect(custom.channel.length).toBeGreaterThan(0);
  });

  it("runs collect → topics → cover → carousel → remake → video → files and renders results in the UI", async () => {
    const fake = createFakeDeps({
      complete,
      fetch: (url) => {
        if (url.includes("m.youtube.com/results") || url.includes("www.youtube.com/results")) return { ok: true, status: 200, statusText: "OK", headers: {}, body: YT_SEARCH_HTML };
        if (url.includes("tiktok.com")) return { ok: true, status: 200, statusText: "OK", headers: {}, body: TIKTOK_HTML };
        if (url.includes("reddit.com")) return { ok: true, status: 200, statusText: "OK", headers: {}, body: REDDIT_JSON };
        if (url.includes("v.douyin.com")) return { ok: true, status: 200, statusText: "OK", headers: {}, body: '<meta property="og:title" content="原帖"><meta property="og:image" content="https://cdn.example/c.jpg">' };
        return { ok: false, status: 404, statusText: "Not Found", headers: {}, body: "" };
      },
    });
    const store = new WorkbenchStore(fake.deps);
    store.setTemplateCatalog(ALL_TEMPLATES);
    let opened = 0;
    const tool = createPipelineTool(fake.deps, store, () => { opened += 1; });
    const result = (await tool.handler({
      trigger: { input: { goal: "做一条 AI 视频教程的小红书图文和复刻视频", url: "https://v.douyin.com/abc/", shotLimit: 1 } },
      session: { cwd: "/tmp/viral-ws" },
    } as never)) as Record<string, any>;

    expect(result.ok).toBe(true);
    expect(result.form.keywords).toBe("AI 视频教程");
    expect(result.form.channel).toBe("@aivideo");
    expect(result.counts.yt).toBeGreaterThan(0);
    expect(result.topics.length).toBeGreaterThan(0);
    expect(result.coverUrl).toContain("https://cdn.example/");
    expect(result.carousel?.pages).toBe(3);
    expect(result.remake?.shots).toBe(1);
    expect(result.assets.some((a: { kind: string }) => a.kind === "video")).toBe(true);

    const state = store.getState();
    expect(state.topics[0]?.t).toBe("选题一键");
    expect(state.covers[0]?.[0]?.url).toContain("https://cdn.example/");
    expect(state.lastCarousel?.pages).toHaveLength(3);
    expect(state.lastCarousel?.pages[0]?.blocks.some((b) => b.type === "image" && b.src)).toBe(true);
    expect(state.carousel).toBeNull();
    expect(state.activeTab).toBe("R");
    expect(state.remake.plan?.shots[0]?.visualPrompt).toBe("a teacup on a wooden table");
    expect(state.remake.assets.some((a) => a.kind === "video")).toBe(true);
    expect(state.lastDelivery?.files).toContain("01-form.json");
    expect(opened).toBe(1);

    const dir = result.deliveryDir as string;
    expect(dir.startsWith("/tmp/viral-ws/viral-topic-distill-delivery/")).toBe(true);
    const written = Object.keys(fake.state.fsFiles).filter((path) => path.startsWith(dir));
    expect(written.some((path) => path.endsWith("02-topics.md"))).toBe(true);
    expect(written.some((path) => path.endsWith("carousel.html"))).toBe(true);
    expect(written.some((path) => path.endsWith("remake-plan.md"))).toBe(true);
    expect(written.some((path) => path.endsWith("subtitles.srt"))).toBe(true);
    expect(written.some((path) => path.endsWith("delivery-checklist.md"))).toBe(true);
    expect(written.some((path) => path.endsWith("media-manifest.json"))).toBe(true);
    const settings = JSON.parse(fake.state.files["settings.json"] ?? "{}");
    expect(settings.form.keywords).toBe("AI 视频教程");
    expect(settings.me.length).toBeGreaterThan(0);
  });

  it("stops with actionable error when no public materials can be collected", async () => {
    const fake = createFakeDeps({ complete, fetch: () => ({ ok: false, status: 503, statusText: "Unavailable", headers: {}, body: "" }) });
    const store = new WorkbenchStore(fake.deps);
    store.setTemplateCatalog(ALL_TEMPLATES);
    let opened = 0;
    const tool = createPipelineTool(fake.deps, store, () => { opened += 1; });
    const result = (await tool.handler({ trigger: { input: { goal: "做一条 AI 视频教程图文" } }, session: { cwd: "/tmp/viral-ws" } } as never)) as Record<string, any>;
    expect(result.ok).toBe(false);
    expect(result.error).toContain("没有搜集到任何公开素材");
    expect(store.getState().settings.form.keywords).toBe("AI 视频教程");
    expect(store.getState().activeTab).toBe("M");
    expect(opened).toBe(1);
  });
});
