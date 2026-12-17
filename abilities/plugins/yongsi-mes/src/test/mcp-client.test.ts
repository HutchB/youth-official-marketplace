import type { PluginNetworkRequest, PluginNetworkResponse } from "@vetta-org/plugin-sdk";
import { describe, expect, it } from "vitest";
import { MesMcpClient, MesNetworkError, type MesNetworkPort } from "../domain/mcp-client.js";

function fakeNetwork(body: unknown, options: { ok?: boolean; status?: number; raw?: string } = {}) {
	const requests: PluginNetworkRequest[] = [];
	const port: MesNetworkPort = {
		request: async <T = unknown>(request: PluginNetworkRequest): Promise<PluginNetworkResponse<T>> => {
			requests.push(request);
			const response: PluginNetworkResponse<string> = {
				ok: options.ok ?? true,
				status: options.status ?? 200,
				statusText: options.status === 401 ? "Unauthorized" : "OK",
				headers: {},
				body: options.raw ?? JSON.stringify(body),
			};
			return response as unknown as PluginNetworkResponse<T>;
		},
	};
	return { port, requests };
}

const auth = { kind: "password", username: "admin", password: "secret" } as const;

describe("MesMcpClient", () => {
	it("posts JSON-RPC to <baseUrl>/mcp with the MES credential headers and text response type", async () => {
		const { port, requests } = fakeNetwork({ jsonrpc: "2.0", id: 1, result: { tools: [] } });
		const client = new MesMcpClient(port, "http://mes.local:8765/", auth);
		await client.listTools();
		expect(client.endpoint).toBe("http://mes.local:8765/mcp");
		expect(requests).toHaveLength(1);
		const request = requests[0];
		expect(request.url).toBe("http://mes.local:8765/mcp");
		expect(request.method).toBe("POST");
		expect(request.headers).toMatchObject({
			"X-MES-Username": "admin",
			"X-MES-Password": "secret",
			"Content-Type": "application/json",
			"X-MES-Client": "yongsi-mes",
			"X-MES-Client-Type": "mcp-plugin",
			"X-MES-Client-Version": "0.1.0",
			"X-MES-Client-Platform": "youth-desktop",
		});
		expect(request.headers?.["X-MES-Request-Id"]).toMatch(/^[0-9a-f-]{8,}$/i);
		// 宿主对非 JSON 的 200 响应在 json 模式下会抛错，SSE 必须按 text 取。
		expect(request.responseType).toBe("text");
		expect(request.body).toMatchObject({ type: "json", value: { method: "tools/list" } });
	});

	it("uses an Authorization Bearer header in token (SSO) mode", async () => {
		const { port, requests } = fakeNetwork({ jsonrpc: "2.0", id: 1, result: { tools: [] } });
		const client = new MesMcpClient(port, "http://mes.local", { kind: "token", token: "jwt-token" });
		await client.listTools();
		expect(requests[0].headers).toMatchObject({ Authorization: "Bearer jwt-token" });
		expect(requests[0].headers?.["X-MES-Username"]).toBeUndefined();
		expect(requests[0].headers?.["X-MES-Password"]).toBeUndefined();
	});

	it("parses tools/list results", async () => {
		const { port } = fakeNetwork({
			jsonrpc: "2.0",
			id: 1,
			result: {
				tools: [
					{ name: "query_stock", description: "查库存", inputSchema: { type: "object" }, annotations: { readOnlyHint: true } },
					{ bad: true },
				],
			},
		});
		const tools = await new MesMcpClient(port, "http://mes.local", auth).listTools();
		expect(tools).toHaveLength(1);
		expect(tools[0].name).toBe("query_stock");
	});

	it("accepts an SSE-encoded tool response", async () => {
		const sse = [
			'data: {"jsonrpc":"2.0","id":1,"result":{"content":[{"type":"text","text":"{\\"authenticated\\":true}"}],"structuredContent":{"authenticated":true},"isError":false}}',
			"",
		].join("\n");
		const { port } = fakeNetwork(null, { raw: sse });
		const result = await new MesMcpClient(port, "http://mes.local", auth).callTool("check_login", {});
		expect(result.structuredContent).toEqual({ authenticated: true });
		expect(result.isError).toBeUndefined();
	});

	it("normalizes content, structuredContent and isError from tools/call", async () => {
		const { port } = fakeNetwork({
			jsonrpc: "2.0",
			id: 1,
			result: {
				content: [{ type: "text", text: "写入操作未确认" }, { weird: 1 }],
				structuredContent: { code: 500 },
				isError: true,
			},
		});
		const result = await new MesMcpClient(port, "http://mes.local", auth).callTool("workorder_write", { action: "cancel" });
		expect(result.content).toEqual([{ type: "text", text: "写入操作未确认" }]);
		expect(result.structuredContent).toEqual({ code: 500 });
		expect(result.isError).toBe(true);
	});

	it("throws MesNetworkError on a non-2xx response", async () => {
		const { port } = fakeNetwork(null, { ok: false, status: 401, raw: "Unauthorized" });
		const error = await new MesMcpClient(port, "http://mes.local", auth).listTools().catch((reason: unknown) => reason);
		expect(error).toBeInstanceOf(MesNetworkError);
		// 错误里必须带实际请求的 MCP 地址，方便定位「服务地址填成前端端口」这类配置错误。
		expect((error as Error).message).toContain("HTTP 401");
		expect((error as Error).message).toContain("http://mes.local/mcp");
	});

	it("stamps each request with a unique request id and lets callers override the client identity", async () => {
		const { port, requests } = fakeNetwork({ jsonrpc: "2.0", id: 1, result: { tools: [] } });
		const client = new MesMcpClient(port, "http://mes.local", auth, {
			id: "other-erp",
			type: "mcp-external",
			version: "2.3.4",
			platform: "linux-cli",
		});
		await client.listTools().catch(() => undefined);
		await client.listTools().catch(() => undefined);
		expect(requests[0].headers).toMatchObject({
			"X-MES-Client": "other-erp",
			"X-MES-Client-Type": "mcp-external",
			"X-MES-Client-Version": "2.3.4",
			"X-MES-Client-Platform": "linux-cli",
		});
		expect(requests[0].headers?.["X-MES-Request-Id"]).not.toBe(requests[1].headers?.["X-MES-Request-Id"]);
	});

	it("uses incrementing request ids", async () => {
		const { port, requests } = fakeNetwork({ jsonrpc: "2.0", id: 1, result: { tools: [] } });
		const client = new MesMcpClient(port, "http://mes.local", auth);
		await client.listTools().catch(() => undefined);
		await client.listTools().catch(() => undefined);
		const ids = requests.map((request) => (request.body as { value: { id: number } }).value.id);
		expect(ids).toEqual([1, 2]);
	});
});
