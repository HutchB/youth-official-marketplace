import { describe, expect, it } from "vitest";
import { extractSsePayloads, MesRpcError, parseJsonRpcMessages, pickResult } from "../domain/json-rpc.js";

describe("json-rpc parsing", () => {
	it("parses a plain JSON body", () => {
		const messages = parseJsonRpcMessages('{"jsonrpc":"2.0","id":1,"result":{"ok":true}}');
		expect(messages).toHaveLength(1);
		expect(pickResult(messages, 1)).toEqual({ ok: true });
	});

	it("parses an already-decoded object body", () => {
		const messages = parseJsonRpcMessages({ jsonrpc: "2.0", id: 2, result: { tools: [] } });
		expect(pickResult(messages, 2)).toEqual({ tools: [] });
	});

	it("extracts data payloads from SSE frames, joining multi-line data", () => {
		const sse = [
			"event: message",
			'data: {"jsonrpc":"2.0","id":1,"result":{',
			'data: "value":42}}',
			"",
			'data: {"jsonrpc":"2.0","method":"notifications/progress","params":{}}',
			"",
		].join("\n");
		expect(extractSsePayloads(sse)).toHaveLength(2);
		const messages = parseJsonRpcMessages(sse);
		expect(pickResult(messages, 1)).toEqual({ value: 42 });
	});

	it("ignores the SSE [DONE] sentinel and empty bodies", () => {
		expect(parseJsonRpcMessages("data: [DONE]\n\n")).toEqual([]);
		expect(parseJsonRpcMessages("   ")).toEqual([]);
	});

	it("turns a JSON-RPC error into MesRpcError", () => {
		const messages = parseJsonRpcMessages('{"jsonrpc":"2.0","id":3,"error":{"code":-32601,"message":"Method not found"}}');
		expect(() => pickResult(messages, 3)).toThrow(MesRpcError);
		try {
			pickResult(messages, 3);
		} catch (error) {
			expect(error).toBeInstanceOf(MesRpcError);
			expect((error as MesRpcError).code).toBe(-32601);
			expect((error as MesRpcError).message).toBe("Method not found");
		}
	});

	it("throws when the response id does not match", () => {
		const messages = parseJsonRpcMessages('{"jsonrpc":"2.0","id":9,"result":{}}');
		expect(() => pickResult(messages, 1)).toThrow(/did not return a response/);
	});
});
