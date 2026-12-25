import { describe, expect, it } from "vitest";
import { parseBilibiliSearch, parseDouyinHtml, parseXiaohongshuHtml } from "../features/workbench/services/collectors";

describe("extra public page parsers", () => {
  it("parses Bilibili public search results as a keyword fallback source", () => {
    const json = { code: 0, data: { result: [{ type: "video", bvid: "BV1abc", title: "<em class=\"keyword\">AI</em> 视频教程", author: "UP主A", play: 12345, like: 600, duration: "12:34", pic: "//i0.hdslb.com/a.jpg", description: "简介", pubdate: 1700000000 }] } };
    expect(parseBilibiliSearch(json)).toHaveLength(1);
    expect(parseBilibiliSearch(json)[0]).toMatchObject({ id: "BV1abc", title: "AI 视频教程", ch: "UP主A", views: 12345, dur: 754, url: "https://www.bilibili.com/video/BV1abc", thumb: "https://i0.hdslb.com/a.jpg" });
  });

  it("parses Douyin RENDER_DATA and _ROUTER_DATA embedded JSON", () => {
    const data = {
      app: {
        videoDetail: [
          { aweme_id: "7300000000000000001", desc: "抖音爆款视频", author: { nickname: "作者A" }, statistics: { digg_count: 100, collect_count: 20, comment_count: 5, share_count: 3 }, video: { duration: 15000 } },
        ],
      },
    };
    const html = `<script id="RENDER_DATA" type="application/json">${encodeURIComponent(JSON.stringify(data))}</script>`;
    const items = parseDouyinHtml(html, "AI");
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: "7300000000000000001", title: "抖音爆款视频", ch: "作者A", likes: 100, collects: 20, comments: 5, shares: 3 });
  });

  it("parses Xiaohongshu __INITIAL_STATE__ notes", () => {
    const state = { note: { noteDetailMap: { "abc": { noteId: "65aa", title: "小红书爆款", desc: "正文", user: { nickname: "博主" }, interactInfo: { likedCount: 999, collectedCount: 88, commentCount: 7 } } } } };
    const html = `<script>window.__INITIAL_STATE__=${JSON.stringify(state)}</script>`;
    const items = parseXiaohongshuHtml(html, "AI");
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: "65aa", title: "小红书爆款", ch: "博主", likes: 999, collects: 88, comments: 7 });
  });
});
