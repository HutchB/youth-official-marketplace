// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MesSettingsStore } from "../domain/connection-settings.js";
import type { MesRuntime, MesRuntimeSnapshot } from "../domain/mes-runtime.js";
import { MesResultCache, type MesToolOutcome } from "../domain/tool-results.js";
import { createMesWorkbench } from "../features/workbench/create-workbench.js";
import type { MesUiDeps } from "../shared/plugin-deps.js";

afterEach(cleanup);

/** 测试记录的外部边界事实：持久化文件、凭据、设备授权调用、打开的外部链接与视图。 */
interface BoundaryLog {
	files: Map<string, string>;
	secrets: Map<string, string>;
	beginDeviceAuth: Array<{ webUrl: string | null; baseUrl: string }>;
	deviceAuthCancelled: boolean;
	refreshCount: number;
	openedUrls: string[];
	openedViews: string[];
}

function createDeps(
	options: {
		connected?: boolean;
		authUrl?: string;
		deviceAuthPhase?: "idle" | "waiting" | "success" | "expired" | "failed";
		deviceAuthMessage?: string;
		deviceAuthUserCode?: string;
		/** 未连接时的连接状态：默认 unconfigured；`error` 模拟启动自动重连/保存失败后的登录卡。 */
		status?: "unconfigured" | "error";
		error?: string | null;
		mode?: "password" | "deviceAuth";
		/** 已连接但概览首次加载尚未返回。 */
		overviewLoading?: boolean;
	} = {},
) {
	const connected = options.connected !== false;
	const authUrl = options.authUrl ?? "";
	const deviceAuthPhase = options.deviceAuthPhase ?? "idle";
	const deviceAuthMessage = options.deviceAuthMessage;
	const deviceAuthUserCode = options.deviceAuthUserCode;
	const loginMode = options.mode ?? "password";
	const connectionStatus = connected ? ("connected" as const) : (options.status ?? "unconfigured");
	const connectionError = connected ? null : (options.error ?? null);
	const log: BoundaryLog = {
		files: new Map(),
		secrets: new Map(),
		openedUrls: [],
		openedViews: [],
		beginDeviceAuth: [],
		deviceAuthCancelled: false,
		refreshCount: 0,
	};
	const settings = new MesSettingsStore(
		{
			readFile: async (path) => log.files.get(path) ?? null,
			writeFile: async (path, data) => {
				log.files.set(path, data);
				return { revision: 1 };
			},
		},
		{
			get: async (key) => log.secrets.get(key),
			set: async (key, value) => {
				log.secrets.set(key, value);
			},
			delete: async (key) => {
				log.secrets.delete(key);
			},
		},
	);
	if (connected) {
		log.files.set(
			"settings.json",
			JSON.stringify({ baseUrl: "http://mes.local:8765", username: "admin", authUrl, mode: "password", rememberPassword: true }),
		);
		log.secrets.set("mes.password", "saved-pw");
	}

	const snapshot: MesRuntimeSnapshot = {
		state: {
			status: connectionStatus,
			config: {
				baseUrl: "http://mes.local:8765",
				username: connected ? "admin" : "",
				authUrl,
				mode: loginMode,
				rememberPassword: true,
			},
			hasPassword: connected,
			hasDeviceAuthToken: false,
			deviceAuth: {
				phase: deviceAuthPhase,
				...(deviceAuthMessage ? { message: deviceAuthMessage } : {}),
				...(deviceAuthUserCode ? { userCode: deviceAuthUserCode } : {}),
			},
			login: connected ? { authenticated: true, username: "admin", roles: ["admin"], server_version: "1.6.0" } : null,
			tools: connected
				? [
						{
							name: "query_stock",
							description: "查询库存现有量。",
							inputSchema: { type: "object" },
							annotations: { readOnlyHint: true },
						},
						{
							name: "workorder_write",
							description: "生产工单写操作。\n\n支持 create/update/delete，删除仅限未开工草稿。",
							inputSchema: { type: "object" },
							annotations: { readOnlyHint: false, destructiveHint: true },
						},
						{
							name: "message_query",
							description: "查询我的消息。",
							inputSchema: { type: "object" },
							annotations: { readOnlyHint: true },
						},
					]
				: [],
			error: connectionError,
		},
		overview: connected
			? {
					workorderSummary: { confirmed: 2, scheduled: 1, producing: 4, finished: 10, overdue: 2 },
					qcPending: { total: 4, iqc: 1, pqc: 2, oqc: 1, rqc: 0 },
					approvalCounts: {
						itemrecpt: { pending: 2, exec: 1 },
						issue: { pending: 1, exec: 0 },
					},
					stockAlarmTotal: 3,
					stockAlarms: [
						{
							alarmType: "SHORTAGE",
							itemCode: "M1",
							itemName: "冷轧卷板 1.2×1250",
							currentStock: 3.5,
							minStock: 8,
						},
					],
				}
			: null,
		overviewLoading: false,
		workorders: connected
			? [
					{
						workorderId: 1,
						workorderCode: "WO202612160001",
						productName: "冷轧卷板 1.2mm",
						quantity: 500,
						quantityReceipted: 310,
						status: "PRODUCING",
						requestDate: "2099-01-01",
					},
				]
			: [],
		workordersTotal: connected ? 1 : 0,
		messages: connected
			? [
					{
						messageId: 1,
						messageTitle: "采购申请审核结果通知",
						messageContent: "你的采购申请 CG20261216002 已通过审核。",
						senderNick: "流程审批",
						processTime: "12-16 10:20",
						status: "UNREAD",
						jumpUrl: "/my-message",
					},
				]
			: [],
		unreadCount: connected ? 3 : 0,
		refreshedAt: connected ? 1770000000000 : null,
	};
	if (options.overviewLoading) {
		snapshot.overview = null;
		snapshot.overviewLoading = true;
		snapshot.workorders = [];
		snapshot.workordersTotal = 0;
		snapshot.messages = [];
		snapshot.unreadCount = 0;
		snapshot.refreshedAt = null;
	}

	let currentSnapshot = snapshot;
	const listeners = new Set<() => void>();
	const runtime = {
		getSnapshot: () => currentSnapshot,
		subscribe: (listener: () => void) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		saveConnection: async (
			config: { baseUrl: string; username: string; authUrl: string; mode: "password" | "deviceAuth"; rememberPassword: boolean },
			password?: string,
		) => {
			await settings.save(config, password);
		},
		saveAuthUrl: async (authUrl: string) => {
			await settings.save({ ...settings.config, authUrl });
		},
		beginDeviceAuth: async (webUrl?: string, baseUrl?: string) => {
			log.beginDeviceAuth.push({ webUrl: webUrl ?? null, baseUrl: baseUrl ?? "" });
		},
		cancelDeviceAuth: () => {
			log.deviceAuthCancelled = true;
		},
		refreshConnection: async () => {
			log.refreshCount += 1;
			currentSnapshot = {
				...currentSnapshot,
				overview: null,
				overviewLoading: false,
				workorders: [],
				workordersTotal: 0,
				messages: [],
				unreadCount: 0,
				refreshedAt: null,
				state: {
					...currentSnapshot.state,
					status: "unconfigured",
					error: null,
					deviceAuth: { phase: "idle" },
					login: null,
					tools: [],
				},
			};
			for (const listener of listeners) listener();
		},
		testConnection: async () => ({ authenticated: true, username: "admin", roles: ["admin"], server_version: "1.6.0" }),
		disconnect: async () => undefined,
		refreshOverview: async () => undefined,
		callTool: async (name: string, args: Record<string, unknown>) =>
			({
				ok: true,
				tool: name,
				action: name.endsWith("_write") ? "write" : "query",
				data: { rows: [{ id: 1 }], echo: args },
			}) as MesToolOutcome,
		toolList: snapshot.state.tools,
		results: new MesResultCache(),
		hasPassword: connected,
		hasDeviceAuthToken: false,
	} as unknown as MesRuntime;

	const notify = vi.fn();
	const t = (key: string, params?: Record<string, string | number>) =>
		params ? `${key}${JSON.stringify(params)}` : key;

	const deps: MesUiDeps = {
		runtime,
		t,
		notify,
		ui: {
			setWorkspaceViewHeader: () => undefined,
			openWorkspaceView: (viewId: string) => {
				log.openedViews.push(viewId);
			},
			openExternal: async (url: string) => {
				log.openedUrls.push(url);
			},
		},
	};
	return { deps, log };
}

