import { describe, expect, it } from "vitest";
import { buildCapCutDraft, buildHtmlExport, buildPdfFromJpegs, buildSrt, buildStoryboardMarkdown, buildSvgExport, buildZip, timelineJson } from "../features/workbench/services/exporter";
import {
  RATIO_SIZES,
  carouselFromPages,
  carouselPlanFromRemake,
  carouselPlanFromTopic,
  parseCarouselPlan,
  ratioFromPlatform,
} from "../domain/carousel";
import type { TemplateEntry } from "../domain/types";

const TEMPLATE: TemplateEntry = {
  id: "step-guide",
  platform: "generic",
  name: "步骤 · 有序操作与完成检查",
  summary: "有序步骤",
  useWhen: "教程",
  instructions: "按步骤",
  output: "图文",
  previews: [],
  goals: ["步骤", "教程"],
};

describe("carousel editor model", () => {
  it("builds editable pages with positions, palette and image placeholders from a plan", () => {
    const doc = carouselFromPages(
      [
        { heading: "封面标题", body: "副标题", imagePrompt: "cover visual" },
        { heading: "三个步骤", bullets: ["第一步", "第二步", "第三步"], layout: "steps" },
      ],
      { title: "测试图文", ratio: "3:4", template: TEMPLATE },
    );
    expect(doc.width).toBe(RATIO_SIZES["3:4"].width);
    expect(doc.height).toBe(RATIO_SIZES["3:4"].height);
    expect(doc.pages).toHaveLength(2);
    expect(doc.pages[0]!.blocks.some((b) => b.type === "text" && b.text === "封面标题")).toBe(true);
    expect(doc.pages[0]!.blocks.some((b) => b.type === "image")).toBe(true);
    const stepPage = doc.pages[1]!.blocks;
    expect(stepPage.some((b) => b.type === "text" && b.text === "1")).toBe(true);
    expect(stepPage.some((b) => b.type === "text" && b.text === "第二步")).toBe(true);
  });

  it("supports magazine/news/photo layouts and image crop focus in HTML export", () => {
    const doc = carouselFromPages(
      [
        { heading: "杂志封面", body: "导语", layout: "magazine", imagePrompt: "mag" },
        { heading: "每日简报", bullets: ["要闻一", "要闻二"], layout: "news", imagePrompt: "news" },
        { heading: "生活记录", body: "一段日常", layout: "photo", imagePrompt: "photo" },
      ],
      { title: "多版式", ratio: "3:4" },
    );
    expect(doc.pages).toHaveLength(3);
    expect(doc.pages[0]!.blocks.some((b) => b.type === "text" && b.text?.includes("ISSUE 01"))).toBe(true);
    expect(doc.pages[1]!.blocks.some((b) => b.type === "text" && b.text?.includes("DAILY BRIEF"))).toBe(true);
    const img = doc.pages[2]!.blocks.find((b) => b.type === "image");
    if (img && img.type === "image") {
      img.src = "https://cdn/x.png";
      img.focalX = 0.25;
      img.focalY = 0.75;
      img.zoom = 1.6;
    }
    const html = buildHtmlExport(doc);
    expect(html).toContain("object-position:25% 75%");
    expect(html).toContain("scale(1.6)");
  });

  it("parses AI carousel JSON and falls back cleanly", () => {
    const plan = parseCarouselPlan('{"title":"图文","pages":[{"heading":"页一","body":"正文","layout":"list"}]}');
    expect(plan?.pages[0]?.heading).toBe("页一");
    expect(plan?.pages[0]?.layout).toBe("list");
    expect(parseCarouselPlan("not json")).toBeNull();
  });

  it("builds fallback plans from topics and remake plans", () => {
    const pages = carouselPlanFromTopic({ t: "选题 A", why: "YouTube 100万播放", fmt: "图文" });
    expect(pages[0]!.heading).toBe("选题 A");
    expect(pages.some((p) => p.layout === "steps")).toBe(true);
    const remake = carouselPlanFromRemake(
      {
        analysis: { hook: "问题开场" },
        keep: ["节奏"],
        swap: ["人物"],
        shots: [{ no: 1, seconds: 3, visualPrompt: "teacup", dialogue: "你好" }],
        instruction: "x",
        title: "茶庄",
      },
      "茶庄",
    );
    expect(remake.some((p) => p.heading === "你好")).toBe(true);
    expect(ratioFromPlatform("小红书图文")).toBe("3:4");
    expect(ratioFromPlatform("TikTok")).toBe("9:16");
  });

  it("exports static HTML with every page and editable content", () => {
    const doc = carouselFromPages([{ heading: "标题 A", body: "正文 <b>" }, { heading: "第二页" }], { title: "导出" });
    const html = buildHtmlExport(doc);
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("标题 A");
    expect(html).toContain("&lt;b&gt;");
    expect((html.match(/class="vt-page"/g) ?? []).length).toBe(2);
  });

  it("exports SVG and keeps image filters in HTML", () => {
    const doc = carouselFromPages([{ heading: "滤镜页" }], { title: "SVG" });
    const img = doc.pages[0]!.blocks.find((b) => b.type === "image");
    if (img && img.type === "image") {
      img.src = "https://cdn/x.png";
      img.filter = "grayscale(1)";
    }
    expect(buildHtmlExport(doc)).toContain("filter:grayscale(1)");
    const svg = buildSvgExport(doc);
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("foreignObject");
    expect(svg).toContain("滤镜页");
  });

  it("builds a valid store-only ZIP and a JPEG-page PDF", () => {
    const zip = buildZip([{ name: "a.txt", data: "hello" }, { name: "dir/b.json", data: "{\"ok\":true}" }]);
    expect(zip[0]).toBe(0x50);
    expect(zip[1]).toBe(0x4b);
    expect(zip.length).toBeGreaterThan(60);
    const pdf = buildPdfFromJpegs([{ data: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), width: 1080, height: 1440 }]);
    const head = new TextDecoder("latin1").decode(pdf.slice(0, 8));
    const tail = new TextDecoder("latin1").decode(pdf.slice(-20));
    expect(head.startsWith("%PDF-1.4")).toBe(true);
    expect(tail).toContain("%%EOF");
    expect(new TextDecoder("latin1").decode(pdf)).toContain("/Count 1");
  });

  it("builds a CapCut/Jianying-style draft with materials, tracks and optional audio", () => {
    const plan = {
      analysis: {},
      keep: [],
      swap: [],
      shots: [{ no: 1, seconds: 3, visualPrompt: "teacup", subtitle: "字幕一" }],
      instruction: "",
      title: "茶庄",
    };
    const draft = JSON.parse(
      buildCapCutDraft(plan, "茶庄", [{ kind: "image", url: "https://cdn/x.png", prompt: "teacup", shot: 1 }], {
        voiceover: { name: "v.mp3", dataUrl: "data:audio/mpeg;base64,AA" },
        music: { name: "m.mp3", dataUrl: "data:audio/mpeg;base64,BB" },
        musicVolume: 0.3,
      }),
    );
    expect(draft.platform).toBe("jianying-capcut-draft");
    expect(draft.duration).toBe(3_000_000);
    expect(draft.materials.videos).toHaveLength(1);
    expect(draft.materials.texts[0]).toMatchObject({ content: "字幕一" });
    expect(draft.tracks).toHaveLength(3);
    expect(draft.tracks[2].segments).toHaveLength(2);
  });

  it("builds subtitles, storyboard markdown and timeline JSON from shots", () => {
    const plan = {
      analysis: {},
      keep: [],
      swap: [],
      shots: [
        { no: 1, seconds: 3, visualPrompt: "teacup", camera: "close", dialogue: "第一句", subtitle: "第一句字幕" },
        { no: 2, seconds: 4, visualPrompt: "street", dialogue: "第二句" },
      ],
      instruction: "long instruction",
      title: "茶庄",
    };
    const srt = buildSrt(plan.shots);
    expect(srt).toContain("00:00:00,000 --> 00:00:03,000");
    expect(srt).toContain("00:00:03,000 --> 00:00:07,000");
    expect(buildStoryboardMarkdown(plan, "茶庄")).toContain("| 1 | 3 | teacup |");
    const tl = JSON.parse(timelineJson(plan, "茶庄", [{ kind: "image", url: "https://cdn/x.png", prompt: "teacup", shot: 1 }]));
    expect(tl.duration).toBe(7);
    expect(tl.clips[0].asset.url).toBe("https://cdn/x.png");
  });
});

