import { describe, expect, it } from "vitest";
import { WorkbenchStore } from "../features/workbench/services/store";
import { createFakeDeps } from "./fake-deps";
import { ALL_TEMPLATES } from "../reference/template-index";

describe("carousel project library", () => {
  it("persists multiple carousels, reopens and deletes them", async () => {
    const fake = createFakeDeps();
    const store = new WorkbenchStore(fake.deps);
    store.setTemplateCatalog(ALL_TEMPLATES);
    await store.load();
    await store.createCarouselFromTemplate(ALL_TEMPLATES.find((t) => t.id === "comparison")!, false);
    const first = store.getState().carousel!;
    await store.saveCarousel({ ...first, title: "项目一" });
    await store.createCarouselFromTemplate(ALL_TEMPLATES.find((t) => t.id === "step-guide")!, false);
    const second = store.getState().carousel!;
    await store.saveCarousel({ ...second, title: "项目二" });
    expect(store.getState().carouselLibrary.map((d) => d.title)).toEqual(["项目二", "项目一"]);
    // 模拟重启：新的 store 从同一 storage 读回项目库
    const reloaded = new WorkbenchStore(fake.deps);
    await reloaded.load();
    expect(reloaded.getState().carouselLibrary.map((d) => d.title)).toEqual(["项目二", "项目一"]);
    reloaded.openCarouselById(first.id);
    expect(reloaded.getState().carousel?.title).toBe("项目一");
    await reloaded.deleteCarouselFromLibrary(first.id);
    expect(reloaded.getState().carouselLibrary.map((d) => d.title)).toEqual(["项目二"]);
  });
});
