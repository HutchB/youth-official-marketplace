/**
 * JSON-RPC 2.0 响应解析。宿主网络层对非 JSON 的 200 响应会直接抛 `invalid-json`，
 * 所以客户端一律以 text 取回 body，再在这里兼容「纯 JSON」与「SSE 流」两种形态。
 */

export interface JsonRpcError {
	code: number;
	message: string;
	data?: unknown;
}

export interface JsonRpcResponse {
	jsonrpc: "2.0";
	id?: number | string | null;
	result?: unknown;
	error?: JsonRpcError;
}

export class MesRpcError extends Error {
	constructor(
		readonly code: number,
		message: string,
		readonly data?: unknown,
	) {
		super(message);
		this.name = "MesRpcError";
	}
}

/** 从 SSE 文本里抽出所有 `data:` 载荷；多行 data 按 SSE 规范用 `\n` 拼接。 */
export function extractSsePayloads(text: string): string[] {
	const payloads: string[] = [];
	let current: string[] = [];
	const flush = (): void => {
		if (current.length > 0) payloads.push(current.join("\n"));
		current = [];
	};
	for (const rawLine of text.split(/\r?\n/)) {
		if (rawLine.length === 0) {
			flush();
			continue;
		}
		if (rawLine.startsWith("data:")) {
			current.push(rawLine.slice(5).replace(/^ /, ""));
		}
	}
	flush();
	return payloads;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 把任意 body（对象 / JSON 文本 / SSE 文本）解析成一组 JSON-RPC 消息。 */
export function parseJsonRpcMessages(body: unknown): JsonRpcResponse[] {
	let candidates: unknown[];
	if (typeof body === "string") {
		const trimmed = body.trim();
		if (trimmed.length === 0) return [];
		if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
			candidates = [safeParse(trimmed)];
		} else {
			candidates = extractSsePayloads(body)
				.filter((payload) => payload !== "[DONE]")
				.map((payload) => safeParse(payload));
		}
	} else {
		candidates = [body];
	}
	const messages: JsonRpcResponse[] = [];
	for (const candidate of candidates) {
		if (Array.isArray(candidate)) {
			for (const item of candidate) if (isRecord(item)) messages.push(item as unknown as JsonRpcResponse);
		} else if (isRecord(candidate)) {
			messages.push(candidate as unknown as JsonRpcResponse);
		}
	}
	return messages;
}

function safeParse(text: string): unknown {
	try {
		return JSON.parse(text);
	} catch {
		return text;
	}
}

/** 挑出与请求 id 匹配的那条消息；JSON-RPC 层错误转成 `MesRpcError`。 */
export function pickResult(messages: JsonRpcResponse[], id: number): unknown {
	const matched = messages.find((message) => message.id === id);
	if (!matched) {
		throw new MesRpcError(-32603, "MES did not return a response for the request", messages);
	}
	if (matched.error) {
		throw new MesRpcError(matched.error.code, matched.error.message, matched.error.data);
	}
	if (!("result" in matched)) {
		throw new MesRpcError(-32603, "MES response has neither result nor error", matched);
	}
	return matched.result;
}
