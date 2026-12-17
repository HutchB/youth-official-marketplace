import type { PluginNetworkRequest, PluginNetworkResponse } from "@vetta-org/plugin-sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MesNetworkPort } from "../domain/mcp-client.js";
import { MesDeviceAuthFlow, type MesDeviceAuthPorts } from "../domain/mes-device-auth.js";

const POLL_MS = 2000;
const SLOW_MS = POLL_MS + 5000;

interface RecordedRequest {
	url: string;
	method: string;
	body?: unknown;
}

interface FakeTokenResponse {
	status: number;
	body: Record<string, unknown>;
	throw?: boolean;
}

/** 按 URL 分发：device_authorization 固定成功，/oauth/token 按队列返回标准响应。 */
function createNetwork(tokenQueue: FakeTokenResponse[] = []) {
	const requests: RecordedRequest[] = [];
	const port: MesNetworkPort = {
		request: async <T = unknown>(request: PluginNetworkRequest): Promise<PluginNetworkResponse<T>> => {
			requests.push({
				url: request.url,
				method: request.method ?? "GET",
				body: (request.body as { value?: unknown } | undefined)?.value,
			});
			if (request.url.includes("/oauth/device_authorization")) {
				return ok({
					device_code: "device-1",
					user_code: "ABCD-2345",
					verification_uri: "http://39.106.67.57/device-auth/authorize",
					verification_uri_complete: "http://39.106.67.57/device-auth/authorize?user_code=ABCD-2345",
					expires_in: 300,
					interval: 2,
				});
			}
			if (request.url.includes("/oauth/token")) {
				const entry = tokenQueue.shift();
				if (!entry) throw new Error("unexpected extra token poll");
				if (entry.throw) throw new Error("network down");
				return (entry.status === 200
					? { ok: true, status: 200, statusText: "OK", headers: {}, body: entry.body }
					: { ok: false, status: entry.status, statusText: "Bad Request", headers: {}, body: entry.body }) as unknown as PluginNetworkResponse<T>;
			}
			return { ok: false, status: 404, statusText: "Not Found", headers: {}, body: null } as unknown as PluginNetworkResponse<T>;
		},
	};
	return { port, requests };
}

/** 后端标准契约：RFC 8628 响应直接返回载荷（无若依 AjaxResult 包裹）。 */
function ok(data: unknown) {
	return {
		ok: true,
		status: 200,
		statusText: "OK",
		headers: {},
		body: data,
	} as unknown as PluginNetworkResponse<never>;
}

function createPorts(network: MesNetworkPort) {
	const openedUrls: string[] = [];
	const phases: Array<{ phase: string; message?: string }> = [];
	const codes: string[] = [];
	const tokens: Array<{ token: string; webUrl: string }> = [];
	const ports: MesDeviceAuthPorts = {
		network,
		openExternal: (url) => openedUrls.push(url),
		onPhase: (phase, message) => phases.push({ phase, message }),
		onCode: (userCode) => codes.push(userCode),
		onToken: async (token, webUrl) => {
			tokens.push({ token, webUrl });
		},
	};
	return { ports, openedUrls, phases, codes, tokens };
}

async function settle(...delays: number[]): Promise<void> {
	for (const delay of delays) {
		await vi.advanceTimersByTimeAsync(delay);
	}
}

afterEach(() => {
	vi.useRealTimers();
});

