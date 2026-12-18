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
	openedUrls: string[];
	openedViews: string[];
}

function createDeps(
	options: {
		connected?: boolean;
		authUrl?: string;
		deviceAuthPhase?: "idle" | "waiting" | "success";
		deviceAuthUserCode?: string;
		/** 未连接时的连接状态：默认 unconfigured；`error` 模拟启动自动重连/保存失败后的登录卡。 */
		status?: "unconfigured" | "error";
		error?: string | null;
		mode?: "password" | "deviceAuth";
	} = {},
) {
	const connected = options.connected !== false;
	const authUrl = options.authUrl ?? "";
	const deviceAuthPhase = options.deviceAuthPhase ?? "idle";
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
		home: connected
			? {
					kpi: {
						workorderOpen: 7,
						workorderOverdue: 2,
						pendingInspect: 4,
						qcIqc: 1,
						qcPqc: 2,
						qcOqc: 1,
						qcRqc: 0,
						approvalPending: 1,
						pendingIssue: 3,
						pendingProductRecpt: 2,
						pendingItemRecpt: 1,
						pendingSales: 5,
						stockAlarm: 3,
						machineryTotal: 10,
						machineryWorking: 8,
						machineryRepair: 1,
						machineryStop: 1,
					},
					todos: [
						{ type: "PURCHASE_AUDIT", title: "采购审核", extra: "采购申请待审核", path: "/cggl/requisition-audit", count: 6 },
						{ type: "MY_MESSAGE", title: "我的消息", extra: "未读消息", path: "/my-message", count: 3 },
					],
					alerts: [
						{
							level: "HIGH",
							module: "PRO",
							text: "MO202611200001 逾期 27 天",
							sub: "需求日期已过",
							path: "/mes/pro/workorder",
						},
					],
					trend: [],
				}
			: null,
		homeLoading: false,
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
		refreshedAt: connected ? 1770000000000 : null,
	};

	const runtime = {
		getSnapshot: () => snapshot,
		subscribe: () => () => undefined,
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
		testConnection: async () => ({ authenticated: true, username: "admin", roles: ["admin"], server_version: "1.6.0" }),
		disconnect: async () => undefined,
		refreshHome: async () => undefined,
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
	it("persists the connection form to settings and the encrypted secret store", async () => {
		const { deps, log } = createDeps({ connected: false });
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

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

		fireEvent.click(screen.getByText("connection.methodDeviceAuth"));
		// 默认只展示一个服务地址；网页地址收在高级里。
		expect(screen.queryByPlaceholderText("connection.webUrlPlaceholder")).toBeNull();
		fireEvent.click(screen.getByText("connection.webUrlAdvanced"));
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

	it("starts device authorization with only the server URL when the web URL stays on auto", async () => {
		const { deps, log } = createDeps({ connected: false });
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		fireEvent.click(screen.getByText("connection.methodDeviceAuth"));
		fireEvent.change(screen.getByPlaceholderText("connection.serverPlaceholder"), { target: { value: "http://127.0.0.1:8765" } });
		fireEvent.click(screen.getByText("connection.deviceAuthStart"));

		await waitFor(() => expect(log.beginDeviceAuth).toEqual([{ webUrl: null, baseUrl: "http://127.0.0.1:8765" }]));
	});

	it("blocks device authorization when the server URL is malformed", async () => {
		const { deps, log } = createDeps({ connected: false });
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		fireEvent.click(screen.getByText("connection.methodDeviceAuth"));
		fireEvent.change(screen.getByPlaceholderText("connection.serverPlaceholder"), { target: { value: "ftp://bad" } });
		fireEvent.click(screen.getByText("connection.deviceAuthStart"));

		expect(await screen.findByText("connection.invalidUrl")).toBeTruthy();
		expect(log.beginDeviceAuth).toEqual([]);
	});

	it("toggles password visibility with the eye button", async () => {
		const { deps } = createDeps({ connected: false });
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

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

	it("shows the dashboard KPIs, workorder progress, todos, alerts and messages once connected", async () => {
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
		// 今日待办 / 告警 / 我的消息
		expect(screen.getByText("采购审核")).toBeTruthy();
		expect(screen.getByText("MO202611200001 逾期 27 天")).toBeTruthy();
		expect(screen.getByText("dashboard.messages")).toBeTruthy();
		expect(screen.getByText("采购申请审核结果通知")).toBeTruthy();
		expect(screen.getByText(/dashboard\.unreadCount/)).toBeTruthy();
	});

	it("opens MES web deep links from alerts, todos and messages", async () => {
		const { deps, log } = createDeps({ authUrl: "http://mes.local" });
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		fireEvent.click(await screen.findByText("MO202611200001 逾期 27 天"));
		fireEvent.click(screen.getByText("采购申请审核结果通知"));
		await waitFor(() => expect(log.openedUrls).toContain("http://mes.local/my-message"));
		expect(log.openedUrls).toContain("http://mes.local/mes/pro/workorder");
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

	it("shows the bundled skills and specialist agent, expanding flow steps and write tools", async () => {
		const { deps } = createDeps();
		const { Workbench } = createMesWorkbench(deps);
		render(<Workbench />);

		fireEvent.click(await screen.findByText("wb.tab.skills"));
		expect(screen.getByText("skills.title")).toBeTruthy();
		expect(screen.getByText("agent.assistant.name")).toBeTruthy();
		expect(screen.getByText("skills.visible")).toBeTruthy();
		expect(screen.getAllByText("skills.autoLoaded")).toHaveLength(6);
		expect(screen.getByText("yongsi-mes-production")).toBeTruthy();
		expect(screen.getByText("skills.production.name")).toBeTruthy();

		const flowButtons = screen.getAllByText("skills.viewFlow");
		expect(flowButtons).toHaveLength(6);
		fireEvent.click(flowButtons[0] as HTMLElement);
		expect(screen.getByText("skills.step.confirm")).toBeTruthy();
		expect(screen.getByText("skills.step.productReceipt")).toBeTruthy();
		expect(screen.getByText("workorder_write")).toBeTruthy();
		expect(screen.getByText("tools.collapse")).toBeTruthy();

		// 可以查看技能原文（SKILL.md 原始内容），再次点击收起
		const sourceButtons = screen.getAllByText("skills.viewSource");
		expect(sourceButtons).toHaveLength(7);
		fireEvent.click(sourceButtons[0] as HTMLElement);
		expect(screen.getByText("skills.sourceLabel")).toBeTruthy();
		expect(screen.getByText(/name: yongsi-mes-overview/)).toBeTruthy();
		fireEvent.click(screen.getByText("skills.hideSource"));
		expect(screen.queryByText(/name: yongsi-mes-overview/)).toBeNull();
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
