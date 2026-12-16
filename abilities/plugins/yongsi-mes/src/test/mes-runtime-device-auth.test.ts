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

function createNetwork(options: { tokenQueue: FakeTokenEntry[] }) {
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
						? {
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
		// 等待期间要能拿到 user_code 供用户与授权页比对（防钓鱼）。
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
});
