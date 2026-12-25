import { describe, expect, it } from "vitest";
import { parseRedditListing, parseTikTokHtml, parseYouTubeComments, parseYouTubeInitialData, parseYouTubeRss, youtubeVideosFromHtml } from "../features/workbench/services/collectors";
import { parseTopics, parseRemakePlan, digest, findTemplate, remakeInstruction } from "../domain/remake-text";
import { ALL_TEMPLATES } from "../reference/template-index";
import { YT_SEARCH_HTML, REDDIT_JSON, TIKTOK_HTML, REMAKE_PLAN_JSON } from "./fake-deps";
import { EMPTY_FORM } from "../domain/settings";
import type { RunData } from "../domain/types";

describe("collector parsers", () => {
  it("parses YouTube search videos with views, duration, thumbnail and channel", () => {
    expect(parseYouTubeInitialData(YT_SEARCH_HTML)).toBeTruthy();
    const items = youtubeVideosFromHtml(YT_SEARCH_HTML);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      title: "AI Video Secret",
      ch: "Creator One",
      views: 1234567,
      dur: 754,
      url: "https://www.youtube.com/watch?v=abc123",
      thumb: "https://i.ytimg.com/vi/abc123/hq.jpg",
    });
  });

  it("parses Reddit hot listings", () => {
    const items = parseRedditListing(JSON.parse(REDDIT_JSON));
    expect(items).toEqual([
      { title: "How to make viral AI clips", sub: "aivideo", likes: 4200, comments: 88, url: "https://www.reddit.com/r/aivideo/comments/xyz/title/" },
    ]);
  });

  it("parses TikTok rehydration state into video cards", () => {
    const items = parseTikTokHtml(TIKTOK_HTML, "this-month");
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: "7400000000000000001", title: "Three AI video tricks #ai", ch: "creator_tt", views: 900000, likes: 12000, dur: 42 });
  });

  it("parses YouTube RSS entries as a channel fallback", () => {
    const xml = `<feed><entry><yt:videoId>vid123</yt:videoId><title>RSS Video</title><author><name>RSS Channel</name></author><published>2026-12-01T00:00:00Z</published></entry></feed>`;
    expect(parseYouTubeRss(xml)).toEqual([{ id: "vid123", title: "RSS Video", ch: "RSS Channel", url: "https://www.youtube.com/watch?v=vid123", date: "2026-12-01" }]);
  });

  it("parses both comment shapes from YouTube watch pages", () => {
    const html = `<script>var ytInitialData = ${JSON.stringify({
      a: { commentRenderer: { contentText: { runs: [{ text: "great hook" }] }, voteCount: { simpleText: "12" } } },
      b: { commentEntityPayload: { properties: { content: { content: "second comment" }, toolbar: { likeCountNotliked: "3" } } } },
    })};</script>`;
    const items = parseYouTubeComments(html);
    expect(items.map((c) => [c.title, c.likes])).toEqual([["great hook", 12], ["second comment", 3]]);
  });
});

describe("topic / remake text helpers", () => {
  it("parses strict JSON topics and loose single-quote topics", () => {
    expect(parseTopics('[{"t":"标题","why":"YouTube 数据","fmt":"短视频"}]')).toEqual([{ t: "标题", why: "YouTube 数据", fmt: "短视频" }]);
    expect(parseTopics("{'t':'标题2','why':'Reddit 热帖','fmt':'图文'}")).toEqual([{ t: "标题2", why: "Reddit 热帖", fmt: "图文" }]);
  });

  it("builds a digest containing real numbers from the run", () => {
    const data: RunData = {
      yt: [{ title: "Viral AI", views: 123456, url: "https://youtube.com/watch?v=1" }],
      tt: [],
      ch: [],
      cm: [],
      rd: [{ title: "need tool", sub: "aivideo", likes: 300, url: "https://reddit.com/r/aivideo/1" }],
      x: [],
      xhs: [],
      dy: [],
      bili: [],
      wx: [],
      runs: [],
    };
    const text = digest(data, { ...EMPTY_FORM, keywords: "ai" });
    expect(text).toContain("YouTube 搜索 播放最高");
    expect(text).toContain("12 万播放");
    expect(text).toContain("r/aivideo");
  });

  it("parses a remake plan JSON and falls back to plain text when the model ignores JSON", () => {
    expect(parseRemakePlan(REMAKE_PLAN_JSON).plan?.shots[0]?.visualPrompt).toBe("a teacup on a wooden table");
    expect(parseRemakePlan("纯文字方案").plan).toBeUndefined();
    expect(parseRemakePlan("纯文字方案").fallback).toBe("纯文字方案");
  });

  it("writes the remake instruction with platform specs and language", () => {
    const text = remakeInstruction({ url: "https://v.douyin.com/x", platform: "抖音", brief: "茶庄", targetPlatform: "小红书图文", language: "中文", sound: "先问我", isImages: true });
    expect(text).toContain("目标平台：小红书图文");
    expect(text).toContain("3:4");
    expect(text).toContain("6～9 页");
    expect(text).toContain("茶庄");
  });

  it("bundles community templates and finds them by keyword and platform", () => {
    expect(ALL_TEMPLATES.length).toBe(204);
    expect(ALL_TEMPLATES.filter((t) => t.platform === "generic")).toHaveLength(5);
    const hits = findTemplate(ALL_TEMPLATES, "对比", "generic");
    expect(hits.some((t) => t.id === "comparison")).toBe(true);
    expect(findTemplate(ALL_TEMPLATES, "杂志", "xiaohongshu").length).toBeGreaterThan(0);
  });
});