describe("ratio change layout adaptation", () => {
  it("scales and centers every block inside the new canvas without clipping", async () => {
    const { resizeCarouselDoc, RATIO_SIZES, emptyPage, textBlock, imageBlock } = await import("../domain/carousel");
    const size = RATIO_SIZES["3:4"];
    const doc = {
      id: "doc-1",
      title: "t",
      ratio: "3:4" as const,
      width: size.width,
      height: size.height,
      updatedAt: 1,
      pages: [{
        ...emptyPage("#000000"),
        blocks: [
          textBlock({ text: "标题", x: 80, y: 1100, width: 900, height: 240, fontSize: 72, fontWeight: 800, align: "left", color: "#fff" }),
          imageBlock({ x: 80, y: 200, width: 920, height: 600, fit: "cover" }),
        ],
      }],
    };
    const next = resizeCarouselDoc(doc, "16:9");
    expect(next.width).toBe(1920);
    expect(next.height).toBe(1080);
    expect(next.ratio).toBe("16:9");
    for (const block of next.pages[0]!.blocks) {
      expect(block.x).toBeGreaterThanOrEqual(0);
      expect(block.y).toBeGreaterThanOrEqual(0);
      expect(block.x + block.width).toBeLessThanOrEqual(next.width);
      expect(block.y + block.height).toBeLessThanOrEqual(next.height);
    }
    const text = next.pages[0]!.blocks.find((b) => b.type === "text")!;
    expect(text.type === "text" ? text.fontSize : 0).toBeLessThan(72);
    expect(next.pages[0]!.blocks[0]!.y).toBeGreaterThan(doc.pages[0]!.blocks[1]!.y * 0.5);
  });
});
