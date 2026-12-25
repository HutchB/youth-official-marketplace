import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { presentTool, EXPANDABLE_FAMILIES } from "../src/features/scan-console/tool-presentation";
import { SERVICE_TOOL_NAMES } from "../src/agent/strix-tools";

/**
 * 逐工具渲染：与上游 `internal/render/*` 对齐的那一层。
 *
 * 上游给 24 种工具各写了一个渲染器；本插件用 12 个家族覆盖这 35 个工具，未登记的落到
 * generic（上游的 `_render_default_tool_widget`）。这条测试守两件事：
 *  1. 35 个工具**全部**有落点，没有一个悄悄退回 generic 还以为自己特制过；
 *  2. 每个家族的字形与色调是固定的，不随调用漂移。
 */

describe("tool families", () => {
	// 上游源码只在维护者本机/CI 显式提供时用于对照；缺失时跳过这一条外部断言，
	// 其余家族映射、覆盖与展开规则仍照常执行。
	const upstreamRegistryPath =
		process.env.STRIX_UPSTREAM_REGISTRY ??
		"D:/open-source-projects/strix/strix/interface/tui/internal/render/registry.go";
	const upstreamRegistry = existsSync(upstreamRegistryPath) ? readFileSync(upstreamRegistryPath, "utf8") : undefined;

	it("maps every tool this plugin serves (except deliberate generics)", () => {
		const generic = SERVICE_TOOL_NAMES.filter((name) => presentTool(name).family === "generic");
		// 1.0.10：沙箱与环境各自独立成家族；只剩 MCP 连接列表还是通用形状——
		// 它本来就是一串名字，给不了第二种画法。
		expect(new Set(generic)).toEqual(new Set(["strix_mcp"]));
	});

	it("uses the glyph vocabulary upstream uses for the same families", () => {
		// 上游 file_edit.go / image.go 用 ◇，notes.go 用 ✎，coverage.go 用 → + 结果色。
		expect(presentTool("strix_patch").glyph).toBe("◇");
		expect(presentTool("strix_view_image").glyph).toBe("◇");
		expect(presentTool("strix_note_create").title).toBe("note");
		expect(presentTool("strix_coverage_record").tone).toBe("emerald");
		expect(presentTool("strix_file_finding").tone).toBe("red");
	});

	it("falls back to the upstream generic shape for an unknown tool", () => {
		const look = presentTool("strix_something_new");
		expect(look.family).toBe("generic");
		expect(look.glyph).toBe("→");
		expect(look.title).toBe("strix_something_new");
	});

	it("only expands families whose output is evidence, not JSON", () => {
		for (const family of EXPANDABLE_FAMILIES) {
			// 预算 / 历史 / 新鲜度 / 花名册的内容本身就是"给读者看的账"，值得展开。
			expect(["exec", "patch", "browser", "proxy", "report", "budget", "history", "freshness", "team"]).toContain(family);
		}
		// 计划/覆盖/笔记的结果是台账状态，已经在侧栏里；展开它只会重复。
		expect(presentTool("strix_todo_create").expandable).toBe(false);
		expect(presentTool("strix_exec").expandable).toBe(true);
	});

	it("stays honest about upstream's renderer count", () => {
		// 上游注册表里的键（去掉状态词）就是“它有几种专属画法”。
		if (upstreamRegistry) {
			const keys = [...upstreamRegistry.matchAll(/"([a-z_]+)":/g)]
				.map((match) => match[1])
				.filter((key) => !["completed", "failed", "error", "running"].includes(key));
			expect(keys.length).toBeGreaterThanOrEqual(20);
		}
		// 我们不是复制 24 个渲染器，而是 20 个家族 + generic（1.0.10：沙箱/环境从 generic 里分出来，
		// 新增预算/历史/新鲜度/花名册）。家族数必须**少于**工具数：一对一复制就失去了家族化的意义。
		const families = new Set(SERVICE_TOOL_NAMES.map((name) => presentTool(name).family));
		expect(families.size).toBe(21);
		expect(families.size).toBeLessThan(SERVICE_TOOL_NAMES.length);
	});
});
