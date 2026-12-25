import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { WorkbenchStore } from "../features/workbench/services/store";
import { createFakeDeps } from "./fake-deps";
import { carouselFromPages, carouselPlanFromTopic } from "../domain/carousel";
import { SmartImage } from "../shared/components/smart-image";

describe("editorial carousel design", () => {
  it("uses tighter editorial layouts with cards, rules, footers and varied structures", () => {
    const pages = carouselPlanFromTopic({ t: "AI 视频选题方法论", why: "YouTube 120万播放", fmt: "图文" });
    const doc = carouselFromPages(pages, { title: "AI 视频选题方法论", ratio: "3:4" });
    expect(doc.pages.length).toBeGreaterThanOrEqual(3);
    const layouts = new Set(doc.pages.map((p) => p.blocks.map((b) => b.type).join(",")));
    expect(layouts.size).toBeGreaterThan(1);
    const firstText = doc.pages[0]!.blocks.find((b) => b.type === "text" && b.text === "AI 视频选题方法论");
    expect(firstText && firstText.type === "text" ? firstText.fontSize : 0).toBeGreaterThanOrEqual(70);
    const coverImg = doc.pages[0]!.blocks.find((b) => b.type === "image");
    expect(coverImg && coverImg.y).toBeGreaterThan(doc.height * 0.5);
    const bodyPages = doc.pages.slice(1, -1);
    expect(bodyPages.some((p) => p.blocks.some((b) => b.type === "text" && Boolean(b.background)))).toBe(true);
    expect(doc.pages[0]!.blocks.some((b) => b.type === "text" && b.text.startsWith("01"))).toBe(true);
  });
});

describe("host AI secondary edit", () => {
  it("applies a JSON patch to a selected block and a full redesign to a page", async () => {
    let mode = "patch";
    const fake = createFakeDeps({
      complete: (request) => {
        if (mode === "patch") return '```json\n{"text":"更短的标题","fontSize":88,"color":"#ff0000"}\n```';
        return JSON.stringify({
          background: "#f4efe6",
          blocks: [
            { id: "a", type: "text", x: 70, y: 80, width: 900, height: 140, text: "重排后的标题", fontSize: 76, fontWeight: 900, color: "#141414" },
            { id: "b", type: "image", x: 70, y: 300, width: 900, height: 600, prompt: "new visual" },
          ],
        });
      },
    });
    const store = new WorkbenchStore(fake.deps);
    store.setTemplateCatalog([]);
    await store.load();
    store.loadDemo();
    await store.createCarouselFromTopic(0, false);
    const doc = store.getState().carousel!;
    expect(doc.pages.length).toBeGreaterThan(0);
    const page = doc.pages[0]!;
    const textBlock = page.blocks.find((b) => b.type === "text")!;
    const patchResult = await store.aiEditCarouselBlock(0, textBlock.id, "更短更有冲击力");
    expect(patchResult.ok).toBe(true);
    const afterPatch = store.getState().carousel!.pages[0]!.blocks.find((b) => b.id === textBlock.id);
    expect(afterPatch && afterPatch.type === "text" ? afterPatch.text : "").toBe("更短的标题");
    expect(afterPatch && afterPatch.type === "text" ? afterPatch.fontSize : 0).toBe(88);
    mode = "page";
    const pageResult = await store.aiEditCarouselPage(0, "整体配色更高级并重排");
    expect(pageResult.ok).toBe(true);
    const afterPage = store.getState().carousel!.pages[0]!;
    expect(afterPage.background).toBe("#f4efe6");
    expect(afterPage.blocks).toHaveLength(2);
    expect(afterPage.blocks[0]).toMatchObject({ type: "text", text: "重排后的标题" });
    const newImg = afterPage.blocks.find((b) => b.type === "image");
    expect(newImg && newImg.type === "image" ? newImg.src : "").toContain("https://cdn.example/");
    expect(fake.state.completeRequests.some((r) => r.prompt.includes("用户修改要求：整体配色更高级并重排"))).toBe(true);
  });

  it("inserts a real generated image block when AI is asked to add an image locally", async () => {
    const fake = createFakeDeps();
    const store = new WorkbenchStore(fake.deps);
    store.setTemplateCatalog([]);
    await store.load();
    store.loadDemo();
    await store.createCarouselFromTemplate({ id: "x", platform: "generic", name: "测试", summary: "", useWhen: "", instructions: "", output: "", previews: [], goals: [] }, false);
    const doc = store.getState().carousel!;
    const textBlock = doc.pages[0]!.blocks.find((b) => b.type === "text")!;
    const before = fake.state.mediaJobs;
    const result = await store.aiEditCarouselBlock(0, textBlock.id, "帮我在这里插入一张图片");
    expect(result.ok).toBe(true);
    const after = store.getState().carousel!.pages[0]!.blocks;
    const inserted = after.filter((b) => b.type === "image").at(-1);
    expect(inserted && inserted.type === "image" ? inserted.src : "").toContain("https://cdn.example/");
    expect(fake.state.mediaJobs).toBe(before + 1);
  });

  it("shows the local placeholder immediately while the remote image is still loading", () => {
    const fake = createFakeDeps();
    const store = new WorkbenchStore(fake.deps);
    const { container } = render(
      <SmartImage store={store} src="https://example.com/remote-cover.jpg" fallbackSrc="/local-cover.jpg" alt="封面" />,
    );
    const img = container.querySelector("img")!;
    expect(img.getAttribute("src")).toBe("/local-cover.jpg");
    expect(img.getAttribute("data-placeholder")).toBe("true");
  });
});