describe("MES workbench", () => {
	it("defaults to the device authorization tab with all address fields hidden", async () => {
		const { deps } = createDeps({ connected: false });
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		expect(screen.getByText("connection.deviceAuthDesc")).toBeTruthy();
		expect(screen.queryByPlaceholderText("connection.serverPlaceholder")).toBeNull();
		expect(screen.queryByPlaceholderText("connection.webUrlPlaceholder")).toBeNull();
		expect(screen.queryByPlaceholderText("connection.passwordPlaceholder")).toBeNull();
	});

	it("persists the connection form to settings and the encrypted secret store", async () => {
		const { deps, log } = createDeps({ connected: false });
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		fireEvent.click(screen.getByText("connection.methodPassword"));
		fireEvent.click(screen.getByText("connection.advancedToggle"));
		fireEvent.change(screen.getByPlaceholderText("connection.serverPlaceholder"), { target: { value: "http://39.106.67.57:8765" } });
		fireEvent.change(screen.getByPlaceholderText("connection.usernamePlaceholder"), { target: { value: "admin" } });
		fireEvent.change(screen.getByPlaceholderText("connection.passwordPlaceholder"), { target: { value: "admin@2026" } });
		fireEvent.click(screen.getByText("connection.save"));

		await waitFor(() => expect(log.files.has("settings.json")).toBe(true));
		expect(JSON.parse(log.files.get("settings.json") ?? "{}")).toEqual({
			baseUrl: "http://39.106.67.57:8765",
			username: "admin",
			authUrl: "",
			mode: "password",
			rememberPassword: true,
		});
		expect(log.files.get("settings.json")).not.toContain("admin@2026");
		expect(log.secrets.get("mes.password")).toBe("admin@2026");
	});

	it("rejects a malformed server URL without persisting anything", async () => {
		const { deps, log } = createDeps({ connected: false });
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		fireEvent.click(screen.getByText("connection.methodPassword"));
		fireEvent.click(screen.getByText("connection.advancedToggle"));
		fireEvent.change(screen.getByPlaceholderText("connection.serverPlaceholder"), { target: { value: "ftp://bad" } });
		fireEvent.change(screen.getByPlaceholderText("connection.usernamePlaceholder"), { target: { value: "admin" } });
		fireEvent.change(screen.getByPlaceholderText("connection.passwordPlaceholder"), { target: { value: "pw" } });
		fireEvent.click(screen.getByText("connection.save"));

		expect(await screen.findByText("connection.invalidUrl")).toBeTruthy();
		expect(log.files.size).toBe(0);
		expect(log.secrets.size).toBe(0);
	});

	it("starts browser device authorization with the server and web URLs, and cancels it while waiting", async () => {
		const { deps, log } = createDeps({ connected: false, deviceAuthPhase: "waiting", deviceAuthUserCode: "ABCD-2345" });
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		// 设备授权是默认页签；服务地址与网页地址都在高级设置里。
		fireEvent.click(screen.getByText("connection.advancedToggle"));
		fireEvent.change(screen.getByPlaceholderText("connection.serverPlaceholder"), { target: { value: "http://127.0.0.1:8766" } });
		fireEvent.change(screen.getByPlaceholderText("connection.webUrlPlaceholder"), { target: { value: "http://localhost:8081" } });
		fireEvent.click(screen.getByText("connection.deviceAuthStart"));

		await waitFor(() => expect(log.beginDeviceAuth).toEqual([{ webUrl: "http://localhost:8081", baseUrl: "http://127.0.0.1:8766" }]));
		expect(screen.getByText("connection.deviceAuthWaiting")).toBeTruthy();
		// 等待态要展示 user_code 供用户与浏览器授权页比对（防钓鱼）。
		expect(screen.getByText("connection.deviceAuthCodeHint")).toBeTruthy();
		expect(screen.getByText("ABCD-2345")).toBeTruthy();

		fireEvent.click(screen.getByText("connection.deviceAuthCancel"));
		expect(log.deviceAuthCancelled).toBe(true);
	});

	it("starts device authorization with the pre-filled defaults when no address is touched", async () => {
		const { deps, log } = createDeps({ connected: false });
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		// 高级设置保持收起：直接用已保存的服务地址，网页地址走自动推导。
		fireEvent.click(screen.getByText("connection.deviceAuthStart"));

		await waitFor(() => expect(log.beginDeviceAuth).toEqual([{ webUrl: null, baseUrl: "http://mes.local:8765" }]));
	});

	it("keeps a saved explicit web URL even when advanced settings stay collapsed", async () => {
		const { deps, log } = createDeps({ connected: false, authUrl: "http://web.local:8081" });
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		expect(screen.queryByPlaceholderText("connection.webUrlPlaceholder")).toBeNull();
		fireEvent.click(screen.getByText("connection.deviceAuthStart"));

		await waitFor(() => expect(log.beginDeviceAuth).toEqual([{ webUrl: "http://web.local:8081", baseUrl: "http://mes.local:8765" }]));
	});

	it("blocks device authorization when the server URL is malformed", async () => {
		const { deps, log } = createDeps({ connected: false });
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		fireEvent.click(screen.getByText("connection.advancedToggle"));
		fireEvent.change(screen.getByPlaceholderText("connection.serverPlaceholder"), { target: { value: "ftp://bad" } });
		fireEvent.click(screen.getByText("connection.deviceAuthStart"));

		expect(await screen.findByText("connection.invalidUrl")).toBeTruthy();
		expect(log.beginDeviceAuth).toEqual([]);
	});

	it("clears login errors, test results and advanced inputs when the card is refreshed", async () => {
		const { deps, log } = createDeps({ connected: false, status: "error", error: "MES token 已失效或被吊销" });
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		expect(screen.getByText("MES token 已失效或被吊销")).toBeTruthy();
		// 登录卡头部与红色错误块里各有一个「刷新」。
		expect(screen.getAllByRole("button", { name: "common.refresh" }).length).toBe(2);

		// 展开高级设置改坏地址触发一次失败提示，再从错误块里点刷新。
		fireEvent.click(screen.getByText("connection.advancedToggle"));
		fireEvent.change(screen.getByPlaceholderText("connection.serverPlaceholder"), { target: { value: "ftp://bad" } });
		fireEvent.click(screen.getByText("connection.deviceAuthStart"));
		expect(await screen.findByText("connection.invalidUrl")).toBeTruthy();

		const refreshButtons = screen.getAllByRole("button", { name: "common.refresh" });
		fireEvent.click(refreshButtons[refreshButtons.length - 1]);

		await waitFor(() => expect(log.refreshCount).toBe(1));
		await waitFor(() => expect(screen.queryByText("MES token 已失效或被吊销")).toBeNull());
		expect(screen.queryByText("connection.invalidUrl")).toBeNull();
		expect(screen.queryByPlaceholderText("connection.serverPlaceholder")).toBeNull();
	});

	it("resets the form back to the saved server URL and the default device-auth tab on refresh", async () => {
		const { deps, log } = createDeps({ connected: false });
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		// 切到账号密码页签并改掉服务地址，然后点刷新。
		fireEvent.click(screen.getByText("connection.methodPassword"));
		fireEvent.click(screen.getByText("connection.advancedToggle"));
		fireEvent.change(screen.getByPlaceholderText("connection.serverPlaceholder"), { target: { value: "http://other.local:9999" } });
		fireEvent.click(screen.getByText("common.refresh"));

		await waitFor(() => expect(log.refreshCount).toBe(1));
		// 回到默认设备授权页签、高级设置收起；直接授权用的是已保存的服务地址。
		expect(screen.getByText("connection.deviceAuthDesc")).toBeTruthy();
		expect(screen.queryByPlaceholderText("connection.serverPlaceholder")).toBeNull();
		fireEvent.click(screen.getByText("connection.deviceAuthStart"));
		await waitFor(() => expect(log.beginDeviceAuth).toEqual([{ webUrl: null, baseUrl: "http://mes.local:8765" }]));
	});

	it("returns a failed device authorization to the clean login card on refresh", async () => {
		const { deps, log } = createDeps({ connected: false, deviceAuthPhase: "failed", deviceAuthMessage: "access_denied" });
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		expect(screen.getByText("connection.deviceAuthFailed · access_denied")).toBeTruthy();

		fireEvent.click(screen.getByText("common.refresh"));
		await waitFor(() => expect(log.refreshCount).toBe(1));
		await waitFor(() => expect(screen.queryByText(/connection.deviceAuthFailed/)).toBeNull());
		expect(screen.getByText("connection.deviceAuthDesc")).toBeTruthy();
		expect(screen.getByRole("button", { name: "connection.deviceAuthStart" })).toBeTruthy();
	});

	it("toggles password visibility with the eye button", async () => {
		const { deps } = createDeps({ connected: false });
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		fireEvent.click(screen.getByText("connection.methodPassword"));
		const password = screen.getByPlaceholderText("connection.passwordPlaceholder");
		expect(password.getAttribute("type")).toBe("password");

		fireEvent.click(screen.getByLabelText("connection.passwordShow"));
		expect(password.getAttribute("type")).toBe("text");

		fireEvent.click(screen.getByLabelText("connection.passwordHide"));
		expect(password.getAttribute("type")).toBe("password");
	});

	it("shows the branded login page while unconfigured", async () => {
		const { deps } = createDeps({ connected: false });
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);
		expect(screen.getByText("plugin.name")).toBeTruthy();
		expect(screen.getByText("workbench.loginSubtitle")).toBeTruthy();
		expect(screen.getByText("workbench.capTools")).toBeTruthy();
		expect(screen.getByText("connection.methodPassword")).toBeTruthy();
		expect(screen.getByText("connection.methodDeviceAuth")).toBeTruthy();
	});

	it("shows the overview KPIs, workorder progress, approvals, alerts and messages once connected", async () => {
		const { deps } = createDeps();
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		expect(await screen.findByText("dashboard.openWorkorders")).toBeTruthy();
		expect(screen.getAllByText("7").length).toBeGreaterThan(0);
		expect(screen.getByText("dashboard.pendingInspectTitle")).toBeTruthy();
		expect(screen.getByText("dashboard.stockAlarm")).toBeTruthy();
		// 生产中工单进度
		expect(screen.getByText("dashboard.workordersTitle")).toBeTruthy();
		expect(screen.getByText("WO202612160001")).toBeTruthy();
		expect(screen.getByText("62%")).toBeTruthy();
		expect(screen.getByText(/overview\.receivedQty/)).toBeTruthy();
		// 告警 / 审批待办 / 我的消息
		expect(screen.getByText('dashboard.overdueAlert{"count":2}')).toBeTruthy();
		expect(screen.getByText('dashboard.stockAlarmAlert{"name":"冷轧卷板 1.2×1250"}')).toBeTruthy();
		expect(screen.getByText("dashboard.approvals")).toBeTruthy();
		expect(screen.getByText("approvalTypes.itemrecpt")).toBeTruthy();
		expect(screen.getAllByText(/dashboard\.approvalPendingCount/).length).toBeGreaterThan(0);
		expect(screen.getByText("dashboard.messages")).toBeTruthy();
		expect(screen.getByText("采购申请审核结果通知")).toBeTruthy();
		expect(screen.getByText(/dashboard\.unreadCount/)).toBeTruthy();
	});

	it("opens MES web deep links from alerts, approvals and messages", async () => {
		const { deps, log } = createDeps({ authUrl: "http://mes.local" });
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		fireEvent.click(await screen.findByText('dashboard.overdueAlert{"count":2}'));
		fireEvent.click(screen.getByText("approvalTypes.itemrecpt"));
		fireEvent.click(screen.getByText("采购申请审核结果通知"));
		await waitFor(() => expect(log.openedUrls).toContain("http://mes.local/my-message"));
		expect(log.openedUrls).toContain("http://mes.local/mes/pro/workorder");
		expect(log.openedUrls).toContain("http://mes.local/mes/wm/docaudit");
	});

	it("keeps the workbench to overview, tools and skills, without console, ask bar or flow tabs", async () => {
		const { deps } = createDeps();
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		expect(await screen.findByText("wb.tab.overview")).toBeTruthy();
		expect(screen.getByText("wb.tab.tools")).toBeTruthy();
		expect(screen.getByText("wb.tab.skills")).toBeTruthy();
		expect(screen.queryByText("wb.tab.ai")).toBeNull();
		expect(screen.queryByText("wb.tab.flows")).toBeNull();
		expect(screen.queryByPlaceholderText("wb.askPlaceholder")).toBeNull();
	});

	it("shows a loading state while the overview is still fetching", () => {
		const { deps } = createDeps({ overviewLoading: true });
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		expect(screen.getByText("dashboard.loading")).toBeTruthy();
		expect(screen.queryByText("dashboard.openWorkorders")).toBeNull();
	});

	it("shows playbooks without a specialist, switching the detail pane and expanding flow and source", async () => {
		const { deps } = createDeps();
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		fireEvent.click(await screen.findByText("wb.tab.skills"));
		expect(screen.getByText("skills.title")).toBeTruthy();
		expect(screen.getByText("skills.howTitle")).toBeTruthy();
		expect(screen.queryByText("agent.assistant.name")).toBeNull();
		expect(screen.getAllByText(/skills\.stepCountShort/)).toHaveLength(9);

		// 默认选中公共事务说明书：详情展示流程步骤与写入工具。
		expect(screen.getByText("skills.visible")).toBeTruthy();
		expect(screen.getByText("skills.step.apply")).toBeTruthy();
		expect(screen.getByText("skills.step.masterData")).toBeTruthy();
		expect(screen.getByText("requisition_write")).toBeTruthy();

		// 切到生产域说明书：详情与流程、写入工具一起切换。
		fireEvent.click(screen.getByRole("button", { name: /skills\.production\.name/ }));
		expect(screen.getByText("skills.autoLoaded")).toBeTruthy();
		expect(screen.getByText("skills.step.prodOrder")).toBeTruthy();
		expect(screen.getByText("skills.step.adjust")).toBeTruthy();
		expect(screen.getByText("production_order_write")).toBeTruthy();
		expect(screen.queryByText("requisition_write")).toBeNull();

		// 查看所选说明书的 SKILL.md 原文，再次点击收起。
		fireEvent.click(screen.getByText("skills.viewSource"));
		expect(screen.getByText("skills.sourceLabel")).toBeTruthy();
		expect(screen.getByText(/name: mes-production/)).toBeTruthy();
		fireEvent.click(screen.getByText("skills.hideSource"));
		expect(screen.queryByText(/name: mes-production/)).toBeNull();
	});

	it("shows operation tags with risk marks and filters tools by operation", async () => {
		const { deps } = createDeps();
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		fireEvent.click(await screen.findByText("wb.tab.tools"));
		expect(await screen.findByText("query_stock")).toBeTruthy();
		expect(screen.getByText("message_query")).toBeTruthy();
		expect(screen.getAllByText("tools.op.query").length).toBeGreaterThan(0);
		expect(screen.getAllByText("tools.op.update").length).toBeGreaterThan(0);
		expect(screen.getAllByText("tools.op.delete").length).toBeGreaterThan(0);
		expect(screen.getByText("tools.legendNote")).toBeTruthy();

		fireEvent.click(screen.getByText("tools.expand"));
		expect(screen.getByText(/删除仅限未开工草稿/)).toBeTruthy();

		fireEvent.click(screen.getByRole("button", { name: /tools\.op\.delete/ }));
		expect(screen.getByText("workorder_write")).toBeTruthy();
		expect(screen.queryByText("query_stock")).toBeNull();
	});

	it("opens the MES web page in the browser", async () => {
		const { deps, log } = createDeps({ authUrl: "http://39.106.67.57" });
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		fireEvent.click(await screen.findByText("connection.openWeb"));
		await waitFor(() => expect(log.openedUrls).toEqual(["http://39.106.67.57"]));
	});

	it("presents startup token failures as an expired sign-in with re-auth guidance", () => {
		const { deps } = createDeps({
			connected: false,
			mode: "deviceAuth",
			status: "error",
			error: "MES 登录授权校验失败：MES token 已失效或被吊销（Authorization: Bearer 模式不支持自动续期）。请重新登录 MES 获取新 token。",
		});
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		// 设备授权登录卡：错误块带「登录已过期」标题、原文与服务端原因，并引导点上方按钮重新授权。
		expect(screen.getByText("connection.reauthTitle")).toBeTruthy();
		expect(screen.getByText(/MES token 已失效或被吊销/)).toBeTruthy();
		expect(screen.getByText("connection.reauthHint")).toBeTruthy();
		expect(screen.getByRole("button", { name: "connection.deviceAuthStart" })).toBeTruthy();
		// 启动自动重连失败不走全局错误 Toast：没有用户操作时 notify 必须保持沉默。
		expect(vi.mocked(deps.notify)).not.toHaveBeenCalled();
	});
});

