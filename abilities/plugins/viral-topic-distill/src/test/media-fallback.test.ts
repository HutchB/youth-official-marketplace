import { describe, expect, it, vi } from "vitest";
import { generateImage, generateVideo, mediaErrorText } from "../features/workbench/services/media";
import { createFakeDeps } from "./fake-deps";
import type { MediaOption } from "../domain/types";

const options: MediaOption[] = [
  { providerId: "provider-a", providerName: "Provider A", modelId: "img-a", modelName: "A", aspectRatios: ["3:4"], resolutions: ["1k"], durations: [], modes: ["text-to-image"] },
  { providerId: "provider-b", providerName: "Provider B", modelId: "img-b", modelName: "B", aspectRatios: ["3:4"], resolutions: ["1k"], durations: [], modes: ["text-to-image"] },
];

describe("media provider fallback", () => {
  it("falls back to another configured image provider when the selected one is unauthenticated", async () => {
    const fake = createFakeDeps();
    const submit = vi.fn(async (request: { providerId: string }) => {
      if (request.providerId === "provider-a") {
        const error = new Error("not logged in") as Error & { code: string };
        error.code = "unauthenticated";
        throw error;
      }
      return { id: "job-2", status: "succeeded", progress: { value: 1 }, artifacts: [{ kind: "image", blobId: "b2", url: "", mimeType: "image/png" }] };
    });
    fake.deps.media = {
      ...fake.deps.media,
      submit: submit as never,
      persist: async () => ({ blobId: "b2", url: "https://cdn.example/result.png", mimeType: "image/png" }),
    };
    const result = await generateImage(fake.deps, { prompt: "兵马俑", options, providerId: "provider-a", modelId: "img-a", aspectRatio: "3:4" });
    expect(result.providerId).toBe("provider-b");
    expect(result.url).toBe("https://cdn.example/result.png");
    expect(submit).toHaveBeenCalledTimes(2);
  });

  it("reports an actionable message with tried count when every provider needs login", async () => {
    const fake = createFakeDeps();
    const submit = vi.fn(async () => {
      const error = new Error("not logged in") as Error & { code: string };
      error.code = "unauthenticated";
      throw error;
    });
    fake.deps.media = { ...fake.deps.media, submit: submit as never };
    await expect(generateVideo(fake.deps, {
      prompt: "镜头",
      options: options.map((o) => ({ ...o, modes: ["text-to-video"] })),
    })).rejects.toThrow(/已自动尝试 2 个宿主视频模型/);
    expect(mediaErrorText({ code: "unauthenticated" })).toContain("还没有登录");
  });
});
