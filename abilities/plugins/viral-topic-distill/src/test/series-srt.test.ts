import { describe, expect, it } from "vitest";
import { applySrtToShots, buildCarouselChecklist, buildSeriesPlan, parseSrt } from "../features/workbench/services/exporter";
import { carouselFromPages } from "../domain/carousel";
import { WorkbenchStore } from "../features/workbench/services/store";
import { createFakeDeps, REMAKE_PLAN_JSON } from "./fake-deps";

describe("series plan, delivery checklist and SRT import", () => {
  it("exports a series plan with hook, per-page swipe reason and CTA", () => {
    const doc = carouselFromPages(
      [
        { heading: "封面钩子", body: "你能得到什么", layout: "cover", imagePrompt: "cover" },
        { heading: "第二页", body: "方法步骤", bullets: ["一", "二"], layout: "steps" },
        { heading: "收藏起来照着做", body: "下一步行动", layout: "closing" },
      ],
      { title: "测试系列", ratio: "3:4" },
    );
    const plan = JSON.parse(buildSeriesPlan(doc)) as { hook: string; pages: Array<{ swipeReason: string; hasImage: boolean }>; cta: string };
    expect(plan.hook).toContain("封面钩子");
    expect(plan.pages).toHaveLength(3);
    expect(plan.pages[0]?.swipeReason).toContain("第二页");
    expect(plan.pages[2]?.swipeReason).toContain("结尾");
    expect(plan.cta).toBe("收藏起来照着做");
    const checklist = buildCarouselChecklist(doc);
    expect(checklist).toContain("空文案页：无");
    expect(checklist).toContain("有提示词但尚未生成真实图片的页：#1");
    expect(checklist).toContain("已包含行动引导");
  });

  it("parses SRT cues and applies them to shots with durations", async () => {
    const srt = `1\n00:00:00,000 --> 00:00:02,500\n第一句字幕\n\n2\n00:00:02,500 --> 00:00:06,000\n第二句字幕 <i>重点</i>\n`;
    const cues = parseSrt(srt);
    expect(cues).toHaveLength(2);
    expect(cues[0]).toMatchObject({ start: 0, end: 2.5, text: "第一句字幕" });
    const { shots, count } = applySrtToShots({ analysis: {}, keep: [], swap: [], shots: [{ no: 1, seconds: 3, visualPrompt: "a", dialogue: "旧台词" }], instruction: "" }, srt);
    expect(count).toBe(2);
    expect(shots[0]).toMatchObject({ subtitle: "第一句字幕", dialogue: "旧台词", seconds: 3 });
    expect(shots[1]).toMatchObject({ subtitle: "第二句字幕 重点", seconds: 4, no: 2 });
    const fake = createFakeDeps({ complete: () => REMAKE_PLAN_JSON });
    const store = new WorkbenchStore(fake.deps);
    await store.load();
    store.updateRemake({ plan: { analysis: {}, keep: [], swap: [], shots: [{ no: 1, seconds: 3, visualPrompt: "x" }], instruction: "指令" } });
    const result = store.applySrt(srt);
    expect(result.ok).toBe(true);
    expect(store.getState().remake.plan?.shots).toHaveLength(2);
  });
});
