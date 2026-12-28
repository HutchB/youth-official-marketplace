import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const readJson = (path: string) => JSON.parse(readFileSync(join(root, path), "utf8"));

const manifest = readJson("plugin.json");
const ability = readJson("ability.json");

describe("plugin identity", () => {
	it("names the same plugin in the manifest and the market entry", () => {
		expect(ability.type).toBe("plugin");
		expect(ability.slug).toBe(manifest.id);
		expect(ability.version).toBe(manifest.version);
	});

	it("declares the host API version the metrics hook needs", () => {
		// `useGenerationMetrics` 是 Plugin API 2.12.0 的导出：写低一档的旧宿主会整个加载失败，
		// 写高一档又会让旧宿主拒装，所以钉在用到的那一档。
		// turn card 的 `placement` 是旧宿主会忽略的可选字段（回落到 footer），不需要再抬高门槛。
		expect(manifest.pluginApiVersion).toBe("^2.12.0");
	});

	it("takes its display name and description from the locale catalogs", () => {
		// 名称与简介不在清单里写死：两个语言目录各有一份，宿主的语言切换才能生效。
		const en = JSON.parse(readFileSync(join(root, "locales/en.json"), "utf8")) as Record<string, string>;
		const zh = JSON.parse(readFileSync(join(root, "locales/zh.json"), "utf8")) as Record<string, string>;
		expect(manifest.name).toBe("%plugin.name%");
		expect(manifest.description).toBe("%plugin.description%");
		expect(en["plugin.name"]).toBe("Reply Enhancement");
		expect(zh["plugin.name"]).toBe("回复增强");
	});

	it("asks only for the slots and permissions the code uses", () => {
		expect(manifest.permissions).toEqual([
			"ui.slot.turn-card",
			"agent.session.read",
			"shell.openExternal",
			"network.fetch",
		]);
	});
});

describe("locales", () => {
	const en = readJson("locales/en.json") as Record<string, string>;
	const zh = readJson("locales/zh.json") as Record<string, string>;

	it("carries the same keys in both languages", () => {
		expect(Object.keys(en).sort()).toEqual(Object.keys(zh).sort());
	});

	it("never ships an empty string", () => {
		for (const [key, value] of Object.entries(en)) {
			expect(value.trim().length, `en: ${key}`).toBeGreaterThan(0);
			expect(zh[key].trim().length, `zh: ${key}`).toBeGreaterThan(0);
		}
	});

	it("keeps every key the UI looks up at runtime", () => {
		for (const key of [
			"plugin.name",
			"plugin.description",
			"capsule.tokens",
			"card.openDetails",
		]) {
			expect(en[key], key).toBeTruthy();
			expect(zh[key], key).toBeTruthy();
		}
	});
});
