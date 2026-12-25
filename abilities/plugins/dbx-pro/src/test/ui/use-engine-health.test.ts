/**
 * 引擎健康状态的回归测试。
 *
 * 回归缺陷：dbx 引擎进程退出后，宿主服务停在 failed，插件把 "Service is not ready"
 * 当成启动中，并且只在面板首次挂载时拉起一次引擎、每 30 秒才复查一次，界面长期停在
 * "引擎启动中…"（侧边栏还显示过期的"引擎已连接"）。这里验证：
 * 1. 挂载时服务处于 failed，会自动重新拉起引擎并很快变为 ready；
 * 2. 已就绪的引擎中途掉线，下一次轮询会发现并自动重启恢复。
 */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createElement } from "react";
import RTL from "@testing-library/react";
import { bindEngineServices, type EngineHealth, type EngineServicesApi } from "../../shared/services/engine-client.ts";
import { useEngineHealth, type UseEngineHealthOptions } from "../../shared/hooks/use-engine-health.ts";
import { clearRuntime, setRuntime } from "../../runtime-contract.ts";

const { cleanup, render, screen, waitFor } = RTL;

type ServicePhase = "disabled" | "installing" | "starting" | "ready" | "stopping" | "stopped" | "failed";

const HEALTH: EngineHealth = {
	status: "ok",
	version: "0.0.20",
	protocol: 2,
	pid: 1,
	node: "test",
	platform: "win32-x64",
	uptimeMs: 1,
	auth: "disabled",
	pool: { size: 0, invalidations: 0, connections: [] },
	drivers: [],
};

let phase: ServicePhase = "failed";
let startCalls = 0;

function serviceStatus() {
	return {
		serviceId: "dbx-engine",
		phase,
		version: "0.0.20",
		installed: true,
		recentOutput: "",
	};
}

function installFakeRuntime(): void {
	phase = "failed";
	startCalls = 0;
	setRuntime({
		services: {
			getStatus: async (serviceId: string) => {
				assert.equal(serviceId, "dbx-engine");
				return serviceStatus();
			},
			start: async (serviceId: string) => {
				assert.equal(serviceId, "dbx-engine");
				startCalls += 1;
				phase = "ready";
				return serviceStatus();
			},
			install: async () => serviceStatus(),
			stop: async () => {
				phase = "stopped";
				return serviceStatus();
			},
			getPlatform: async () => ({ tag: "win32-x64" }),
		},
	});
	const api: EngineServicesApi = {
		request: async (_serviceId, request) => {
			if (phase !== "ready") throw new Error("Service is not ready: dbx-pro/dbx-engine");
			assert.equal(request.path, "/health");
			return {
				ok: true,
				status: 200,
				statusText: "OK",
				headers: {},
				body: { ok: true, data: HEALTH },
			};
		},
	};
	bindEngineServices(api);
}

function Probe(options?: UseEngineHealthOptions) {
	const status = useEngineHealth(options);
	return createElement("span", { "data-testid": "engine-state" }, `${status.state}|${status.version ?? ""}`);
}

afterEach(() => {
	cleanup();
	bindEngineServices(null);
	clearRuntime();
});

describe("useEngineHealth", () => {
	it("服务处于 failed 时自动拉起引擎，并快速进入 ready", async () => {
		installFakeRuntime();
		render(createElement(Probe, { startingPollMs: 20, readyPollMs: 20 }));
		await waitFor(
			() => {
				assert.equal(screen.getByTestId("engine-state").textContent, "ready|0.0.20");
			},
			{ timeout: 1_500, interval: 10 },
		);
		assert.ok(startCalls >= 1, "应当调用宿主 services.start 重新拉起失败的引擎");
	});

	it("已就绪的引擎掉线后会自动恢复，而不是一直停在启动中", async () => {
		installFakeRuntime();
		phase = "ready";
		render(createElement(Probe, { startingPollMs: 20, readyPollMs: 20 }));
		await waitFor(
			() => {
				assert.equal(screen.getByTestId("engine-state").textContent, "ready|0.0.20");
			},
			{ timeout: 1_000, interval: 10 },
		);

		// 模拟引擎进程被杀：宿主记录变为 failed，请求只返回 Service is not ready。
		phase = "failed";
		const before = startCalls;
		await waitFor(
			() => {
				assert.ok(startCalls > before, "掉线后应当触发一次重启");
				assert.equal(screen.getByTestId("engine-state").textContent, "ready|0.0.20");
			},
			{ timeout: 1_500, interval: 10 },
		);
	});
});