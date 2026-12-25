import { describe, expect, it } from "vitest";
import { buildMediaCapabilities, modesOf, taskOptionsOf, type CanvasCatalogEntry } from "../domain/canvas-media-provider";

/**
 * 空目录是这次报错的现场：画布里没配图片/视频渠道时，注册函数以前直接抛
 * "the canvas has no bridged image/video model"，用户看到一段堆栈。
 * 这些用例钉住「空目录 → 0 个能力，不抛」这条契约。
 */
const entry = (over: Partial<CanvasCatalogEntry>): CanvasCatalogEntry => ({
	id: "m1",
	code: "m1",
	name: "Model 1",
	description: "",
	kind: "image",
	operations: ["text_to_image"],
	available: true,
	resolutions: [],
	videoSeconds: [],
	aspectRatios: [],
	...over,
});

describe("buildMediaCapabilities", () => {
	it("空目录不产生能力", () => {
		const { capabilities, supported } = buildMediaCapabilities({ models: [], counts: { text: 0, image: 0, video: 0, audio: 0 } });
		expect(capabilities).toHaveLength(0);
		expect(supported).toBe(0);
	});

	it("图片与视频各出一条能力", () => {
		const { capabilities } = buildMediaCapabilities({
			models: [entry({ id: "i1" }), entry({ id: "v1", kind: "video", operations: ["text_to_video"] })],
			counts: { text: 0, image: 1, video: 1, audio: 0 },
		});
		expect(capabilities.map((item) => (item.operation === "generate" ? item.kind : "other"))).toEqual(["image", "video"]);
	});

	it("不声明 operation 的模型不算能力", () => {
		const { capabilities, unsupported } = buildMediaCapabilities({
			models: [entry({ id: "x", operations: [] })],
			counts: { text: 0, image: 1, video: 0, audio: 0 },
		});
		expect(capabilities).toHaveLength(0);
		expect(unsupported.length).toBe(1);
	});
});

describe("modesOf", () => {
	it("只认已桥接的模式", () => {
		expect(modesOf(entry({}))).toEqual(["text-to-image"]);
		expect(modesOf(entry({ operations: ["image_to_image"] }))).toEqual([]);
	});
});

describe("taskOptionsOf", () => {
	it("图片用 quality，视频用 vquality 与秒数", () => {
		expect(taskOptionsOf("image", { resolution: "2k", aspectRatio: "16:9" })).toEqual({ size: "16:9", quality: "2k" });
		expect(taskOptionsOf("video", { resolution: "1080p", durationSeconds: 5 })).toEqual({ vquality: "1080p", videoSeconds: "5" });
	});
});
