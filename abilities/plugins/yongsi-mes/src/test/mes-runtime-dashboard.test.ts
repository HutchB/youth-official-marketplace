import type { PluginNetworkRequest, PluginNetworkResponse } from "@vetta-org/plugin-sdk";
import { describe, expect, it, vi } from "vitest";
import type { SettingsSecretsPort, SettingsStoragePort } from "../domain/connection-settings.js";
import { MesRuntime, type MesRuntimePorts } from "../domain/mes-runtime.js";
import type { ToolResultText } from "../domain/tool-results.js";

const RESULT_TEXT: ToolResultText = {
	writeAccepted: "ok",
	writeRejected: "no",
	callFailed: "fail",
	emptyRows: "empty",
	rows: (count) => `${count}`,
};

function jsonRpcResponse<T>(result: unknown, id: number): PluginNetworkResponse<T> {
	return {
		ok: true,
		status: 200,
		statusText: "OK",
		headers: {},
		body: JSON.stringify({ jsonrpc: "2.0", id, result }),
	} as unknown as PluginNetworkResponse<T>;
}

function createNetwork(options: { failWorkorders?: boolean; calls: string[] }) {
	const network = {
		request: async <T = unknown>(request: PluginNetworkRequest): Promise<PluginNetworkResponse<T>> => {
			const payload = (
				request.body as {
					value: { id: number; method: string; params: { name?: string; arguments?: Record<string, unknown> } };
				}
			).value;
			if (payload.method === "tools/list") {
				return jsonRpcResponse(
					{
						tools: [
							{ name: "query_stock", inputSchema: { type: "object" }, annotations: { readOnlyHint: true } },
							{
								name: "workorder_write",
								inputSchema: { type: "object" },
								annotations: { readOnlyHint: false, destructiveHint: true },
							},
						],
					},
					payload.id,
				);
			}
			const tool = payload.params.name ?? "";
			options.calls.push(tool);
			if (tool === "check_login") {
				return jsonRpcResponse(
					{
						content: [],
						structuredContent: {
							authenticated: true,
							username: "admin",
							roles: ["admin"],
							server_version: "1.6.0",
						},
						isError: false,
					},
					payload.id,
				);
			}
			if (tool === "home_summary") {
				return jsonRpcResponse(
					{
						content: [
							{
								type: "text",
								text: JSON.stringify({
									kpi: { workorderOpen: 4, workorderOverdue: 1, machineryTotal: 10, machineryWorking: 8 },
									todos: [
										{ type: "PURCHASE_AUDIT", title: "采购审核", count: 2 },
										{ type: "MY_MESSAGE", title: "我的消息", count: 3 },
									],
									alerts: [{ level: "HIGH", module: "PRO", text: "WO-1 逾期 2 天", path: "/mes/pro/workorder" }],
								}),
							},
						],
						isError: false,
					},
					payload.id,
				);
			}
			if (tool === "workorder_query") {
				if (options.failWorkorders) throw new Error("network down");
				return jsonRpcResponse(
					{
						content: [
							{
								type: "text",
								text: JSON.stringify({
									total: 6,
									rows: [
										{
											workorderId: 11,
											workorderCode: "WO202612160001",
											productName: "冷轧卷板 1.2mm",
											quantity: "500",
											quantityReceipted: "310",
											status: "PRODUCING",
											requestDate: "2099-01-01",
										},
									],
								}),
							},
						],
						isError: false,
					},
					payload.id,
				);
			}
			if (tool === "message_query") {
				return jsonRpcResponse(
					{
						content: [
							{
								type: "text",
								text: JSON.stringify({
									total: 2,
									rows: [
										{
											messageId: 101,
											messageTitle: "采购申请审核结果通知",
											messageContent: "<p>你的采购申请已通过审核。</p>",
											senderNick: "流程审批",
											processTime: "12-16 10:20",
											status: "UNREAD",
											jumpUrl: "/my-message",
										},
									],
								}),
							},
						],
						isError: false,
					},
					payload.id,
				);
			}
			throw new Error(`unexpected tool: ${tool}`);
		},
	};
	return network;
}

function createRuntime(options: { failWorkorders?: boolean }) {
	const calls: string[] = [];
	const files = new Map<string, string>();
	const secrets = new Map<string, string>();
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
	const ports: Omit<MesRuntimePorts, "network"> = {
		storage,
		secrets: secretPort,
		pluginVersion: "0.1.0",
		openWorkbench: () => undefined,
		openExternal: () => undefined,
		resultText: RESULT_TEXT,
	};
	const network = createNetwork({ calls, failWorkorders: options.failWorkorders });
	return { runtime: new MesRuntime({ ...ports, network }), calls };
}

describe("MesRuntime dashboard refresh", () => {
	it("loads home summary, in-production workorder progress and recent messages in one refresh", async () => {
		const { runtime, calls } = createRuntime({ failWorkorders: false });
		await runtime.initialize();
		await runtime.saveConnection(
			{ baseUrl: "http://mes.local:8765", username: "admin", authUrl: "", mode: "password", rememberPassword: true },
			"pw",
		);
		await vi.waitFor(() => expect(runtime.getSnapshot().refreshedAt).not.toBeNull());

		const snapshot = runtime.getSnapshot();
		expect(calls).toEqual(expect.arrayContaining(["home_summary", "workorder_query", "message_query"]));
		expect(snapshot.home?.kpi?.workorderOpen).toBe(4);
		expect(snapshot.workordersTotal).toBe(6);
		expect(snapshot.workorders).toEqual([
			{
				workorderId: 11,
				workorderCode: "WO202612160001",
				productName: "冷轧卷板 1.2mm",
				quantity: 500,
				quantityReceipted: 310,
				status: "PRODUCING",
				requestDate: "2099-01-01",
			},
		]);
		expect(snapshot.messages).toEqual([
			{
				messageId: 101,
				messageTitle: "采购申请审核结果通知",
				messageContent: "<p>你的采购申请已通过审核。</p>",
				senderNick: "流程审批",
				processTime: "12-16 10:20",
				status: "UNREAD",
				jumpUrl: "/my-message",
			},
		]);
	});

	it("keeps the main dashboard when an attached panel call fails", async () => {
		const { runtime } = createRuntime({ failWorkorders: true });
		await runtime.initialize();
		await runtime.saveConnection(
			{ baseUrl: "http://mes.local:8765", username: "admin", authUrl: "", mode: "password", rememberPassword: true },
			"pw",
		);
		await vi.waitFor(() => expect(runtime.getSnapshot().refreshedAt).not.toBeNull());

		const snapshot = runtime.getSnapshot();
		expect(snapshot.home?.kpi?.workorderOpen).toBe(4);
		expect(snapshot.workorders).toEqual([]);
		expect(snapshot.messages).toHaveLength(1);
	});
});
