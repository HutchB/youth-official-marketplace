import type { PluginAiCompleteRequest, PluginAiModelListResult, PluginMediaProviderDescriptor, PluginJob } from "@vetta-org/plugin-sdk";
import type { AppDeps, FetchLikeResponse } from "../features/workbench/services/deps";

export interface FakeState {
  files: Record<string, string>;
  mediaJobs: number;
  completeRequests: PluginAiCompleteRequest[];
  calls: string[];
  sentPrompts: string[];
  openedPaths: string[];
  fsFiles: Record<string, string>;
}

export function createFakeDeps(options: {
  fetch?: (url: string, init?: { method?: string; headers?: Record<string, string>; json?: unknown; responseType?: "text" | "base64" }) => FetchLikeResponse | Promise<FetchLikeResponse>;
  complete?: (request: PluginAiCompleteRequest) => string | Promise<string>;
  providers?: PluginMediaProviderDescriptor[];
  models?: PluginAiModelListResult;
  sendPrompt?: (text: string, cwd?: string) => Promise<{ ok: boolean; queued?: boolean; error?: string }>;
} = {}): { deps: AppDeps; state: FakeState } {
  const state: FakeState = { files: {}, mediaJobs: 0, completeRequests: [], calls: [], sentPrompts: [], openedPaths: [], fsFiles: {} };
  const response = (body: string, status = 200): FetchLikeResponse => ({ ok: status < 400, status, statusText: status === 200 ? "OK" : "Error", body, headers: {} });
  const providers = options.providers ?? [
    {
      id: "host-image",
      displayName: "Host Image",
      ownerId: "youth",
      protocolVersion: 1,
      capabilities: [
        {
          operation: "generate",
          kind: "image",
          modes: ["text-to-image", "image-to-image"],
          aspectRatios: ["1:1", "3:4", "9:16", "16:9"],
          models: [{ id: "img-1", displayName: "Image One", modes: ["text-to-image"] }],
        },
      ],
    },
    {
      id: "host-video",
      displayName: "Host Video",
      ownerId: "youth",
      protocolVersion: 1,
      capabilities: [
        {
          operation: "generate",
          kind: "video",
          modes: ["text-to-video", "image-to-video"],
          aspectRatios: ["9:16", "16:9"],
          resolutions: ["720p"],
          durationsSeconds: [5, 10],
          models: [{ id: "vid-1", displayName: "Video One", modes: ["text-to-video", "image-to-video"] }],
        },
      ],
    },
  ];
  let jobCounter = 0;
  const deps: AppDeps = {
    version: "0.1.0",
    async fetchText(url, init) {
      state.calls.push(url);
      if (options.fetch) return options.fetch(url, init);
      return response("", 404);
    },
    ai: {
      async listModels() {
        return options.models ?? {
          defaultModel: "text-1",
          models: [{ modelKey: "text-1", provider: "openai", id: "gpt", name: "GPT", api: "openai", reasoning: false, input: ["text"], contextWindow: 128000 }],
        };
      },
      async complete(request) {
        state.completeRequests.push(request);
        const text = (await options.complete?.(request)) ?? (request.prompt.includes("选题策划") ? JSON.stringify([{ t: "选题一", why: "YouTube 100万播放", fmt: "短视频" }]) : "{}");
        return { modelKey: request.modelKey ?? "text-1", text, stopReason: "stop", usage: { inputTokens: 10, outputTokens: 20, totalTokens: 30 } };
      },
    },
    media: {
      async listProviders() {
        return providers;
      },
      async submit(request) {
        state.mediaJobs += 1;
        const job: PluginJob = {
          id: `job-${jobCounter++}`,
          domain: "media",
          operation: "generate",
          status: "succeeded",
          artifacts: [{ id: `artifact-${state.mediaJobs}`, mimeType: request.kind === "image" ? "image/png" : "video/mp4", sizeBytes: 1024, lifetime: "temporary" }],
        };
        return job as never;
      },
      async wait(job) {
        return job;
      },
      async persist(artifact) {
        return { blobId: `blob-${artifact.id}`, url: `https://cdn.example/a/${artifact.id}`, mimeType: artifact.mimeType };
      },
    },
    storage: {
      async read(path) {
        return state.files[path] ?? null;
      },
      async write(path, data) {
        state.files[path] = data;
      },
    },
    notify: () => {},
    openExternal: () => {},
    insertPrompt: () => {},
    copyText: async () => true,
    sendPrompt: async (text, cwd) => {
      state.sentPrompts.push(text);
      if (options.sendPrompt) return options.sendPrompt(text, cwd);
      return { ok: true };
    },
    shell: {
      async openPathWithDefaultApplication(path) {
        state.openedPaths.push(path);
      },
    },
    fs: {
      async writeFile(path, content) {
        state.fsFiles[path] = content;
      },
      async readBinaryFile() {
        return { data: "", mimeType: "application/octet-stream", size: 0 };
      },
      async createDirectory() {},
      async delete(path) {
        delete state.fsFiles[path];
      },
    },
    locale: () => "zh",
  };
  return { deps, state };
}

export const YT_SEARCH_HTML = `<!doctype html><html><body><script>var ytInitialData = ${JSON.stringify({
  contents: {
    twoColumnSearchResultsRenderer: {
      primaryContents: {
        sectionListRenderer: {
          contents: [
            {
              itemSectionRenderer: {
                contents: [
                  {
                    videoRenderer: {
                      videoId: "abc123",
                      title: { runs: [{ text: "AI Video Secret" }] },
                      viewCountText: { simpleText: "1,234,567 views" },
                      lengthText: { simpleText: "12:34" },
                      ownerText: { runs: [{ text: "Creator One" }] },
                      thumbnail: { thumbnails: [{ url: "https://i.ytimg.com/vi/abc123/default.jpg" }, { url: "https://i.ytimg.com/vi/abc123/hq.jpg" }] },
                    },
                  },
                ],
              },
            },
          ],
        },
      },
    },
  },
})};</script></body></html>`;

export const REDDIT_JSON = JSON.stringify({
  data: {
    children: [
      { data: { title: "How to make viral AI clips", subreddit: "aivideo", score: 4200, num_comments: 88, permalink: "/r/aivideo/comments/xyz/title/" } },
    ],
  },
});

export const TIKTOK_HTML = `<html><body><script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">${JSON.stringify({
  __DEFAULT_SCOPE__: {
    "webapp.search": {
      itemList: [
        {
          id: "7400000000000000001",
          desc: "Three AI video tricks #ai",
          author: { uniqueId: "creator_tt" },
          stats: { playCount: 900000, diggCount: 12000 },
          duration: 42,
        },
      ],
    },
  },
})}</script></body></html>`;

export const REMAKE_PLAN_JSON = JSON.stringify({
  analysis: { firstImpression: "第一秒就有冲突", hook: "问题开场", structure: ["钩子", "演示", "反转"], unique: ["街头实拍"], reusable: ["三连问开场"] },
  keep: ["快节奏剪辑"],
  swap: ["原人物", "原文案"],
  shots: [{ no: 1, seconds: 3, visualPrompt: "a teacup on a wooden table", camera: "close-up", dialogue: "你喝过真正的茶吗", subtitle: "你喝过真正的茶吗", sound: "环境声" }],
  title: "茶庄里的第一口茶",
  caption: "来老街喝一杯",
  hashtags: ["#茶"],
  instruction: "完整的复刻指令",
  mediaPrompt: " cinematic tea shop, steam rising",
});
