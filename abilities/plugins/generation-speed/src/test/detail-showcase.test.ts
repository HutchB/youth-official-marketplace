import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * 能力页的演示对话不是自由排版：宿主用固定的圆角舞台装它。
 *
 * `ability-showcase-chat-over-canvas` 是 `h-44` + `overflow-hidden` 的圆角容器，
 * 两枚气泡在 `compact` 下各自 `line-clamp-2`（11px）。所以：
 *   · 正文一旦换行成两三段，就会被舞台边缘切掉半句话——用户看到的是
 *     「气泡被圆角容器遮住了」，而不是「文案有点长」；
 *   · 超过两行的用户提问同样会被裁。
 * 这条测试把长度钉在安全区内：单行、短句。上游那版正文带 `\n\n` 两段，正是这个缺陷。
 */

const root = process.cwd();
const read = (path: string) => JSON.parse(readFileSync(join(root, path), "utf8"));

/** 与 `h-44` 舞台下两行气泡的可读长度对齐（沿用仓内既有条目的口径）。 */
const MAX_USER_PROMPT = 48;
const MAX_ASSISTANT_REPLY = 64;

describe.each(["detail.json", "detail.zh.json"])("%s", (file) => {
	const detail = read(file);
	const showcase = detail.blocks.find((block: { type: string }) => block.type === "showcase")?.showcase;

	it("ships a showcase block, so the page does not fall back to the README", () => {
		expect(showcase).toBeTruthy();
	});

	it("keeps both bubbles on one line inside the fixed-height stage", () => {
		expect(showcase.user_prompt.length).toBeLessThanOrEqual(MAX_USER_PROMPT);
		expect(showcase.assistant_reply.length).toBeLessThanOrEqual(MAX_ASSISTANT_REPLY);
		expect(showcase.user_prompt).not.toMatch(/\n/);
		expect(showcase.assistant_reply).not.toMatch(/\n/);
		expect(showcase.assistant_reply).not.toMatch(/```/);
	});

	it("uses a template the host renders and no solar: image names", () => {
		expect(["chat-over-canvas", "chat-thread"]).toContain(showcase.template);
		expect(showcase.brand_icon_url ?? "").not.toMatch(/^solar:/);
	});
});

it("keeps every link and image in the details shippable", () => {
	for (const file of ["detail.json", "detail.zh.json"]) {
		const detail = read(file);
		for (const block of detail.blocks) {
			for (const item of block.items ?? []) {
				if (block.type === "links") expect(item.href).toMatch(/^https?:\/\//);
			}
			if (block.type === "image") expect(block.src).not.toMatch(/^solar:/);
		}
	}
});
