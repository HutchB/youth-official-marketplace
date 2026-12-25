import type { PluginNetworkRequest, PluginNetworkResponse } from "@vetta-org/plugin-sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MesRuntime, type MesRuntimePorts } from "../domain/mes-runtime.js";
import type { ToolResultText } from "../domain/tool-results.js";
import { PASSWORD_SECRET_KEY, DEVICE_AUTH_TOKEN_SECRET_KEY, SETTINGS_FILE } from "../domain/connection-settings.js";
import type { SettingsSecretsPort, SettingsStoragePort } from "../domain/connection-settings.js";

const RESULT_TEXT: ToolResultText = {
	writeAccepted: "ok",
	writeRejected: "no",
	callFailed: "fail",
	emptyRows: "empty",
	rows: (count) => `${count}`,
};

function jsonBody(value: unknown): string {
	return JSON.stringify(value);
}

function mcpResult(result: unknown): string {
	return jsonBody(result);
}

/**
 * 端到端 fake：设备授权 REST（/prod-api/device-auth/*）与 MCP（/mcp）共用一个网络端口，
 * 覆盖「授权成功 → 保存 token → Bearer 重连」这条用户主路径。
 */
interface FakeTokenEntry { status: number; body: Record<string, unknown>; }

function createNetwork(options: { tokenQueue: FakeTokenEntry[]; loginFails?: boolean }) {
	const requests: Array<{ url: string; headers: Record<string, string> }> = [];
	const network = {
		request: async <T = unknown>(request: PluginNetworkRequest): Promise<PluginNetworkResponse<T>> => {
			requests.push({ url: request.url, headers: request.headers ?? {} });
			if (request.url.endsWith("/mcp")) {
				const payload = (request.body as { value: { id: number; params: { name: string } } }).value;
				const tool = payload.params.name;
				// MCP 协议：tools/list 的 result 顶层就是 { tools }；tools/call 的 result 是工具结果。
				const result =
					tool === "check_login"
						? options.loginFails
							? {
									content: [],
									structuredContent: { authenticated: false, message: "MES 登录授权校验失败：token 已失效" },
									isError: false,
								}
							: {
									content: [],
									structuredContent: {
										authenticated: true,
										username: "admin",
										nick_name: "管理员",
										roles: ["admin"],
										server_version: "1.6.0",
									},
									isError: false,
								}
						: { tools: [{ name: "query_stock", inputSchema: { type: "object" } }] };
				return {
					ok: true,
					status: 200,
					statusText: "OK",
					headers: {},
					body: mcpResult({ jsonrpc: "2.0", id: payload.id, result }),
				} as unknown as PluginNetworkResponse<T>;
			}
			let data: unknown = null;
			if (request.url.includes("/oauth/device_authorization")) {
				data = {
					device_code: "device-runtime-1",
					user_code: "ABCD-2345",
					verification_uri: "http://39.106.67.57/device-auth/authorize",
					verification_uri_complete: "http://39.106.67.57/device-auth/authorize?user_code=ABCD-2345",
					expires_in: 300,
					interval: 2,
				};
			} else if (request.url.includes("/oauth/token")) {
				const entry = options.tokenQueue.shift() ?? { status: 400, body: { error: "authorization_pending" } };
				return (entry.status === 200
					? { ok: true, status: 200, statusText: "OK", headers: {}, body: entry.body }
					: { ok: false, status: entry.status, statusText: "Bad Request", headers: {}, body: entry.body }) as unknown as PluginNetworkResponse<T>;
			} else {
				throw new Error(`unexpected device auth url: ${request.url}`);
			}
			return { ok: true, status: 200, statusText: "OK", headers: {}, body: { code: 200, msg: "ok", data } } as unknown as PluginNetworkResponse<T>;
		},
	};
	return { network, requests };
}

function createPorts(network: MesNetworkFake) {
	const files = new Map<string, string>();
	const secrets = new Map<string, string>();
	const openedUrls: string[] = [];
	const storage: SettingsStoragePort = {
		readFile: async (path) => files.get(path) ?? null,
		writeFile: async (path, data) => {
			files.set(path, data);
			return { revision: 1 };
		},
	};
	const secretPort: SettingsSecretsPort = {
		get: async (key) => secrets.get(key),
		set: async (key, value) => {
			secrets.set(key, value);
		},
		delete: async (key) => {
			secrets.delete(key);
		},
	};
	const ports: Omit<MesRuntimePorts, "network" | "pluginVersion"> = {
		storage,
		secrets: secretPort,
		openWorkbench: () => undefined,
		openExternal: (url) => openedUrls.push(url),
		resultText: RESULT_TEXT,
	};
	return { files, secrets, openedUrls, ports };
}

