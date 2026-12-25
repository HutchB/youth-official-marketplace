import { describe, expect, it } from "vitest";
import { WorkbenchStore } from "../features/workbench/services/store";
import { createFakeDeps, REMAKE_PLAN_JSON } from "./fake-deps";
import { ALL_TEMPLATES } from "../reference/template-index";

function complete(request: { prompt: string }) {
  if (request.prompt.includes("图文（轮播图）")) {
    return JSON.stringify({
      title: "AI 图文",
      pages: [
        { heading: "封面", body: "副标题", layout: "cover", imagePrompt: "封面图" },
        { heading: "第二页", body: "正文", layout: "statement", imagePrompt: "配图" },
      ],
    });
  }
  if (request.prompt.includes("复刻导演")) return REMAKE_PLAN_JSON;
  return "{}";
}

describe("carousel and video studio store flows", () => {
  async function setup() {
    const fake = createFakeDeps({
      complete,
      fetch: (url) => {
        if (url.includes("v.douyin.com")) {
          return { ok: true, status: 200, statusText: "OK", headers: {}, body: '<meta property="og:title" content="原帖"><meta property="og:image" content="https://cdn.example/c.jpg">' };
        }
        return { ok: false, status: 404, statusText: "Not Found", headers: {}, body: "" };
      },
    });
    const store = new WorkbenchStore(fake.deps);
    store.setTemplateCatalog(ALL_TEMPLATES);
    await store.load();
    return { store, fake };
  }

  it("creates an AI carousel draft from the sample topic and generates a page image with the host model", async () => {
    const { store, fake } = await setup();
    store.loadDemo();
    await store.createCarouselFromTopic(0, true);
    const doc = store.getState().carousel;
    expect(doc?.pages).toHaveLength(2);
    expect(doc?.pages[0]?.blocks.some((b) => b.type === "image")).toBe(true);
    await store.generateCarouselPageImage(0, "a vivid cover");
    const updated = store.getState().carousel;
    const image = updated?.pages[0]?.blocks.find((b) => b.type === "image");
    expect(image && image.type === "image" ? image.src : "").toContain("https://cdn.example/");
    // 图文创建时已自动为两页生成真实配图（2 次），手动再生成封面（1 次）
    const page2Image = updated?.pages[1]?.blocks.find((b) => b.type === "image");
    expect(page2Image && page2Image.type === "image" ? page2Image.src : "").toContain("https://cdn.example/");
    expect(fake.state.mediaJobs).toBe(3);
  });

  it("creates a template draft without AI and saves the carousel", async () => {
    const { store } = await setup();
    const template = ALL_TEMPLATES.find((t) => t.id === "comparison")!;
    await store.createCarouselFromTemplate(template, false);
    const doc = store.getState().carousel;
    expect(doc?.templateId).toBe("comparison");
    expect(doc?.pages.length).toBeGreaterThan(2);
    await store.saveCarousel({ ...doc!, title: "改名" });
    expect(store.getState().carousel?.title).toBe("改名");
    store.closeCarousel();
    expect(store.getState().carousel).toBeNull();
  });

  it("creates a carousel from a remake plan and edits shots", async () => {
    const { store } = await setup();
    store.updateRemake({ url: "https://v.douyin.com/abc", brief: "茶庄", targetPlatform: "小红书图文" });
    await store.parseRemake();
    await store.planRemake();
    store.updateShot(0, { seconds: 5, subtitle: "改后字幕" });
    expect(store.getState().remake.plan?.shots[0]).toMatchObject({ seconds: 5, subtitle: "改后字幕" });
    await store.createCarouselFromRemake(false);
    const doc = store.getState().carousel;
    expect(doc?.pages.length).toBeGreaterThan(1);
    expect(doc?.pages.some((p) => p.blocks.some((b) => b.type === "text" && b.text.includes("改后字幕") || (b.type === "text" && b.text.includes("茶庄"))))).toBe(true);
  });

  it("generates a shot video and records which shot it belongs to", async () => {
    const { store, fake } = await setup();
    store.updateRemake({ url: "https://v.douyin.com/abc", brief: "茶庄" });
    await store.parseRemake();
    await store.planRemake();
    await store.generateShotVideo(0);
    const asset = store.getState().remake.assets[0];
    expect(asset?.kind).toBe("video");
    expect(asset?.shot).toBe(1);
    expect(fake.state.mediaJobs).toBe(1);
  });
});
