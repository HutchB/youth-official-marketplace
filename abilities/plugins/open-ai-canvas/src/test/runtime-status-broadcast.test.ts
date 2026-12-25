/**
 * 服务日志追加会以「同 phase 的 status 广播」到达插件。
 * 这类广播只更新 recentOutput，不是新的就绪转换；修复前每条日志都会重新探测 shim
 * 并触发功能/策略/模型同步，请求又可能产生新日志，形成请求风暴与界面闪烁。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { CanvasController, type CanvasState } from "../runtime.ts";
import { SERVICE_ID } from "../runtime-contract.ts";

type ControllerInternals = {
	state: CanvasState;
	handleStatusChange(status: { serviceId: string; phase: string; recentOutput?: string }): Promise<void>;
	applyReady(): void;
};

function createController(): CanvasController {
	const ctx = {
		services: {
			connection: vi.fn(async () => ({ baseUrl: "http://127.0.0.1:47810" })),
			getStatus: vi.fn(),
			onStatusChange: vi.fn(() => ({ dispose() {} })),
		},
		i18n: { t: (key: string) => key },
	};
	return new CanvasController(ctx as never);
}

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("CanvasController service status broadcasts", () => {
	it("does not refetch or re-run ready side effects for output-only status broadcasts", async () => {
		const controller = createController();
		const internals = controller as unknown as ControllerInternals;
		internals.state = { ...internals.state, phase: "running" };
		const fetchSpy = vi.fn(() => {
			throw new Error("unexpected fetch");
		});
		vi.stubGlobal("fetch", fetchSpy);

		for (let index = 0; index < 25; index += 1) {
			await internals.handleStatusChange({
				serviceId: SERVICE_ID,
				phase: "ready",
				recentOutput: `canvas log line ${index}`,
			});
		}

		expect(fetchSpy).not.toHaveBeenCalled();
		expect(internals.state.phase).toBe("running");
		expect(internals.state.log).toContain("canvas log line 24");
	});

	it("keeps applyReady idempotent once the plugin is already running", () => {
		const controller = createController();
		const internals = controller as unknown as ControllerInternals;
		internals.state = { ...internals.state, phase: "running" };
		const fetchSpy = vi.fn();
		vi.stubGlobal("fetch", fetchSpy);

		internals.applyReady();
		internals.applyReady();

		expect(fetchSpy).not.toHaveBeenCalled();
		expect(internals.state.phase).toBe("running");
	});

	it("resets phase and bridge metrics when stopped from the workbench", async () => {
		const ctx = {
			services: {
				getStatus: vi.fn(async () => ({ phase: "ready" })),
				stop: vi.fn(async () => ({ phase: "stopped" })),
				connection: vi.fn(async () => ({ baseUrl: "http://127.0.0.1:47810" })),
				onStatusChange: vi.fn(() => ({ dispose() {} })),
			},
			i18n: { t: (key: string) => key },
		};
		const controller = new CanvasController(ctx as never);
		const internals = controller as unknown as { state: CanvasState };
		internals.state = {
			...internals.state,
			phase: "running",
			bridge: { executorOnline: true, models: 33, busy: false },
		};

		await controller.stop();

		expect(ctx.services.stop).toHaveBeenCalledWith(SERVICE_ID);
		expect(internals.state.phase).toBe("idle");
		expect(internals.state.bridge.executorOnline).toBe(false);
		expect(internals.state.bridge.models).toBe(0);
	});
});
