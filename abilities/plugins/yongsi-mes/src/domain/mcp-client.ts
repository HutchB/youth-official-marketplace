import type { PluginNetworkRequest, PluginNetworkResponse } from "@vetta-org/plugin-sdk";
import { MesRpcError, parseJsonRpcMessages, pickResult } from "./json-rpc.js";
import type { MesTool, MesToolResult } from "./mes-types.js";

/** 宿主网络 API 的最小切面，便于测试注入 fake。 */
export interface MesNetworkPort {
	request<T = unknown>(request: PluginNetworkRequest): Promise<PluginNetworkResponse<T>>;
}

/**
 * MCP 鉴权二选一：
 * - `password`：账号密码头，MCP 服务端代登录并缓存 token；
 * - `token`：设备授权换来的 MES JWT，`Authorization: Bearer` 直传（插件不保存密码）。
 */
export type MesAuth =
	| { kind: "password"; username: string; password: string }
	| { kind: "token"; token: string };

/** 客户端身份：随每个 MCP 请求发给网关，用于审计区分「MCP 调用」与系统内正常接口调用。 */
export interface MesClientInfo {
	/** 稳定机器标识，ASCII 小写 slug，如 `yongsi-mes`。 */
	id: string;
	/** 调用方式类别：`mcp-plugin` / `mcp-external` / `web` / `system`。 */
	type: string;
	/** 客户端版本（插件版本号）。 */
	version: string;
	/** 运行平台，如 `youth-desktop`。 */
	platform: string;
}

export const DEFAULT_MES_CLIENT: MesClientInfo = {
	id: "yongsi-mes",
	type: "mcp-plugin",
	version: "0.1.0",
	platform: "youth-desktop",
};

export function createRequestId(): string {
	const uuid = globalThis.crypto?.randomUUID?.();
	if (uuid) return uuid;
	return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export class MesNetworkError extends Error {
	constructor(
		readonly status: number,
		message: string,
	) {
		super(message);
		this.name = "MesNetworkError";
	}
}

/**
 * 面向 KTG-MES MCP 服务的轻量 JSON-RPC 客户端。
 *
 * 服务是无状态 Streamable HTTP：每次 POST 带鉴权头即可，不需要会话握手；
 * 响应可能是纯 JSON 也可能是 SSE 文本，统一交给 `parseJsonRpcMessages` 处理。
 */
export class MesMcpClient {
	private nextId = 1;

	constructor(
		private readonly network: MesNetworkPort,
		readonly baseUrl: string,
		private readonly auth: MesAuth,
		private readonly client: MesClientInfo = DEFAULT_MES_CLIENT,
	) {}

	get endpoint(): string {
		return `${this.baseUrl.replace(/\/+$/, "")}/mcp`;
	}

	/** 鉴权头只存在于本次请求内存：账号密码不落盘；设备授权 token 来自加密凭据库。 */
	authHeaders(): Record<string, string> {
		if (this.auth.kind === "token") {
			return { Authorization: `Bearer ${this.auth.token}` };
		}
		return {
			"X-MES-Username": this.auth.username,
			"X-MES-Password": this.auth.password,
		};
	}

	/** 客户端身份与追踪头：让 MES 网关/后台把这次调用标记为 MCP 来源并归属到具体客户端。 */
	clientHeaders(requestId: string): Record<string, string> {
		return {
			"X-MES-Client": this.client.id,
			"X-MES-Client-Type": this.client.type,
			"X-MES-Client-Version": this.client.version,
			"X-MES-Client-Platform": this.client.platform,
			"X-MES-Request-Id": requestId,
		};
	}

	async listTools(): Promise<MesTool[]> {
		const result = await this.request("tools/list", {});
		const tools = (result as { tools?: unknown }).tools;
		if (!Array.isArray(tools)) {
			throw new MesRpcError(-32603, "MES tools/list returned no tools array", result);
		}
		return tools.filter(isTool);
	}

	async callTool(name: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<MesToolResult> {
		const result = await this.request("tools/call", { name, arguments: args }, signal);
		return normalizeToolResult(result);
	}

	private async request(method: string, params: Record<string, unknown>, signal?: AbortSignal): Promise<unknown> {
		const id = this.nextId++;
		const payload = { jsonrpc: "2.0" as const, id, method, params };
		let response: PluginNetworkResponse<string>;
		try {
			response = await this.network.request<string>({
				url: this.endpoint,
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Accept: "application/json, text/event-stream",
					...this.authHeaders(),
					...this.clientHeaders(createRequestId()),
				},
				body: { type: "json", value: payload },
				// 宿主对非 JSON 的 200 响应在 responseType=json 下会抛错，SSE 必须按 text 取。
				responseType: "text",
				timeoutMs: 60_000,
			});
		} catch (error) {
			signal?.throwIfAborted();
			throw error;
		}
		signal?.throwIfAborted();
		if (!response.ok) {
			throw new MesNetworkError(
				response.status,
				`MES MCP 请求失败：HTTP ${response.status} ${response.statusText}（POST ${this.endpoint}）`.trim(),
			);
		}
		return pickResult(parseJsonRpcMessages(response.body), id);
	}
}

function isTool(value: unknown): value is MesTool {
	return typeof value === "object" && value !== null && typeof Reflect.get(value, "name") === "string";
}

/**
 * 服务端把「业务失败 / 校验错误 / 未确认写入」都表达为 `isError: true` 的 result，
 * 而不是 JSON-RPC error；这里只做形状归一，业务判断留给 `tool-results.ts`。
 */
function normalizeToolResult(result: unknown): MesToolResult {
	if (typeof result !== "object" || result === null) {
		return { content: [{ type: "text", text: String(result) }] };
	}
	const record = result as { content?: unknown; structuredContent?: unknown; isError?: unknown };
	const content = Array.isArray(record.content)
		? record.content.filter(
				(item): item is MesToolResult["content"][number] =>
					typeof item === "object" && item !== null && typeof Reflect.get(item, "type") === "string",
			)
		: [];
	return {
		content,
		...(typeof record.structuredContent === "object" && record.structuredContent !== null
			? { structuredContent: record.structuredContent as Record<string, unknown> }
			: {}),
		...(record.isError === true ? { isError: true } : {}),
	};
}
