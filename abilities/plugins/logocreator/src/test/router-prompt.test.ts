// @vitest-environment node
import { describe, expect, it } from "vitest";
import { ROUTER_BLOCK_ID } from "../features/canvas/router-prompt";

/**
 * 宿主只允许 `agent.systemPrompt.write` 插件写 `plugin.<pluginId>.*` 的 block。
 * 之前用 `logocreator:router`，每次 Turn 都被宿主拒绝并跳过整个 router provider。
 */
describe("router prompt block id", () => {
	it("uses the plugin namespace required by the host", () => {
		expect(ROUTER_BLOCK_ID).toBe("plugin.logocreator.router");
	});
});