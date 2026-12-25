import { describe, expect, it } from "vitest";
import { channelInsights, groupComments, insightsPrompt, keywordsOf, parseInsights } from "../domain/insights";
import type { CommentItem, VideoItem } from "../domain/types";

describe("channel and comment insights", () => {
  it("splits channel videos at 7 minutes and computes medians and title keywords", () => {
    const items: VideoItem[] = [
      { title: "AI Video Tricks", views: 1000, dur: 60, url: "u1" },
      { title: "AI Video Secrets", views: 3000, dur: 120, url: "u2" },
      { title: "AI Video Full Course", views: 50000, dur: 900, url: "u3" },
    ];
    const info = channelInsights(items, "@chan");
    expect(info.shortCount).toBe(2);
    expect(info.longCount).toBe(1);
    expect(info.shortMedian).toBe(2000);
    expect(info.longMedian).toBe(50000);
    expect(info.topKeywords.some((k) => k.word === "video")).toBe(true);
  });

  it("groups comments by need and keeps quotes with likes", () => {
    const comments: CommentItem[] = [
      { title: "这个工具叫什么？哪里能下载？", likes: 30, from: "" },
      { title: "求推荐同类软件", likes: 10, from: "" },
      { title: "太差了，广告太多", likes: 5, from: "" },
      { title: "想看下一集教程", likes: 8, from: "" },
    ];
    const groups = groupComments(comments);
    expect(groups.find((g) => g.key === "question")?.count).toBe(1);
    expect(groups.find((g) => g.key === "recommend")?.count).toBe(1);
    expect(groups.find((g) => g.key === "complaint")?.count).toBe(1);
    expect(groups.find((g) => g.key === "more")?.count).toBe(1);
  });

  it("builds an insights prompt with real data and parses JSON or plain lines", () => {
    const prompt = insightsPrompt(
      {
        yt: [{ title: "AI", views: 100, url: "u" }],
        tt: [],
        ch: [{ title: "AI Course", views: 5000, dur: 900, url: "u2" }],
        cm: [{ title: "请问怎么用？", likes: 12, from: "x" }],
        rd: [],
        x: [],
        xhs: [],
        dy: [],
        bili: [],
        wx: [],
        runs: [],
      },
      "AI 教程",
    );
    expect(prompt).toContain("\"ch\":1");
    expect(prompt).toContain("请问怎么用");
    expect(parseInsights('[{"h":"做短片","p":"频道短片中位数更高"}]')).toEqual([{ h: "做短片", p: "频道短片中位数更高" }]);
    expect(parseInsights("1. 第一条洞察\n2. 第二条洞察")).toHaveLength(2);
    expect(keywordsOf(["AI video ai video tools"])[0]?.word).toBe("video");
  });
});
