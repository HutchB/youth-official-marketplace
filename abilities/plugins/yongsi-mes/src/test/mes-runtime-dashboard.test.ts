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

function toolResult<T>(payload: unknown, id: number): PluginNetworkResponse<T> {
	return jsonRpcResponse(
		{
			content: [{ type: "text", text: JSON.stringify(payload) }],
			isError: false,
		},
		id,
	);
}

function createNetwork(options: {
	calls: string[];
	failAlarms?: boolean;
	failApprovals?: boolean;
	failSchedule?: boolean;
}) {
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
			const args = payload.params.arguments ?? {};
			options.calls.push(tool);
			if (tool === "check_login") {
				return jsonRpcResponse(
					{
						content: [],
						structuredContent: {
							authenticated: true,
							username: "admin",
							roles: ["admin"],
							server_version: "1.8.0",
						},
						isError: false,
					},
					payload.id,
				);
			}
			if (tool === "workorder_query") {
				if (args.scope === "schedule_summary") {
					if (options.failSchedule) throw new Error("schedule down");
					return toolResult({ confirmed: 2, scheduled: 1, producing: 4, finished: 10, overdue: 2 }, payload.id);
				}
				return toolResult(
					{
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
					},
					payload.id,
				);
			}
			if (tool === "message_query") {
				if (args.scope === "unread_count") return toolResult({ unreadCount: 3 }, payload.id);
				return toolResult(
					{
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
					},
					payload.id,
				);
			}
			if (tool === "pending_query") {
				return toolResult(
					{
						rows: [
							{ qcType: "IQC", cnt: 1 },
							{ qcType: "PQC", cnt: 2 },
							{ qcType: "OQC", cnt: 1 },
							{ qcType: "RQC", cnt: 0 },
						],
					},
					payload.id,
				);
			}
			if (tool === "list_stock_alarm") {
				if (options.failAlarms) throw new Error("alarm down");
				return toolResult(
					{
						total: 5,
						rows: [
							{
								alarmType: "SHORTAGE",
								itemCode: "M1",
								itemName: "冷轧卷板 1.2×1250",
								specification: "1.2×1250",
								currentStock: 3.5,
								minStock: 8,
								alarmTime: "2026-12-24 08:00",
							},
						],
					},
					payload.id,
				);
			}
			if (tool === "approval_write") {
				if (options.failApprovals) throw new Error("permission denied");
				return toolResult(
					{
						itemrecpt: { pending: 2, exec: 1 },
						miscrecpt: { pending: 0, exec: 0 },
						issue: { pending: 1, exec: 0 },
					},
					payload.id,
				);
			}
			throw new Error(`unexpected tool: ${tool}`);
		},
	};
	return network;
}

function createRuntime(options: { failAlarms?: boolean; failApprovals?: boolean; failSchedule?: boolean }) {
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
	const network = createNetwork({ ...options, calls });
	return { runtime: new MesRuntime({ ...ports, network }), calls };
}

async function connect(runtime: MesRuntime) {
	await runtime.initialize();
	await runtime.saveConnection(
		{ baseUrl: "http://mes.local:8765", username: "admin", authUrl: "", mode: "password", rememberPassword: true },
		"pw",
	);
}

describe("MesRuntime overview refresh", () => {
	it("loads overview data from the MCP 1.8 query tools without home_summary", async () => {
		const { runtime, calls } = createRuntime({});
		await connect(runtime);
		await vi.waitFor(() => expect(runtime.getSnapshot().refreshedAt).not.toBeNull());

		const snapshot = runtime.getSnapshot();
		expect(calls).not.toContain("home_summary");
		expect(calls).toEqual(
			expect.arrayContaining([
				"workorder_query",
				"message_query",
				"pending_query",
				"list_stock_alarm",
				"approval_write",
			]),
		);
		expect(snapshot.overview?.workorderSummary).toEqual({
			confirmed: 2,
			scheduled: 1,
			producing: 4,
			finished: 10,
			overdue: 2,
		});
		expect(snapshot.overview?.qcPending).toEqual({ total: 4, iqc: 1, pqc: 2, oqc: 1, rqc: 0 });
		expect(snapshot.overview?.approvalCounts).toEqual({
			itemrecpt: { pending: 2, exec: 1 },
			miscrecpt: { pending: 0, exec: 0 },
			issue: { pending: 1, exec: 0 },
		});
		expect(snapshot.overview?.stockAlarmTotal).toBe(5);
		expect(snapshot.overview?.stockAlarms).toEqual([
			{
				alarmType: "SHORTAGE",
				itemCode: "M1",
				itemName: "冷轧卷板 1.2×1250",
				specification: "1.2×1250",
				currentStock: 3.5,
				minStock: 8,
				alarmTime: "2026-12-24 08:00",
			},
		]);
		expect(snapshot.unreadCount).toBe(3);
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

	it("keeps the main overview when attached queries fail (stock alarms / approval counts)", async () => {
		const { runtime } = createRuntime({ failAlarms: true, failApprovals: true });
		await connect(runtime);
		await vi.waitFor(() => expect(runtime.getSnapshot().refreshedAt).not.toBeNull());

		const snapshot = runtime.getSnapshot();
		expect(snapshot.overview?.workorderSummary?.overdue).toBe(2);
		expect(snapshot.overview?.qcPending?.total).toBe(4);
		expect(snapshot.overview?.stockAlarms).toEqual([]);
		expect(snapshot.overview?.stockAlarmTotal).toBe(0);
		expect(snapshot.overview?.approvalCounts).toBeNull();
		expect(snapshot.workorders).toHaveLength(1);
		expect(snapshot.messages).toHaveLength(1);
	});

	it("rejects a manual refresh when the schedule summary query fails", async () => {
		const { runtime, calls } = createRuntime({ failSchedule: true });
		await connect(runtime);
		await vi.waitFor(() => expect(calls).toContain("workorder_query"));
		await vi.waitFor(() => expect(runtime.getSnapshot().overviewLoading).toBe(false));

		await expect(runtime.refreshOverview()).rejects.toThrow("schedule down");
		expect(runtime.getSnapshot().refreshedAt).toBeNull();
		expect(runtime.getSnapshot().overviewLoading).toBe(false);
	});
});