describe("MES ability detail setup panel", () => {
	it("lets users configure the connection from the plugin detail page and open the workbench", async () => {
		const { deps, log } = createDeps({ connected: false });
		const { AbilitySetup } = createMesWorkbench(deps);
		render(<AbilitySetup abilityId="yongsi-mes" installed enabled />);

		expect(screen.getByText("abilitySetup.title")).toBeTruthy();
		expect(screen.getByText("onboarding.step1.title")).toBeTruthy();

		fireEvent.click(screen.getByText("connection.methodPassword"));
		fireEvent.click(screen.getByText("connection.advancedToggle"));
		fireEvent.change(screen.getByPlaceholderText("connection.serverPlaceholder"), { target: { value: "http://39.106.67.57:8765" } });
		fireEvent.change(screen.getByPlaceholderText("connection.usernamePlaceholder"), { target: { value: "admin" } });
		fireEvent.change(screen.getByPlaceholderText("connection.passwordPlaceholder"), { target: { value: "admin@2026" } });
		fireEvent.click(screen.getByText("connection.save"));

		await waitFor(() => expect(log.files.has("settings.json")).toBe(true));
		expect(log.secrets.get("mes.password")).toBe("admin@2026");

		fireEvent.click(screen.getByText("abilitySetup.openWorkbench"));
		expect(log.openedViews).toEqual(["workbench"]);
	});

	it("shows an enable hint when the plugin is disabled", async () => {
		const { deps } = createDeps({ connected: false });
		const { AbilitySetup } = createMesWorkbench(deps);
		render(<AbilitySetup abilityId="yongsi-mes" installed enabled={false} />);
		expect(screen.getByText("abilitySetup.needsEnable")).toBeTruthy();
	});
});
