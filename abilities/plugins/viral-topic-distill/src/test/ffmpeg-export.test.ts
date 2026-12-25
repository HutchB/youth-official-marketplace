import { describe, expect, it } from "vitest";
import { buildConcatList, buildScalePadFilter, exportWithFfmpeg } from "../features/workbench/services/ffmpeg-export";
import { createFakeDeps } from "./fake-deps";

describe("ffmpeg export", () => {
  it("builds unquoted scale/pad filter and normalized concat list", () => {
    const filter = buildScalePadFilter(1080, 1920);
    expect(filter).toBe("scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p");
    expect(filter.startsWith('"')).toBe(false);
    expect(buildConcatList([{ file: "segment-01.mp4", duration: 3 }, { file: "segment-02.mp4", duration: 4 }])).toContain("duration 3.000");
  });

  it("normalizes each shot to a segment and passes filter args without shell quotes", async () => {
    const fake = createFakeDeps();
    const calls: string[][] = [];
    fake.deps.command = {
      run: async (file, args) => {
        expect(file).toBe("ffmpeg");
        calls.push(args);
        if (args[0] === "-version") return { stdout: "ffmpeg version 7", stderr: "", exitCode: 0 };
        return { stdout: "", stderr: "", exitCode: 0 };
      },
    };
    const originalRead = fake.deps.fs!.readBinaryFile;
    fake.deps.fs!.readBinaryFile = async (path) => {
      if (path.endsWith("out.mp4")) return { data: "AAAA", mimeType: "video/mp4", size: 3 };
      return originalRead(path);
    };
    const result = await exportWithFfmpeg(fake.deps, {
      cwd: "/tmp/viral-ffmpeg-test",
      title: "测试成片",
      width: 1080,
      height: 1920,
      plan: { analysis: {}, keep: [], swap: [], instruction: "", shots: [{ no: 1, seconds: 2, visualPrompt: "a" }, { no: 2, seconds: 3, visualPrompt: "b" }] },
      assets: [
        { kind: "image", url: "data:image/png;base64,iVBORw0KGgo=", prompt: "a", shot: 1 },
        { kind: "image", url: "data:image/png;base64,iVBORw0KGgo=", prompt: "b", shot: 2 },
      ],
      audio: { voiceover: { name: "v.wav", dataUrl: "data:audio/wav;base64,UklGRg==" }, music: { name: "m.mp3", dataUrl: "data:audio/mpeg;base64,SUQz" }, musicVolume: 0.25 },
    });
    expect(result.filename).toBe("测试成片.mp4");
    expect(calls.length).toBeGreaterThanOrEqual(4);
    const segmentCalls = calls.filter((args) => args.includes("-vf"));
    expect(segmentCalls).toHaveLength(2);
    for (const args of segmentCalls) {
      const filter = args[args.indexOf("-vf") + 1]!;
      expect(filter.includes('"')).toBe(false);
      expect(filter).toContain("force_original_aspect_ratio=decrease");
      expect(args).toContain("libx264");
    }
    const finalCall = calls[calls.length - 1]!;
    expect(finalCall.includes('"')).toBe(false);
    expect(finalCall).toContain("concat.txt");
    const filterComplex = finalCall[finalCall.indexOf("-filter_complex") + 1]!;
    expect(filterComplex).toBe("[1:a]volume=1.0[v];[2:a]volume=0.25[m];[v][m]amix=inputs=2:duration=longest[a]");
    expect(finalCall).toContain("out.mp4");
  });
});
