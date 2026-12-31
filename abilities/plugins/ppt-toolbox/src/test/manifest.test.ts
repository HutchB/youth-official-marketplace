import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function readJson<T = Record<string, unknown>>(relativePath: string): T {
	return JSON.parse(readFileSync(new URL(relativePath, import.meta.url), "utf8")) as T;
}

function collectPlaceholders(value: unknown, keys = new Set<string>()): Set<string> {
	if (typeof value === "string") {
		for (const match of value.matchAll(/^%([^%]+)%$/g)) keys.add(match[1] as string);
	} else if (Array.isArray(value)) {
		for (const item of value) collectPlaceholders(item, keys);
	} else if (value && typeof value === "object") {
		for (const item of Object.values(value)) collectPlaceholders(item, keys);
	}
	return keys;
}

describe("插件清单与 Skill 展示", () => {
	const manifest = readJson<{
		id: string;
		version: string;
		permissions: string[];
		agent: {
			systemPrompt?: string;
			skillPaths: string[];
			skillPresentation: {
				defaultVisibility: string;
				skills: Record<string, { defaultVisibility: string; displayName: string; displayDescription?: string }>;
			};
		};
	}>("../../plugin.json");
	const en = readJson<Record<string, string>>("../../locales/en.json");
	const zh = readJson<Record<string, string>>("../../locales/zh.json");

	it("只申请所需权限，且不在清单中注入常驻系统提示", () => {
		expect(manifest.permissions).toEqual([
			"ui.slot.workspace-view",
			"ui.slot.ability-detail",
			"agent.tools.register",
			"agent.toolHandler.execute",
			"agent.skills.control",
			"agent.session.write",
			"fs.read",
			"fs.write",
		]);
		expect(manifest.agent.systemPrompt).toBeUndefined();
		for (const file of ["src/index.tsx", "src/tools/register-tools.ts", "src/features/ppt-toolbox/components/service-banner.tsx"]) {
			const source = readFileSync(resolve(process.cwd(), file), "utf8");
			expect(source, file).not.toContain("openExternal");
		}
		expect(readFileSync(resolve(process.cwd(), "src/tools/register-tools.ts"), "utf8")).not.toContain(
			"registerSystemPromptProvider",
		);
		for (const file of ["src/tools/ppt-wait-confirmation.ts"]) {
			const source = readFileSync(resolve(process.cwd(), file), "utf8");
			expect(source, file).not.toContain("ctx.conversation");
			expect(source, file).not.toContain("sendPrompt");
			expect(source, file).not.toContain("insertText");
		}
	});

	it("默认公开 ppt-master 入口，ppt-authoring 由主技能按需加载", () => {
		expect(manifest.agent.skillPaths).toContain("agent/skills");
		const presentation = manifest.agent.skillPresentation;
		expect(presentation.defaultVisibility).toBe("hidden");
		expect(presentation.skills["ppt-master"]).toMatchObject({
			defaultVisibility: "visible",
			displayName: "%skill.master.name%",
			displayDescription: "%skill.master.description%",
		});
		expect(presentation.skills["ppt-authoring"]).toMatchObject({
			defaultVisibility: "hidden",
			displayName: "%skill.name%",
			displayDescription: "%skill.description%",
		});
	});

	it("Skill 展示名与插件中文/英文名均按用户要求统一", () => {
		expect(en["plugin.name"]).toBe("PPT Toolkit");
		expect(en["skill.name"]).toBe("PPT Toolkit");
		expect(zh["plugin.name"]).toBe("PPT工具箱");
		expect(zh["skill.name"]).toBe("PPT工具箱");
		for (const catalog of [en, zh]) {
			for (const value of Object.values(catalog)) {
				expect(value).not.toContain("PPT Toolbox");
				expect(value).not.toContain("PPT 工具箱");
			}
		}
	});

	it("清单里引用的每个 %key% 都有英文与中文译文，SKILL.md 身份一致", () => {
		const placeholders = collectPlaceholders(manifest);
		expect(placeholders.size).toBeGreaterThan(0);
		for (const key of placeholders) {
			expect(en[key], `en missing ${key}`).toBeTruthy();
			expect(zh[key], `zh missing ${key}`).toBeTruthy();
		}
		const skill = readFileSync(resolve(process.cwd(), "agent/skills/ppt-authoring/SKILL.md"), "utf8");
		expect(skill).toMatch(/^---\nname: ppt-authoring\n/);
		expect(skill).toContain("PPT Toolkit");
		expect(skill).not.toContain("PPT Toolbox");
	});

	it("plugin、ability、package 与市场条目的版本保持一致", () => {
		const pkg = readJson<{ version: string }>("../../package.json");
		const ability = readJson<{ version: string }>("../../ability.json");
		expect(manifest.version).toBe(pkg.version);
		expect(ability.version).toBe(pkg.version);
		const catalog = readJson<{ abilities: Array<{ slug: string; name: string; version: string }> }>(
			"../../../../../.vetta/marketplace.source.json",
		);
		const entry = catalog.abilities.find((item) => item.slug === "ppt-toolbox");
		expect(entry).toMatchObject({ name: "PPT Toolkit", version: pkg.version });
	});
});