type MesNetworkFake = ReturnType<typeof createNetwork>["network"];

async function settle(polls: number): Promise<void> {
	for (let index = 0; index < polls; index += 1) {
		await vi.advanceTimersByTimeAsync(2000);
	}
}

afterEach(() => {
	vi.useRealTimers();
});

describe("MesRuntime device auth", () => {
	it("completes device authorization, saves the token and reconnects with Bearer auth", async () => {
		vi.useFakeTimers();
		const { network, requests } = createNetwork({
			tokenQueue: [
				{ status: 400, body: { error: "authorization_pending" } },
				{ status: 200, body: { access_token: "device-auth-jwt", token_type: "Bearer", expires_in: 7200 } },
			],
		});
		const { files, secrets, openedUrls, ports } = createPorts(network);
		const runtime = new MesRuntime({ ...ports, network, pluginVersion: "0.1.0" });

		await runtime.initialize();
		expect(runtime.getSnapshot().state.status).toBe("unconfigured");

		await runtime.beginDeviceAuth("http://39.106.67.57");
		await settle(1);
		// 等待期间要能拿到 user_code 供用户与授权页比对（防钓鱼），状态灯进入「连接中」。
		expect(runtime.getSnapshot().state.status).toBe("connecting");
		expect(runtime.getSnapshot().state.deviceAuth).toMatchObject({ phase: "waiting", userCode: "ABCD-2345" });

		await settle(1);

		expect(openedUrls).toEqual(["http://39.106.67.57/device-auth/authorize?user_code=ABCD-2345"]);
		expect(runtime.getSnapshot().state.deviceAuth.phase).toBe("success");
		expect(runtime.getSnapshot().state.deviceAuth.userCode).toBeUndefined();
		expect(runtime.getSnapshot().state.status).toBe("connected");
		expect(runtime.getSnapshot().state.config.mode).toBe("deviceAuth");
		expect(secrets.get(DEVICE_AUTH_TOKEN_SECRET_KEY)).toBe("device-auth-jwt");
		expect(secrets.has(PASSWORD_SECRET_KEY)).toBe(false);
		expect(files.get(SETTINGS_FILE)).toContain('"mode": "deviceAuth"');

		const mcpCalls = requests.filter((request) => request.url.endsWith("/mcp"));
		expect(mcpCalls.length).toBeGreaterThanOrEqual(2);
		for (const call of mcpCalls) {
			expect(call.headers.Authorization).toBe("Bearer device-auth-jwt");
			expect(call.headers["X-MES-Username"]).toBeUndefined();
		}

		await runtime.disconnect();
		expect(secrets.has(DEVICE_AUTH_TOKEN_SECRET_KEY)).toBe(false);
		expect(runtime.getSnapshot().state.status).toBe("unconfigured");
	});

	it("persists the server URL entered beside the web URL before starting device authorization", async () => {
		vi.useFakeTimers();
		const { network, requests } = createNetwork({
			tokenQueue: [
				{ status: 400, body: { error: "authorization_pending" } },
				{ status: 200, body: { access_token: "device-auth-jwt" } },
			],
		});
		const { files, openedUrls, ports } = createPorts(network);
		const runtime = new MesRuntime({ ...ports, network, pluginVersion: "0.1.0" });
		await runtime.initialize();

		// 本地联调形态：MCP 在 127.0.0.1:8766，授权页走前端 dev server（与 MCP 不同源）。
		await runtime.beginDeviceAuth("http://localhost:8081", "http://127.0.0.1:8766/mcp");
		await settle(1);

		expect(requests.find((request) => request.url.includes("/oauth/device_authorization"))?.url).toBe(
			"http://localhost:8081/prod-api/oauth/device_authorization",
		);
		await settle(1);

		expect(runtime.getSnapshot().state.status).toBe("connected");
		const saved = JSON.parse(files.get(SETTINGS_FILE) ?? "{}");
		expect(saved).toMatchObject({ baseUrl: "http://127.0.0.1:8766", authUrl: "http://localhost:8081", mode: "deviceAuth" });
		// 授权页地址来自服务端下发的 verification_uri_complete（fake 固定为远端演示地址）。
		expect(openedUrls).toEqual(["http://39.106.67.57/device-auth/authorize?user_code=ABCD-2345"]);
		const mcpCalls = requests.filter((request) => request.url.endsWith("/mcp"));
		expect(mcpCalls.length).toBeGreaterThanOrEqual(2);
		for (const call of mcpCalls) {
			expect(call.url).toBe("http://127.0.0.1:8766/mcp");
		}
	});

	it("derives the web URL from the single server address without persisting the derived value", async () => {
		vi.useFakeTimers();
		const { network, requests } = createNetwork({
			tokenQueue: [
				{ status: 400, body: { error: "authorization_pending" } },
				{ status: 200, body: { access_token: "derived-jwt" } },
			],
		});
		const { files, ports } = createPorts(network);
		const runtime = new MesRuntime({ ...ports, network, pluginVersion: "0.1.3" });
		await runtime.initialize();

		// 正常部署形态：只填 MCP 服务地址，网页地址按同主机推导（去掉 :8765）。
		await runtime.beginDeviceAuth(undefined, "http://127.0.0.1:8765");
		await settle(1);

		expect(requests.find((request) => request.url.includes("/oauth/device_authorization"))?.url).toBe(
			"http://127.0.0.1/prod-api/oauth/device_authorization",
		);
		// 推导值不写回 settings.json：留空保持空串，下次仍自动推导。
		expect(JSON.parse(files.get(SETTINGS_FILE) ?? "{}")).toMatchObject({ baseUrl: "http://127.0.0.1:8765", authUrl: "" });
		await settle(1);
		expect(runtime.getSnapshot().state.status).toBe("connected");
		expect(runtime.getSnapshot().state.config.authUrl).toBe("");
		expect(JSON.parse(files.get(SETTINGS_FILE) ?? "{}").authUrl).toBe("");
	});

	it("reports a failed phase instead of success when the token is granted but the MCP reconnect fails", async () => {
		vi.useFakeTimers();
		const { network } = createNetwork({
			tokenQueue: [{ status: 200, body: { access_token: "expired-jwt" } }],
			loginFails: true,
		});
		const { files, secrets, ports } = createPorts(network);
		const runtime = new MesRuntime({ ...ports, network, pluginVersion: "0.1.0" });
		await runtime.initialize();

		await runtime.beginDeviceAuth("http://39.106.67.57");
		await settle(2);

		// 拿到 token 但 check_login 失败：状态灯是 error、授权态是 failed，绝不能显示「已连接」。
		expect(runtime.getSnapshot().state.status).toBe("error");
		expect(runtime.getSnapshot().state.deviceAuth.phase).toBe("failed");
		expect(runtime.getSnapshot().state.deviceAuth.message).toContain("token 已失效");
		expect(runtime.getSnapshot().state.error).toContain("token 已失效");
		// token 已经落库（下次启动可以直接重连），密码保持清空。
		expect(secrets.get(DEVICE_AUTH_TOKEN_SECRET_KEY)).toBe("expired-jwt");
		expect(secrets.has(PASSWORD_SECRET_KEY)).toBe(false);
		expect(JSON.parse(files.get(SETTINGS_FILE) ?? "{}").mode).toBe("deviceAuth");
	});

	it("keeps startup auto-reconnect failures in runtime state instead of rejecting toward the activation toast", async () => {
		const { network } = createNetwork({ tokenQueue: [], loginFails: true });
		const { files, secrets, ports } = createPorts(network);
		// 已保存过设备授权连接：模拟应用重启后的自动重连，token 已被服务端判定失效。
		files.set(
			SETTINGS_FILE,
			JSON.stringify({ baseUrl: "http://mes.local:8765", username: "", authUrl: "", mode: "deviceAuth", rememberPassword: false }),
		);
		secrets.set(DEVICE_AUTH_TOKEN_SECRET_KEY, "expired-jwt");
		const runtime = new MesRuntime({ ...ports, network, pluginVersion: "0.1.0" });

		// initialize 必须正常结束：激活路径据是否 reject 决定要不要弹全局错误 Toast，
		// 自动重连失败只留在 runtime 状态里，由工作台登录卡展示并引导重新授权。
		await expect(runtime.initialize()).resolves.toBeUndefined();
		expect(runtime.getSnapshot().state.status).toBe("error");
		expect(runtime.getSnapshot().state.error).toContain("token 已失效");
		expect(runtime.hasDeviceAuthToken).toBe(true);
	});
});

