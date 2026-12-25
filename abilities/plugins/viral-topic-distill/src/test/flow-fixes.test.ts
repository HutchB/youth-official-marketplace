import { describe, expect, it } from "vitest";
import { WorkbenchStore } from "../features/workbench/services/store";
import { createFakeDeps, REMAKE_PLAN_JSON } from "./fake-deps";
import { ALL_TEMPLATES } from "../reference/template-index";

describe("template generation and external preview flow", () => {
  it("opens an editable draft immediately while AI finishes and then replaces it", async () => {
    let resolveAi: ((value: string) => void) | null = null;
    const fake = createFakeDeps({
      complete: () => new Promise<string>((resolve) => { resolveAi = resolve; }),
    });
    const store = new WorkbenchStore(fake.deps);
    await store.load();
    const template = ALL_TEMPLATES.find((t) => t.id === "comparison")!;
    const pending = store.createCarouselFromTemplate(template, true);
    // 点击后同步就能进入画布（不再等待模型返回）
    expect(store.getState().carousel).not.toBeNull();
    expect(store.getState().carouselBusy).toBe("plan");
    const draftId = store.getState().carousel!.id;
    resolveAi!(JSON.stringify({ title: "AI 生成的图文", pages: [{ heading: "AI 标题", body: "AI 正文", layout: "cover" }, { heading: "行动", body: "关注收藏", layout: "closing" }] }));
    await pending;
    const finalDoc = store.getState().carousel!;
    expect(finalDoc.id).toBe(draftId);
    expect(finalDoc.pages).toHaveLength(2);
    expect(finalDoc.pages[0]!.blocks.some((b) => b.type === "text" && b.text === "AI 标题")).toBe(true);
    expect(store.getState().carouselBusy).toBeNull();
  });

  it("writes generated HTML to the workspace preview folder and opens it with the default browser app", async () => {
    const fake = createFakeDeps();
    const store = new WorkbenchStore(fake.deps);
    const ok = await store.openHtmlInBrowser({ name: "step-guide-community-template", html: "<!doctype html><h1>Hello</h1>", cwd: "/tmp/project" });
    expect(ok).toBe(true);
    const path = fake.state.openedPaths[0]!;
    expect(path).toBe("/tmp/project/.viral-topic-distill/previews/step-guide-community-template.html");
    expect(fake.state.fsFiles[path]).toContain("Hello");
  });
});

describe("written brief and inspiration saving", () => {
  it("builds a remake plan from a written brief without any link", async () => {
    const fake = createFakeDeps({ complete: () => REMAKE_PLAN_JSON });
    const store = new WorkbenchStore(fake.deps);
    await store.load();
    store.updateRemake({ url: "", brief: "老街茶庄的旗袍舞复刻", plan: null, targetPlatform: "TikTok" });
    await store.planRemake();
    expect(store.getState().remake.post?.platform).toBe("原创 · 无链接");
    expect(store.getState().remake.plan?.shots?.length).toBeGreaterThan(0);
    expect(fake.state.completeRequests.at(-1)?.prompt).toContain("老街茶庄的旗袍舞复刻");
  });

  it("saves a parsed post to my inspirations / favorites", async () => {
    const fake = createFakeDeps();
    const store = new WorkbenchStore(fake.deps);
    await store.load();
    store.updateRemake({
      post: { url: "https://v.douyin.com/xyz/", platform: "抖音", kind: "video", title: "茶庄复刻灵感", images: [] },
    });
    expect(await store.saveRemakeInspiration()).toBe(true);
    expect(store.getState().favorites[0]?.t).toBe("茶庄复刻灵感");
    expect(store.getState().favorites[0]?.title).toBe("https://v.douyin.com/xyz/");
    // 重复保存不产生重复条目
    await store.saveRemakeInspiration();
    expect(store.getState().favorites).toHaveLength(1);
  });
});

describe("remake hand-off to host AI", () => {
  it("sends the instruction directly to the host conversation and reports success", async () => {
    const fake = createFakeDeps();
    const store = new WorkbenchStore(fake.deps);
    await store.load();
    store.updateRemake({ url: "https://v.douyin.com/abc/", brief: "茶庄复刻", plan: null });
    await store.sendRemakeToAi("/tmp/project");
    expect(fake.state.sentPrompts).toHaveLength(1);
    expect(fake.state.sentPrompts[0]).toContain("https://v.douyin.com/abc/");
    expect(fake.state.completeRequests).toHaveLength(0);
    expect(store.getState().remake.message).toContain("已交给宿主 AI");
    expect(store.getState().remake.busy).toBeNull();
  });

  it("sends to the host conversation by default and offers an explicit in-panel generation path", async () => {
    const fake = createFakeDeps({
      sendPrompt: async () => ({ ok: false, error: "没有活跃会话" }),
      complete: () => "## 直接可执行的复刻方案\n1. 镜头一：茶庄门口",
    });
    const store = new WorkbenchStore(fake.deps);
    await store.load();
    store.updateRemake({ url: "https://v.douyin.com/abc/", brief: "茶庄复刻", plan: null });
    await store.sendRemakeToAi("");
    expect(store.getState().remake.error).toContain("插件内生成");
    expect(store.getState().remake.aiResult).toBeNull();
    await store.generateRemakeLocally();
    expect(store.getState().remake.aiResult).toContain("直接可执行的复刻方案");
    expect(store.getState().remake.message).toContain("插件面板内完成");
    expect(fake.state.completeRequests.at(-1)?.modelKey).toBe("text-1");
  });

  it("copies the derived remake instruction", async () => {
    const fake = createFakeDeps();
    const store = new WorkbenchStore(fake.deps);
    await store.load();
    store.updateRemake({ url: "https://v.douyin.com/abc/", brief: "茶庄复刻", plan: null });
    expect(await store.copyRemakeInstruction()).toBe(true);
  });
});