describe("MesDeviceAuthFlow (RFC 8628)", () => {
	it("posts the device authorization request, opens verification_uri_complete and polls the token endpoint", async () => {
		vi.useFakeTimers();
		const { port, requests } = createNetwork([
			{ status: 400, body: { error: "authorization_pending" } },
			{ status: 400, body: { error: "slow_down" } },
			{ status: 200, body: { access_token: "jwt-token", token_type: "Bearer", expires_in: 7200 } },
		]);
		const { ports, openedUrls, phases, codes, tokens } = createPorts(port);
		const flow = new MesDeviceAuthFlow(ports);

		flow.start("http://39.106.67.57");
		await settle(POLL_MS, POLL_MS, SLOW_MS);

		expect(requests[0]).toMatchObject({ method: "POST", url: "http://39.106.67.57/prod-api/oauth/device_authorization" });
		expect(requests[0].body).toMatchObject({
			client_id: "yongsi-mes",
			client_name: "涌思&城资MES",
			platform: "youth-desktop",
			purpose: "插件登录并调用涌思&城资MES 工具",
		});
		expect(openedUrls).toEqual(["http://39.106.67.57/device-auth/authorize?user_code=ABCD-2345"]);
		expect(codes).toEqual(["ABCD-2345"]);
		expect(requests.filter((request) => request.url.includes("/oauth/token")).map((request) => (request.body as { grant_type: string }).grant_type)).toEqual([
			"urn:ietf:params:oauth:grant-type:device_code",
			"urn:ietf:params:oauth:grant-type:device_code",
			"urn:ietf:params:oauth:grant-type:device_code",
		]);
		expect(phases.map((entry) => entry.phase)).toEqual(["waiting", "success"]);
		expect(tokens).toEqual([{ token: "jwt-token", webUrl: "http://39.106.67.57" }]);
	});

	it("accepts a legacy AjaxResult-wrapped device authorization payload", async () => {
		vi.useFakeTimers();
		const { port, requests } = createNetwork([]);
		// 老网关把标准载荷包进 {code,msg,data}；createNetwork 的 token 队列为空，
		// 首个轮询会抛错终止流程，这里只验证 device_authorization 的包裹兼容。
		const wrapped = vi.spyOn(port, "request");
		wrapped.mockImplementationOnce(async () =>
			({
				ok: true,
				status: 200,
				statusText: "OK",
				headers: {},
				body: {
					code: 200,
					msg: "操作成功",
					data: { device_code: "device-1", user_code: "ABCD-2345", expires_in: 300, interval: 2 },
				},
			}) as unknown as never,
		);
		const { ports, openedUrls, phases, codes, tokens } = createPorts(port);
		const flow = new MesDeviceAuthFlow(ports);

		flow.start("http://39.106.67.57");
		await settle(POLL_MS);

		expect(codes).toEqual(["ABCD-2345"]);
		expect(openedUrls).toEqual(["http://39.106.67.57/device-auth/authorize?user_code=ABCD-2345"]);
		expect(phases[0]?.phase).toBe("waiting");
		expect(tokens).toEqual([]);
	});

	it("surfaces the backend error message when the gateway returns AjaxResult.error", async () => {
		vi.useFakeTimers();
		const { port } = createNetwork([]);
		const failing = vi.spyOn(port, "request");
		failing.mockImplementation(async () =>
			({
				ok: false,
				status: 500,
				statusText: "Internal Server Error",
				headers: {},
				body: {
					code: 500,
					msg: "Handler dispatch failed; nested exception is java.lang.OutOfMemoryError: Java heap space",
				},
			}) as unknown as never,
		);
		const { ports, phases } = createPorts(port);
		const flow = new MesDeviceAuthFlow(ports);

		flow.start("http://39.106.67.57");
		await settle(POLL_MS);

		const failed = phases.find((entry) => entry.phase === "failed");
		expect(failed?.message).toBe(
			"Handler dispatch failed; nested exception is java.lang.OutOfMemoryError: Java heap space",
		);
	});

	it("treats slow_down by extending the poll interval", async () => {
		vi.useFakeTimers();
		const { port, requests } = createNetwork([
			{ status: 400, body: { error: "slow_down" } },
			{ status: 200, body: { access_token: "late-token" } },
		]);
		const { ports, phases, tokens } = createPorts(port);
		const flow = new MesDeviceAuthFlow(ports);

		flow.start("http://39.106.67.57");
		await settle(POLL_MS);
		// slow_down 后间隔变为 2s+5s：+2s 不应产生第二次轮询
		await settle(POLL_MS);
		expect(requests.filter((request) => request.url.includes("/oauth/token"))).toHaveLength(1);
		await settle(5000);
		expect(phases.at(-1)?.phase).toBe("success");
		expect(tokens).toEqual([{ token: "late-token", webUrl: "http://39.106.67.57" }]);
	});

	it("reports expired_token and access_denied as terminal phases", async () => {
		vi.useFakeTimers();
		const expired = createNetwork([{ status: 400, body: { error: "expired_token" } }]);
		const expiredPorts = createPorts(expired.port);
		new MesDeviceAuthFlow(expiredPorts.ports).start("http://39.106.67.57");
		await settle(POLL_MS);
		expect(expiredPorts.phases.at(-1)?.phase).toBe("expired");

		const denied = createNetwork([{ status: 400, body: { error: "access_denied" } }]);
		const deniedPorts = createPorts(denied.port);
		new MesDeviceAuthFlow(deniedPorts.ports).start("http://39.106.67.57");
		await settle(POLL_MS);
		expect(deniedPorts.phases.at(-1)?.phase).toBe("failed");
		expect(deniedPorts.phases.at(-1)?.message).toBe("access_denied");
	});

	it("retries transient network errors instead of failing the whole flow", async () => {
		vi.useFakeTimers();
		const { port, requests } = createNetwork([
			{ status: 400, body: {}, throw: true },
			{ status: 400, body: {}, throw: true },
			{ status: 200, body: { access_token: "late-token" } },
		]);
		const { ports, phases, tokens } = createPorts(port);
		const flow = new MesDeviceAuthFlow(ports);

		flow.start("http://39.106.67.57");
		await settle(POLL_MS, POLL_MS, POLL_MS);

		expect(phases.at(-1)?.phase).toBe("success");
		expect(tokens).toEqual([{ token: "late-token", webUrl: "http://39.106.67.57" }]);
		expect(requests.filter((request) => request.url.includes("/oauth/token"))).toHaveLength(3);
	});

	it("surfaces device authorization failures as a failed phase", async () => {
		vi.useFakeTimers();
		const failingPort: MesNetworkPort = {
			request: async <T = unknown>(): Promise<PluginNetworkResponse<T>> =>
				({
					ok: true,
					status: 200,
					statusText: "OK",
					headers: {},
					body: { code: 500, msg: "设备授权服务不可用" },
				}) as unknown as PluginNetworkResponse<T>,
		};
		const { ports, phases } = createPorts(failingPort);
		const flow = new MesDeviceAuthFlow(ports);

		flow.start("http://39.106.67.57");
		await settle(POLL_MS);

		expect(phases.at(-1)?.phase).toBe("failed");
		expect(phases.at(-1)?.message).toContain("设备授权服务不可用");
	});

	it("surfaces the failed device authorization URL when the network rejects", async () => {
		vi.useFakeTimers();
		const failingPort: MesNetworkPort = {
			request: async <T = unknown>(): Promise<PluginNetworkResponse<T>> => {
				throw new Error("ERR_CONNECTION_REFUSED");
			},
		};
		const { ports, phases } = createPorts(failingPort);
		new MesDeviceAuthFlow(ports).start("http://127.0.0.1");
		await settle(POLL_MS);

		const failed = phases.find((entry) => entry.phase === "failed");
		expect(failed?.message).toContain("http://127.0.0.1/prod-api/oauth/device_authorization");
		expect(failed?.message).toContain("ERR_CONNECTION_REFUSED");
	});

	it("cancel stops polling and resets the phase to idle", async () => {
		vi.useFakeTimers();
		const { port, requests } = createNetwork([{ status: 400, body: { error: "authorization_pending" } }]);
		const { ports, phases, tokens } = createPorts(port);
		const flow = new MesDeviceAuthFlow(ports);

		flow.start("http://39.106.67.57");
		await vi.advanceTimersByTimeAsync(POLL_MS);
		flow.cancel();
		await settle(POLL_MS, POLL_MS);

		expect(phases.at(-1)?.phase).toBe("idle");
		expect(tokens).toEqual([]);
		// 取消后的轮询请求不会继续发出（1 次 device_authorization + 1 次 token）。
		expect(requests.filter((request) => request.url.includes("/oauth/"))).toHaveLength(2);
	});
});