describe("MesRuntime refresh", () => {
	it("clears a failed authorization back to a clean login card", async () => {
		vi.useFakeTimers();
		const { network } = createNetwork({
			tokenQueue: [{ status: 400, body: { error: "access_denied" } }],
		});
		const { ports } = createPorts(network);
		const runtime = new MesRuntime({ ...ports, network, pluginVersion: "0.1.11" });
		await runtime.initialize();

		await runtime.beginDeviceAuth("http://39.106.67.57");
		await settle(1);
		expect(runtime.getSnapshot().state.deviceAuth).toMatchObject({ phase: "failed", message: "access_denied" });

		await runtime.refreshConnection();
		expect(runtime.getSnapshot().state.deviceAuth).toEqual({ phase: "idle" });
		expect(runtime.getSnapshot().state.error).toBeNull();
		expect(runtime.getSnapshot().state.status).toBe("unconfigured");
	});

	it("cancels a waiting authorization on refresh, clears the user code and stops polling", async () => {
		vi.useFakeTimers();
		const { network, requests } = createNetwork({ tokenQueue: [] });
		const { ports } = createPorts(network);
		const runtime = new MesRuntime({ ...ports, network, pluginVersion: "0.1.11" });
		await runtime.initialize();

		await runtime.beginDeviceAuth("http://39.106.67.57");
		await settle(1);
		expect(runtime.getSnapshot().state.deviceAuth).toMatchObject({ phase: "waiting", userCode: "ABCD-2345" });
		expect(runtime.getSnapshot().state.status).toBe("connecting");

		await runtime.refreshConnection();
		expect(runtime.getSnapshot().state.deviceAuth).toEqual({ phase: "idle" });
		expect(runtime.getSnapshot().state.status).toBe("unconfigured");
		expect(runtime.getSnapshot().state.error).toBeNull();

		const tokenRequestsBefore = requests.filter((request) => request.url.includes("/oauth/token")).length;
		await settle(4);
		expect(requests.filter((request) => request.url.includes("/oauth/token")).length).toBe(tokenRequestsBefore);
	});

	it("clears stale results and reconnects with the saved credentials on refresh", async () => {
		const networkOptions: { tokenQueue: FakeTokenEntry[]; loginFails?: boolean } = { tokenQueue: [], loginFails: true };
		const { network } = createNetwork(networkOptions);
		const { files, secrets, ports } = createPorts(network);
		files.set(
			SETTINGS_FILE,
			JSON.stringify({ baseUrl: "http://mes.local:8765", username: "", authUrl: "", mode: "deviceAuth", rememberPassword: false }),
		);
		secrets.set(DEVICE_AUTH_TOKEN_SECRET_KEY, "saved-jwt");
		const runtime = new MesRuntime({ ...ports, network, pluginVersion: "0.1.11" });
		await runtime.initialize();
		expect(runtime.getSnapshot().state.status).toBe("error");
		expect(runtime.getSnapshot().state.error).toContain("token 已失效");

		const cacheId = runtime.results.put({ ok: true, tool: "query_stock", action: "query", data: null });
		// 服务端恢复：刷新按已保存的 token 重连成功，旧结果缓存被清空。
		networkOptions.loginFails = false;
		await runtime.refreshConnection();
		expect(runtime.getSnapshot().state.status).toBe("connected");
		expect(runtime.getSnapshot().state.error).toBeNull();
		expect(runtime.getSnapshot().state.login?.username).toBe("admin");
		expect(runtime.results.get(cacheId)).toBeUndefined();
	});

	it("clears dashboard data, tools and login state when the refresh retry fails again", async () => {
		const networkOptions: { tokenQueue: FakeTokenEntry[]; loginFails?: boolean } = { tokenQueue: [], loginFails: false };
		const { network } = createNetwork(networkOptions);
		const { files, secrets, ports } = createPorts(network);
		files.set(
			SETTINGS_FILE,
			JSON.stringify({ baseUrl: "http://mes.local:8765", username: "admin", authUrl: "", mode: "password", rememberPassword: true }),
		);
		secrets.set(PASSWORD_SECRET_KEY, "saved-pw");
		const runtime = new MesRuntime({ ...ports, network, pluginVersion: "0.1.11" });
		await runtime.initialize();
		expect(runtime.getSnapshot().state.status).toBe("connected");
		expect(runtime.getSnapshot().state.tools.length).toBeGreaterThan(0);

		const cacheId = runtime.results.put({ ok: true, tool: "query_stock", action: "query", data: null });
		networkOptions.loginFails = true;
		await expect(runtime.refreshConnection()).rejects.toThrow();

		const snapshot = runtime.getSnapshot();
		expect(snapshot.state.status).toBe("error");
		expect(snapshot.state.error).toContain("token 已失效");
		expect(snapshot.state.login).toBeNull();
		expect(snapshot.state.tools).toEqual([]);
		expect(snapshot.overview).toBeNull();
		expect(snapshot.refreshedAt).toBeNull();
		expect(runtime.results.get(cacheId)).toBeUndefined();
	});
});