describe("ADR 0001：共享原生 PPTX 工具箱归属", () => {
	const masterScripts = resolve(process.cwd(), "agent/skills/ppt-master/scripts");
	const authoringScripts = resolve(process.cwd(), "agent/skills/ppt-authoring/scripts");
	const shared = ["_ppt_common.py", "ppt_doctor.py", "ppt_render.py", "ppt_unpack.py", "ppt_pack.py"];

	it("权威实现位于 ppt-master/scripts，authoring 只保留薄包装", () => {
		for (const name of shared) {
			expect(existsSync(resolve(masterScripts, name)), name).toBe(true);
		}
		expect(existsSync(resolve(authoringScripts, "_ppt_common.py"))).toBe(false);
		for (const name of ["ppt_doctor.py", "ppt_render.py", "ppt_unpack.py", "ppt_pack.py"]) {
			expect(existsSync(resolve(authoringScripts, name)), name).toBe(true);
			const wrapper = readFileSync(resolve(authoringScripts, name), "utf8");
			expect(wrapper, name).toContain("ppt-master");
			expect(wrapper, name).toContain("runpy.run_path");
			expect(wrapper.length, name).toBeLessThan(600);
		}
		expect(readFileSync(resolve(authoringScripts, "ppt_reader.py"), "utf8")).toContain("ppt-master");
		expect(readFileSync(resolve(authoringScripts, "ppt_run.py"), "utf8")).toContain("ppt-master");
	});

	it("authoring 不再声明新建演示文稿的默认路由，且无旧脚本路径", () => {
		const skill = readFileSync(resolve(process.cwd(), "agent/skills/ppt-authoring/SKILL.md"), "utf8");
		expect(skill).toContain("ppt-master");
		expect(skill).not.toContain("| **新建演示文稿**");
		const references = readdirSync(resolve(process.cwd(), "agent/skills/ppt-authoring/references"));
		for (const name of references) {
			const text = readFileSync(
				resolve(process.cwd(), "agent/skills/ppt-authoring/references", name),
				"utf8",
			);
			expect(text, name).not.toMatch(/SKILL_DIR\/scripts\/ppt_(doctor|render|unpack|pack)\.py/);
		}
	});

	it("ppt-master 主路由已接入 doctor 与导出后渲染验收", () => {
		for (const file of [
			"workflows/routing.md",
			"workflows/generate-pptx.md",
			"workflows/profiles/edit-native-pptx.md",
			"workflows/create-template.md",
			"workflows/profiles/quick-generate.md",
		]) {
			const text = readFileSync(resolve(process.cwd(), "agent/skills/ppt-master", file), "utf8");
			expect(text, file).toContain("ppt_doctor.py");
			expect(text, file).toContain("ppt_render.py");
		}
	});
});
