/**
 * 服务停止再启动会换一个新的 shim 进程：旧执行器里缓存的 token 与「模型已上报」
 * 标记必须失效，否则新 shim 的模型目录永远为空，画布侧看不到任何宿主模型。
 */
import { describe, expect, it, vi } from "vitest";
import { BridgeExecutor } from "../features/canvas-workspace/bridge-executor.ts";

describe("BridgeExecutor service state reset", () => {
	it("re-publishes host models after the service process is replaced", async () => {
		const requests: Array<{ path: string; method: string }> = [];
		const ctx = {
			services: {
				readDataFile: vi.fn(async () => JSON.stringify({ token: "x".repeat(40) })),
				request: vi.fn(async (_serviceId: string, request: { path: string; method: string }) => {
					requests.push({ path: request.path, method: request.method });
					return { ok: true, status: 200, statusText: "OK", headers: {}, body: { jobs: [] } };
				}),
			},
			ai: {
				listModels: vi.fn(async () => ({
					models: [{ modelKey: "host-model", name: "Host Model", provider: "youth", input: ["text"] }],
				})),
			},
		};
		const executor = new BridgeExecutor(ctx as never);
		const internals = executor as unknown as { tick(): Promise<void> };
		const modelPosts = () =>
			requests.filter((request) => request.method === "POST" && request.path === "/bridge/models").length;

		await internals.tick();
		await internals.tick();
		expect(modelPosts()).toBe(1);

		executor.resetServiceState();
		await internals.tick();
		expect(modelPosts()).toBe(2);
	});
});
