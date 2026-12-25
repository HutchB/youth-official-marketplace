/**
 * 宿主工具名 → 画布工具（ /  的命名事实）。
 *
 * 宿主给插件 MCP 的 serverName 是 `plugin-<pluginId>-<localName>`，所以真实工具名是
 * `mcp__plugin-open-ai-canvas-open-ai-canvas__add_node`。曾经按
 * `mcp__open-ai-canvas__…` 注册，tool-call 卡一张都没出现。这些用例钉住两种前缀都能解析，
 * 并且注册名单覆盖全部画布工具。
 */
import { describe, expect, it } from "vitest";
import {
	CANVAS_TOOL_KINDS,
	CANVAS_TOOL_NAMES,
	CANVAS_TOOL_PREFIX,
	CANVAS_TOOL_PREFIX_PLUGIN,
	canvasToolHostNames,
	canvasToolIdentity,
} from "../domain/canvas-tool-kinds";

describe("canvas tool identity", () => {
	it("parses the host's plugin-scoped MCP prefix", () => {
		const identity = canvasToolIdentity(`${CANVAS_TOOL_PREFIX_PLUGIN}add_node`);
		expect(identity).toEqual({ tool: "add_node", kind: "mutate" });
	});

	it("still parses the legacy prefix", () => {
		expect(canvasToolIdentity(`${CANVAS_TOOL_PREFIX}run_generation`)).toEqual({
			tool: "run_generation",
			kind: "generate",
		});
	});

	it("keeps multi-word tool names intact", () => {
		expect(canvasToolIdentity(`${CANVAS_TOOL_PREFIX_PLUGIN}list_canvas_projects`)?.tool).toBe(
			"list_canvas_projects",
		);
	});

	it("ignores tools that are not ours", () => {
		expect(canvasToolIdentity("bash")).toBeNull();
		expect(canvasToolIdentity("mcp__other-server__add_node")).toBeNull();
	});

	it("registers both prefixes for every canvas tool", () => {
		for (const tool of CANVAS_TOOL_NAMES) {
			const names = canvasToolHostNames(tool);
			expect(names).toHaveLength(2);
			expect(names[0]).toBe(`${CANVAS_TOOL_PREFIX_PLUGIN}${tool}`);
			expect(names[1]).toBe(`${CANVAS_TOOL_PREFIX}${tool}`);
		}
	});

	it("classifies every declared tool", () => {
		for (const tool of CANVAS_TOOL_NAMES) {
			expect(CANVAS_TOOL_KINDS[tool]).toMatch(/^(mutate|generate|observe)$/);
		}
	});
});
