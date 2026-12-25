import { describe, expect, it } from "vitest";
import { parseBrowserText } from "../features/workbench/services/collectors";
import { buildCapCutMeta, buildVoiceScript } from "../features/workbench/services/exporter";
import { buildConcatList } from "../features/workbench/services/ffmpeg-export";
import { WorkbenchStore } from "../features/workbench/services/store";
import { createFakeDeps } from "./fake-deps";
import { ALL_TEMPLATES } from "../reference/template-index";

describe("browser snapshot parser and extra exports", () => {
  it("extracts platform links from browser snapshot text", () => {
    const content = [
      '- link "AI 视频技巧" https://www.youtube.com/watch?v=abc123',
      '- link "另一条" https://www.youtube.com/watch?v=def456',
      '- link "重复" https://www.youtube.com/watch?v=abc123',
    ].join("\n");
    const items = parseBrowserText(content, "yt", "AI");
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ id: "abc123", url: "https://www.youtube.com/watch?v=abc123" });
    expect(items[0]?.title).toContain("AI 视频技巧");
  });

  it("writes voiceover script and CapCut meta", () => {
    const plan = {
      analysis: {},
      keep: [],
      swap: [],
      shots: [
        { no: 1, seconds: 3, visualPrompt: "a", dialogue: "第一句" },
        { no: 2, seconds: 4, visualPrompt: "b", subtitle: "第二句" },
      ],
      instruction: "",
      title: "测试",
    };
    const script = buildVoiceScript(plan, "测试");
    expect(script).toContain("0:00–0:03");
    expect(script).toContain("第一句");
    expect(script).toContain("第二句");
    const meta = JSON.parse(buildCapCutMeta("测试", 7_000_000));
    expect(meta.draft_name).toBe("测试");
    expect(meta.draft_timeline_duration).toBe(7_000_000);
  });

  it("builds an ffmpeg concat list and auto-times shots from dialogue length", async () => {
    const list = buildConcatList([{ file: "a.png", duration: 3 }, { file: "b.png", duration: 4 }]);
    expect(list).toBe("file 'a.png'\nduration 3.000\nfile 'b.png'\nduration 4.000\nfile 'b.png'\n");
    const fake = createFakeDeps();
    const store = new WorkbenchStore(fake.deps);
    store.setTemplateCatalog(ALL_TEMPLATES);
    await store.load();
    store.updateRemake({
      url: "https://v.douyin.com/x",
      brief: "",
      targetPlatform: "同原平台",
      language: "中文",
      sound: "先问我",
      templateId: "",
      post: { url: "https://v.douyin.com/x", platform: "抖音", kind: "video", images: [] },
      plan: {
        analysis: {},
        keep: [],
        swap: [],
        shots: [
          { no: 1, seconds: 3, visualPrompt: "a", dialogue: "这是一句比较长的台词，需要多拍几秒钟才能说完" },
          { no: 2, seconds: 3, visualPrompt: "b", dialogue: "短句" },
        ],
        instruction: "",
      },
    });
    store.autoTimeShots();
    const shots = store.getState().remake.plan?.shots ?? [];
    expect((shots[0]?.seconds ?? 0)).toBeGreaterThan(3);
    expect((shots[1]?.seconds ?? 0)).toBeLessThanOrEqual(3);
  });

  it("resolves remote images through the host network proxy and caches the result", async () => {
    const fake = createFakeDeps();
    let calls = 0;
    fake.deps.imageDataUrl = async (url) => {
      calls += 1;
      return `data:image/png;base64,${btoa(url)}`;
    };
    const store = new WorkbenchStore(fake.deps);
    const first = await store.resolveImage("https://i.ytimg.com/vi/abc/hqdefault.jpg");
    const second = await store.resolveImage("https://i.ytimg.com/vi/abc/hqdefault.jpg");
    expect(first).toContain("data:image/png;base64,");
    expect(second).toBe(first);
    expect(calls).toBe(1);
    await expect(store.resolveImage("data:image/png;base64,AAAA")).resolves.toBe("data:image/png;base64,AAAA");
  });

  it("tracks cover job progress and drains the persistent cover task queue", async () => {
    const fake = createFakeDeps();
    const store = new WorkbenchStore(fake.deps);
    store.setTemplateCatalog(ALL_TEMPLATES);
    await store.load();
    store.loadDemo();
    await store.generateCover(0, "9:16");
    expect(store.getState().covers[0]?.length).toBe(1);
    expect(store.getState().coverJobs[0]?.status).toBe("done");
    expect(store.getState().coverJobs[0]?.progress).toBe(1);
    await store.enqueueAllCovers();
    const started = Date.now();
    while (store.getState().queueRunning && Date.now() - started < 5000) {
      await new Promise((resolve) => setTimeout(resolve, 80));
    }
    const tasks = store.getState().taskQueue;
    expect(tasks.length).toBeGreaterThan(0);
    expect(tasks.every((task) => task.status === "done")).toBe(true);
    expect(fake.state.files["tasks.json"]).toContain('"kind":"cover"');
  });

  it("duplicates a carousel project in the library", async () => {
    const fake = createFakeDeps();
    const store = new WorkbenchStore(fake.deps);
    store.setTemplateCatalog(ALL_TEMPLATES);
    await store.load();
    await store.createCarouselFromTemplate(ALL_TEMPLATES.find((t) => t.id === "comparison")!, false);
    const original = store.getState().carousel!;
    await store.saveCarousel({ ...original, title: "原项目" });
    await store.duplicateCarousel(original.id);
    expect(store.getState().carouselLibrary.map((d) => d.title)).toEqual(["原项目 副本", "原项目"]);
    expect(store.getState().carousel?.id).not.toBe(original.id);
  });
});
