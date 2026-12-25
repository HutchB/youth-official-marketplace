import { describe, expect, it } from "vitest";
import { checkCueTiming, cuesFromShots, distributeCueDuration, estimateShotSeconds } from "../domain/subtitle-timing";
import type { RemakeShot } from "../domain/types";

const shot = (no: number, seconds: number, text: string): RemakeShot => ({ no, seconds, visualPrompt: "p", subtitle: text });

describe("subtitle timing checks (cue curve and delivery timing)", () => {
  it("builds a continuous cue timeline from shots and skips lines without subtitle/dialogue", () => {
    const cues = cuesFromShots([shot(1, 3, "第一句"), { no: 2, seconds: 2, visualPrompt: "p" }, shot(3, 4, "第二句")]);
    expect(cues).toEqual([
      { index: 0, start: 0, end: 3, text: "第一句" },
      { index: 1, start: 5, end: 9, text: "第二句" },
    ]);
  });

  it("flags overlapping, too-short, fast-reading and empty cues", () => {
    const issues = checkCueTiming([
      { index: 0, start: 0, end: 3, text: "这是一条非常非常非常长的字幕内容需要更长时间阅读并且还有更多补充说明文字" },
      { index: 1, start: 2, end: 2.4, text: "" },
    ]);
    expect(issues.map((i) => i.kind)).toEqual(expect.arrayContaining(["fast-reading", "overlap", "too-short", "empty"]));
  });

  it("passes a healthy timeline and reports large gaps when configured", () => {
    const healthy = cuesFromShots([shot(1, 4, "一句正常长度的台词"), shot(2, 3, "第二句")]);
    expect(checkCueTiming(healthy)).toEqual([]);
    const gaps = checkCueTiming(
      [
        { index: 0, start: 0, end: 2, text: "开始" },
        { index: 1, start: 9, end: 12, text: "之后" },
      ],
      { maxGap: 2 },
    );
    expect(gaps.some((i) => i.kind === "large-gap")).toBe(true);
  });

  it("distributes durations by text weight and estimates shot seconds within bounds", () => {
    const durations = distributeCueDuration(["短", "这是一段明显更长的口播台词内容"], 12);
    expect(durations[1]).toBeGreaterThan(durations[0]!);
    expect(durations.every((d) => d >= 1)).toBe(true);
    expect(estimateShotSeconds("")).toBe(3);
    expect(estimateShotSeconds("一句正常台词")).toBe(3);
    expect(estimateShotSeconds("字".repeat(200))).toBe(20);
  });
});
