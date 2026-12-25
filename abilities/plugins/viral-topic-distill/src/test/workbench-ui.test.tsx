import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type React from "react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@vetta-org/plugin-sdk", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@vetta-org/plugin-sdk")>();
  return { ...actual, ModelPicker: () => <div data-testid="model-picker" /> };
});
import { ViralWorkbench } from "../features/workbench/components/viral-workbench";
import { WorkbenchStore } from "../features/workbench/services/store";
import { createFakeDeps } from "./fake-deps";

afterEach(cleanup);

async function setup() {
  const fake = createFakeDeps();
  const store = new WorkbenchStore(fake.deps);
  await store.load();
  const view = render(<ViralWorkbench store={store} />);
  return { store, fake, container: view.container };
}

describe("Viral Topic Workbench UI", () => {
  it("renders the topic workbench intro and loads the bundled sample", async () => {
    await setup();
    expect(screen.getByText("爆款选题")).toBeTruthy();
    expect(screen.getByText(/今天该做什么选题/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /看完整示例/ }));
    await waitFor(() => expect(screen.getByText("示例：AI 视频赛道")).toBeTruthy());
    expect(screen.getByText("示例数据")).toBeTruthy();
    expect(screen.getByRole("tab", { name: /选题 10/ })).toBeTruthy();
  });

  it("switches to the community template library and searches templates", async () => {
    const { store } = await setup();
    store.loadDemo();
    await userEvent.click(await screen.findByRole("tab", { name: /模板库/ }));
    expect(screen.getByText(/个模板 · 来自社区模板库/)).toBeTruthy();
    const input = screen.getByLabelText("搜索模板");
    await userEvent.type(input, "对比");
    await waitFor(() => expect(screen.getAllByText(/比较 · 同口径并列/).length).toBeGreaterThan(0));
    await userEvent.click(screen.getAllByRole("button", { name: /用这个模板/ })[0]!);
    expect(screen.getByRole("tab", { name: "复刻" }).getAttribute("aria-selected")).toBe("true");
  });

  it("home button resets data, favorites panel and open overlays", async () => {
    const { store } = await setup();
    store.loadDemo();
    store.setFavoritesOpen(true);
    await userEvent.click(screen.getByRole("button", { name: /历史记录/ }));
    expect(await screen.findByRole("dialog", { name: "历史记录" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /首页/ }));
    expect(store.getState().topics).toHaveLength(0);
    expect(store.getState().demo).toBe(false);
    expect(store.getState().activeTab).toBe("T");
    expect(store.getState().favoritesOpen).toBe(false);
    expect(screen.queryByRole("dialog", { name: "历史记录" })).toBeNull();
    expect(screen.getByText("今天该做什么选题？")).toBeTruthy();
  });

  it("opens favorites from the topbar even on an empty workbench", async () => {
    await setup();
    await userEvent.click(screen.getByRole("button", { name: /收藏/ }));
    expect(await screen.findByText(/我的选题收藏/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /使用教程/ })).toBeTruthy();
  });

  it("renders the tutorial dialog in a scoped body portal so host chrome cannot mix into it", async () => {
    const { container } = await setup();
    await userEvent.click(screen.getByRole("button", { name: /使用教程/ }));
    const dialog = await screen.findByRole("dialog", { name: "使用教程" });
    expect(container.contains(dialog)).toBe(false);
    expect(document.body.contains(dialog)).toBe(true);
    const scopeRoot = dialog.closest("[data-vetta-plugin-root]");
    expect(scopeRoot).toBeTruthy();
    expect(scopeRoot?.querySelector(".vt-root")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "关闭使用教程" }));
  });

  it("opens the full template guide in a modal dialog instead of inline", async () => {
    const { store } = await setup();
    store.loadDemo();
    await userEvent.click(await screen.findByRole("tab", { name: /模板库/ }));
    const guideButtons = await screen.findAllByRole("button", { name: "查看完整模板规范" });
    await userEvent.click(guideButtons[0]!);
    const dialog = await screen.findByRole("dialog", { name: /模板规范/ });
    expect(dialog.querySelector("pre")?.textContent?.length).toBeGreaterThan(20);
    await userEvent.click(screen.getByRole("button", { name: "关闭模板规范" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /模板规范/ })).toBeNull());
  });

  it("loads the demo from the sidebar button and shows toast feedback", async () => {
    const { store } = await setup();
    await userEvent.click(screen.getByRole("button", { name: "更多操作" }));
    await userEvent.click(screen.getByRole("button", { name: /看示例数据/ }));
    await waitFor(() => expect(store.getState().demo).toBe(true));
    expect(store.getState().topics).toHaveLength(10);
  });

  it("selects the whole page when blank canvas is clicked and shows page AI editor", async () => {
    const { store } = await setup();
    store.loadDemo();
    await store.createCarouselFromTopic(0, false);
    const page = await waitFor(() => {
      const el = document.querySelector("[data-carousel-page]");
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    fireEvent.pointerDown(page);
    await waitFor(() => expect(screen.getByText(/已选中整页/)).toBeTruthy());
    expect(screen.getByText(/整页 · 第 1 页/)).toBeTruthy();
    expect(page.parentElement?.className).toContain("vt-page-selected");
    expect(page.parentElement?.getAttribute("data-selected")).toBe("true");
    expect(screen.getByRole("button", { name: "底部快捷新增页面" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "复制当前页" })).toHaveLength(1);
    const more = screen.getByRole("button", { name: "更多页面操作" });
    await userEvent.click(more);
    expect(screen.getByRole("menuitem", { name: "删除当前页" })).toBeTruthy();
  });

  it("shows the quick toolbar with eight resize handles and live edits when a text block is selected", async () => {
    const { store } = await setup();
    store.loadDemo();
    await store.createCarouselFromTopic(0, false);
    const block = await waitFor(() => {
      const el = Array.from(document.querySelectorAll<HTMLElement>("[data-block-id]")).find((node) => node.style.fontSize !== "");
      expect(el).toBeTruthy();
      return el!;
    });
    fireEvent.pointerDown(block, { clientX: 10, clientY: 10 });
    fireEvent.pointerUp(block);
    const toolbar = await screen.findByRole("toolbar", { name: "选中元素快捷操作" });
    expect(toolbar).toBeTruthy();
    expect(block.querySelectorAll("[data-resize-dir]")).toHaveLength(8);
    const sizeBefore = block.style.fontSize;
    fireEvent.click(within(toolbar).getByRole("button", { name: "增大字号" }));
    await waitFor(() => expect(block.style.fontSize).not.toBe(sizeBefore));
    expect(screen.queryByText(/正在修改整页/)).toBeNull();
    const weightBefore = block.style.fontWeight;
    fireEvent.click(within(toolbar).getByRole("button", { name: "加粗" }));
    await waitFor(() => expect(block.style.fontWeight).not.toBe(weightBefore));
  });

  it("toggles a read-only reference pane when the carousel carries parsed post images", async () => {
    const { store } = await setup();
    store.loadDemo();
    await store.createCarousel({
      title: "参考对比测试",
      ratio: "3:4",
      useAi: false,
      post: { url: "https://example.com/p/1", platform: "小红书", kind: "images", images: [{ url: "https://example.com/a.jpg" }, { url: "https://example.com/b.jpg" }] },
    });
    await waitFor(() => expect(document.querySelector("[data-carousel-page]")).toBeTruthy());
    const toggle = screen.getByRole("button", { name: /对比参考/ });
    fireEvent.click(toggle);
    const pane = await screen.findByRole("complementary", { name: "参考图对比" });
    expect(pane.textContent).toContain("参考图 · 第 1/2 张 · 只读");
    expect(pane.querySelector("img")?.getAttribute("src")).toBe("https://example.com/a.jpg");
    fireEvent.click(screen.getByRole("button", { name: /关闭对比/ }));
    await waitFor(() => expect(screen.queryByRole("complementary", { name: "参考图对比" })).toBeNull());
  });

  it("enters interactive crop mode on an image block and exposes style shortcuts in the inspector", async () => {
    const { store } = await setup();
    store.loadDemo();
    await store.createCarouselFromTopic(0, false);
    const imageBlock = await waitFor(() => {
      const el = Array.from(document.querySelectorAll<HTMLElement>("[data-block-id]")).find((node) => node.querySelector("img") !== null);
      expect(el).toBeTruthy();
      return el!;
    });
    fireEvent.pointerDown(imageBlock, { clientX: 20, clientY: 20 });
    fireEvent.pointerUp(imageBlock);
    await userEvent.click(screen.getByRole("tab", { name: "图片" }));
    fireEvent.click(await screen.findByRole("button", { name: /裁剪对齐/ }));
    const layer = await waitFor(() => {
      const el = document.querySelector<HTMLElement>("[data-crop-layer]");
      expect(el).toBeTruthy();
      return el!;
    });
    fireEvent.pointerDown(layer, { clientX: 100, clientY: 100, button: 0, pointerId: 1 });
    fireEvent.pointerMove(layer, { clientX: 140, clientY: 120, pointerId: 1 });
    fireEvent.pointerUp(layer, { pointerId: 1 });
    await waitFor(() => expect(document.querySelector<HTMLElement>(".vt-quick-toolbar")).toBeTruthy());
    fireEvent.click(within(screen.getByRole("toolbar", { name: "裁剪对齐" })).getByRole("button", { name: "完成裁剪" }));
    await waitFor(() => expect(document.querySelector("[data-crop-layer]")).toBeNull());
  });

  it("renders the latest delivery folder card in the remake panel", async () => {
    const { store } = await setup();
    store.recordDelivery({ dir: "/tmp/ws/viral-topic-distill-delivery/demo", files: ["01-form.json", "remake-plan.md"] });
    store.setActiveTab("R");
    expect(await screen.findByText("最近交付文件")).toBeTruthy();
    expect(screen.getByText("2 个文件")).toBeTruthy();
    expect(screen.getByText("/tmp/ws/viral-topic-distill-delivery/demo")).toBeTruthy();
    expect(screen.getByText("remake-plan.md")).toBeTruthy();
  });

  it("exposes compact zoom and page quick controls in the bottom status bar", async () => {
    const { store } = await setup();
    store.loadDemo();
    await store.createCarouselFromTopic(0, false);
    await waitFor(() => expect(document.querySelector("[data-carousel-page]")).toBeTruthy());
    expect(screen.getByText("已自动保存")).toBeTruthy();
    expect(screen.getByRole("button", { name: "缩小画布" })).toBeTruthy();
    const before = screen.getByRole("button", { name: /当前缩放/ }).textContent;
    fireEvent.click(screen.getByRole("button", { name: "放大画布" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /当前缩放/ }).textContent).not.toBe(before));
    expect(screen.getByRole("button", { name: "适应窗口" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "底部快捷下一页" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "适应画布" })).toBeNull();
  });

  it("uses a compact AI composer with presets, Tab fill, and send/cancel toggle", async () => {
    const { store } = await setup();
    store.loadDemo();
    await store.createCarouselFromTopic(0, false);
    const page = await waitFor(() => {
      const el = document.querySelector("[data-carousel-page]");
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    fireEvent.pointerDown(page);
    const input = await screen.findByLabelText("AI 修改说明") as HTMLTextAreaElement;
    expect(input.placeholder).toBe("描述想怎么重排这一页…");
    expect(screen.queryByText(/Tab 填入推荐/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "预设提示词" }));
    const listbox = await screen.findByRole("listbox", { name: "推荐指令" });
    expect(listbox.textContent).toContain("重排本页布局");
    fireEvent.click(within(listbox).getByRole("option", { name: /重排本页布局/ }));
    await waitFor(() => expect(input.value).toBe("重排本页布局"));
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.keyDown(input, { key: "Tab" });
    await waitFor(() => expect(input.value.length).toBeGreaterThan(0));
    let resolveEdit: (value: { ok: boolean }) => void = () => {};
    const spy = vi.spyOn(store, "aiEditCarouselPage").mockImplementation(() => new Promise((resolve) => { resolveEdit = resolve; }));
    fireEvent.click(screen.getByRole("button", { name: "发送给宿主 AI" }));
    const cancel = await screen.findByRole("button", { name: "取消生成" });
    expect(screen.getByText(/宿主 AI 正在修改本页/)).toBeTruthy();
    expect(screen.getByText(/已用时/)).toBeTruthy();
    fireEvent.click(cancel);
    await waitFor(() => expect(screen.getByRole("button", { name: "发送给宿主 AI" })).toBeTruthy());
    await waitFor(() => expect(screen.queryByText(/宿主 AI 正在修改本页/)).toBeNull());
    resolveEdit({ ok: true });
    spy.mockRestore();
  });

  it("opens a canvas tutorial dialog from the top bar and auto-titles generic docs", async () => {
    const { store } = await setup();
    store.loadDemo();
    await store.createCarousel({
      title: "图文",
      topic: { t: "兵马俑历史", why: "示例依据", fmt: "图文" },
      ratio: "3:4",
      useAi: false,
    });
    await waitFor(() => expect(document.querySelector("[data-carousel-page]")).toBeTruthy());
    const titleInput = screen.getByLabelText("图文画布标题") as HTMLInputElement;
    await waitFor(() => expect(titleInput.value).not.toBe("图文"));
    expect(titleInput.value.length).toBeGreaterThan(0);
    expect(titleInput.placeholder).toContain("自动生成标题");
    expect(screen.queryByText(/页 · 3:4 · 自动保存/)).toBeNull();
    expect(screen.getByText("已自动保存")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "画布使用教程" }));
    const dialog = await screen.findByRole("dialog", { name: "画布使用教程" });
    expect(dialog.textContent).toContain("画布使用教程与快捷指引");
    expect(dialog.textContent).toContain("快捷键");
    fireEvent.click(within(dialog).getByRole("button", { name: "关闭教程" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "画布使用教程" })).toBeNull());
  });

  it("shows the floating quick toolbar when text is selected during inline editing", async () => {
    const { store } = await setup();
    store.loadDemo();
    await store.createCarouselFromTopic(0, false);
    const textBlock = await waitFor(() => {
      const el = Array.from(document.querySelectorAll<HTMLElement>("[data-block-id]")).find((node) => node.style.fontSize !== "");
      expect(el).toBeTruthy();
      return el!;
    });
    fireEvent.pointerDown(textBlock, { clientX: 10, clientY: 10 });
    fireEvent.pointerUp(textBlock);
    expect(screen.queryByRole("toolbar", { name: "选中元素快捷操作" })).toBeTruthy();
    fireEvent.keyDown(window, { key: "Enter" });
    const editor = await screen.findByLabelText("编辑文字") as HTMLTextAreaElement;
    expect(screen.queryByRole("toolbar", { name: "选中元素快捷操作" })).toBeNull();
    editor.setSelectionRange(0, 3);
    fireEvent.select(editor);
    await waitFor(() => expect(screen.getByRole("toolbar", { name: "选中元素快捷操作" })).toBeTruthy());
    expect(screen.getByRole("button", { name: "编辑文字" })).toBeTruthy();
  });

  it("highlights all search-result metric cards and includes a generated topics metric", async () => {
    const { store } = await setup();
    store.loadDemo();
    await store.generateTopics();
    await waitFor(() => expect(document.querySelectorAll(".vt-kpi").length).toBeGreaterThanOrEqual(5));
    const cards = Array.from(document.querySelectorAll<HTMLElement>(".vt-kpi"));
    expect(cards.length).toBeGreaterThanOrEqual(5);
    const topicsCard = cards.find((card) => card.textContent?.includes("搜集到的选题"));
    expect(topicsCard).toBeTruthy();
    expect(topicsCard!.textContent).toContain(String(store.getState().topics.length));
    for (const card of cards) {
      expect(card.className).toContain("vt-accent-soft");
    }
  });

  it("lays out a single viral material card full width and expands multiple cards adaptively", async () => {
    const { store } = await setup();
    store.loadDemo();
    await userEvent.click(await screen.findByRole("tab", { name: /爆款素材/ }));
    const previewButtons = await screen.findAllByRole("button", { name: /^预览：/ });
    expect(previewButtons.length).toBeGreaterThan(0);
    const grid = previewButtons[0]!.closest(".grid") as HTMLElement;
    expect(grid).toBeTruthy();
    if (previewButtons.length === 1) expect(grid.className).toContain("grid-cols-1");
    else expect(grid.className).toContain("auto-fit");
  });

  it("stays on the workbench when collapsing favorites without current work", async () => {
    const { store } = await setup();
    act(() => store.setFavoritesOpen(true));
    expect(await screen.findByText(/我的选题收藏/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "收起" }));
    await waitFor(() => expect(screen.queryByText(/我的选题收藏/)).toBeNull());
    expect(screen.queryByText(/今天该做什么选题/)).toBeNull();
    expect(screen.getByText(/搜集完数据后/)).toBeTruthy();
  });

  it("places the history close button at the far right and supports template import UI", async () => {
    const { store } = await setup();
    act(() => store.setFavoritesOpen(true));
    expect(await screen.findByText(/我的选题收藏/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "历史记录" }));
    const dialog = await screen.findByRole("dialog", { name: "历史记录" });
    const buttons = within(dialog).getAllByRole("button");
    const exportIndex = buttons.findIndex((b) => b.textContent?.includes("导出备份"));
    const closeIndex = buttons.findIndex((b) => b.getAttribute("aria-label") === "关闭历史记录");
    expect(exportIndex).toBeGreaterThan(-1);
    expect(closeIndex).toBeGreaterThan(exportIndex);
    fireEvent.click(within(dialog).getByRole("button", { name: "关闭历史记录" }));
    store.setActiveTab("L");
    expect(await screen.findByText("导入模板")).toBeTruthy();
    expect(screen.getByRole("button", { name: /导出我的模板/ })).toBeTruthy();
  });

  it("expands minimized generation progress from the bottom status bar and auto-sizes the title input", async () => {
    const { store } = await setup();
    store.loadDemo();
    await store.createCarouselFromTopic(0, false);
    await waitFor(() => expect(document.querySelector("[data-carousel-page]")).toBeTruthy());
    const titleInput = screen.getByLabelText("图文画布标题") as HTMLInputElement;
    const beforeWidth = Number.parseFloat(titleInput.style.width);
    fireEvent.change(titleInput, { target: { value: "这是一个非常非常长的自动适配标题用于验证输入框宽度随文字增长" } });
    await waitFor(() => expect(Number.parseFloat(titleInput.style.width)).toBeGreaterThan(beforeWidth));

    act(() => { (store as unknown as { set: (patch: Record<string, unknown>) => void }).set({ carouselBusy: "plan", carouselPlanStartedAt: Date.now() }); });
    expect(await screen.findByRole("button", { name: "最小化生成进度" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "最小化生成进度" }));
    expect(await screen.findByText(/生成中 45%/)).toBeTruthy();
    const footerProgress = screen.getByRole("button", { name: "底部展开生成进度" });
    expect(footerProgress.textContent).toContain("点击展开");
    fireEvent.click(footerProgress);
    expect(await screen.findByRole("button", { name: "最小化生成进度" })).toBeTruthy();
  });

  it("shows the real remake history count next to the remake tab when records exist", async () => {
    const { store } = await setup();
    store.loadDemo();
    act(() => {
      (store as unknown as { set: (patch: Record<string, unknown>) => void }).set({
        remakeHistory: [{ id: "r1", ts: Date.now(), url: "", platform: "抖音", brief: "旧记录", targetPlatform: "同原平台", language: "中文", sound: "先问我" }],
      });
    });
    const tab = await screen.findByRole("tab", { name: "复刻 1" });
    expect(tab.textContent?.replace(/\s+/g, "")).toBe("复刻1");
  });

  it("lays out a single remake result full width and multiple results as an adaptive grid", async () => {
    const { store } = await setup();
    store.loadDemo();
    act(() => {
      store.updateRemake({
        plan: { analysis: {}, keep: [], swap: [], instruction: "", shots: [{ no: 1, seconds: 3, visualPrompt: "a" }] },
        assets: [{ kind: "video", url: "https://cdn.example/a.mp4", prompt: "镜头一" }],
      });
      store.setActiveTab("R");
    });
    const grid = await waitFor(() => {
      const el = document.querySelector("[data-remake-assets]");
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    expect(grid.className).toContain("grid-cols-1");
    expect(grid.firstElementChild?.className).toContain("flex-col");
    expect(grid.querySelector("video")?.className).toContain("object-contain");
    expect(screen.getAllByRole("link", { name: "下载" }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: /打开 \/ 下载/ })).toBeNull();
    act(() => {
      store.updateRemake({
        assets: [
          { kind: "video", url: "https://cdn.example/a.mp4", prompt: "镜头一" },
          { kind: "image", url: "https://cdn.example/b.png", prompt: "镜头二" },
        ],
      });
    });
    await waitFor(() => expect(document.querySelector("[data-remake-assets]")?.className).toContain("auto-fit"));
  });

  it("clears the template generating state after cancelBatch", async () => {
    const fake = createFakeDeps({ complete: () => new Promise<string>(() => {}) });
    const store = new WorkbenchStore(fake.deps);
    await store.load();
    render(<ViralWorkbench store={store} />);
    store.loadDemo();
    await userEvent.click(await screen.findByRole("tab", { name: /模板库/ }));
    const generateButtons = await screen.findAllByRole("button", { name: /插件内生成可编辑图文/ });
    fireEvent.click(generateButtons[0]!);
    await waitFor(() => expect(screen.getAllByRole("button", { name: /正在插件内生成并打开图文画布/ }).length).toBeGreaterThan(0));
    act(() => store.cancelBatch());
    await waitFor(() => expect(screen.queryAllByRole("button", { name: /正在插件内生成并打开图文画布/ })).toHaveLength(0));
    expect(store.getState().carouselBusy).toBeNull();
  });

  it("renders legacy remake plans whose analysis fields are strings instead of arrays", async () => {
    const { store } = await setup();
    store.loadDemo();
    act(() => {
      store.updateRemake({
        plan: {
          analysis: { firstImpression: "第一印象", hook: "钩子", unique: "单条独有内容", reusable: "可以照搬的方法", structure: "结构" },
          keep: "保留项A；保留项B",
          swap: "替换项A",
          shots: [{ no: 1, seconds: 3, visualPrompt: "镜头" }],
          instruction: "指令",
        } as never,
      });
      store.setActiveTab("R");
    });
    expect(await screen.findByText(/单条独有内容/)).toBeTruthy();
    expect(screen.getByText(/可以照搬的方法/)).toBeTruthy();
    expect(screen.getByText("保留项A")).toBeTruthy();
    expect(screen.getByText("保留项B")).toBeTruthy();
  });

  it("opens the tutorial dialog and renders text/image/video model fields as unified cards with inline refresh", async () => {
    await setup();
    await userEvent.click(screen.getByRole("button", { name: /使用教程/ }));
    expect(await screen.findByRole("dialog", { name: "使用教程" })).toBeTruthy();
    expect(screen.getByText(/使用教程与完整创作流程/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "关闭使用教程" }));
    await userEvent.click(screen.getByRole("button", { name: /模型/ }));
    const modelDialog = await screen.findByRole("dialog", { name: "宿主模型设置" });
    expect(modelDialog.querySelectorAll(".vt-model-row").length).toBe(3);
    expect(screen.getByRole("button", { name: "重新获取宿主模型" })).toBeTruthy();
    expect(modelDialog.textContent).toContain("图片模型");
    expect(modelDialog.textContent).toContain("视频模型");
  });

  it("opens the image/video model list in a portal with the same option-list style", async () => {
    await setup();
    await userEvent.click(screen.getByRole("button", { name: /模型/ }));
    const dialog = await screen.findByRole("dialog", { name: "宿主模型设置" });
    expect(dialog).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "图片模型" }));
    const listbox = await screen.findByRole("listbox", { name: "图片模型" });
    expect(listbox).toBeTruthy();
    expect(listbox.closest("[data-vetta-plugin-root]")).toBeTruthy();
    await userEvent.keyboard("{Escape}");
  });

  it("opens the remake pane and validates an empty link", async () => {
    const { store } = await setup();
    store.setActiveTab("R");
    await userEvent.click(await screen.findByRole("button", { name: "解析原帖" }));
    await waitFor(() => expect(screen.getByText(/粘贴一条帖子链接或分享文案/)).toBeTruthy());
  });

  it("renders each remake shot on its own card surface with wrapped fields", async () => {
    const { store } = await setup();
    store.updateRemake({
      url: "https://v.douyin.com/test",
      plan: {
        analysis: {},
        keep: [],
        swap: [],
        instruction: "",
        shots: [
          {
            no: 5,
            seconds: 3,
            visualPrompt: "竖版结尾互动卡片，夜晚台灯下的桌面",
            camera: "静态中近景，居中构图",
            dialogue: "无对白（图文默认无对白；如需口播请填写）",
            subtitle: "今天，有什么瞬间让你觉得还不错？",
            sound: "静音 / 纯配乐 / 旁白",
            motion: "push-in",
          },
        ],
      },
    });
    store.setActiveTab("R");
    const dialogue = await screen.findByLabelText("台词");
    const subtitle = screen.getByLabelText("字幕");
    expect(dialogue.tagName).toBe("TEXTAREA");
    expect(subtitle.tagName).toBe("TEXTAREA");
    expect(screen.getByLabelText("镜头运动").tagName).toBe("SELECT");
    const seconds = screen.getByLabelText("第 5 镜秒数（秒）");
    const card = seconds.closest("div.bg-card");
    expect(card).toBeTruthy();
    expect(card?.className).not.toContain("bg-[var(--vt-inset)]");
    expect(card?.querySelector(".vt-field")).toBeTruthy();
    const remove = screen.getByRole("button", { name: "删除此镜" });
    expect(remove.className).toContain("text-red-600");
  });
});
