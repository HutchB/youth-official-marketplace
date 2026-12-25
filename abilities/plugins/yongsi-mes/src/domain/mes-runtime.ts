import type { Disposable } from "@vetta-org/plugin-sdk";
import { MesMcpClient, DEFAULT_MES_CLIENT, type MesAuth, type MesNetworkPort } from "./mcp-client.js";
import type { SettingsSecretsPort, SettingsStoragePort } from "./connection-settings.js";
import { MesSettingsStore, isValidBaseUrl, normalizeAuthUrl, normalizeBaseUrl, suggestWebUrl } from "./connection-settings.js";
import { MesDeviceAuthFlow } from "./mes-device-auth.js";
import type { ToolResultText } from "./tool-results.js";
import {
	MesResultCache,
	parseApprovalCounts,
	parseLoginInfo,
	parseMessageList,
	parseQcPendingCounts,
	parseStockAlarms,
	parseUnreadCount,
	parseWorkorderProgress,
	parseWorkorderSummary,
	shapeToolResult,
	type MesToolOutcome,
} from "./tool-results.js";
import type {
	MesConnectionConfig,
	MesConnectionState,
	MesConnectionStatus,
	MesLoginInfo,
	MesMessageItem,
	MesDeviceAuthPhase,
	MesOverviewData,
	MesTool,
	MesWorkorderProgress,
} from "./mes-types.js";

const TOOLS_CACHE_FILE = "tools-cache.json";

export interface MesRuntimePorts {
	storage: SettingsStoragePort;
	secrets: SettingsSecretsPort;
	network: MesNetworkPort;
	/** 宿主传入的插件版本号，随 MCP 客户端标识头（X-MES-Client-Version）上报。 */
	pluginVersion: string;
	/** 打开本插件的工作区视图（Agent 在未连接时把用户引过去登录）。 */
	openWorkbench: () => void;
	/** 宿主打开外部浏览器（设备授权页）。 */
	openExternal: (url: string) => void;
	/** 面向模型的结果提示与卡片标题，按插件语言解析。 */
	resultText: ToolResultText;
}

export interface MesRuntimeSnapshot {
	state: MesConnectionState;
	overview: MesOverviewData | null;
	overviewLoading: boolean;
	/** 生产中工单进度（工作台概览「生产中工单」面板）。 */
	workorders: readonly MesWorkorderProgress[];
	workordersTotal: number;
	/** 我的消息最近几条（工作台概览「我的消息」面板）。 */
	messages: readonly MesMessageItem[];
	/** 当前账号未读消息数。 */
	unreadCount: number;
	/** 最近一次概览刷新成功的时间戳。 */
	refreshedAt: number | null;
}

type Listener = (snapshot: MesRuntimeSnapshot) => void;
type ToolListener = (tools: readonly MesTool[]) => void;

const NOT_CONNECTED_NEXT = "涌思&城资MES 未连接：请让用户打开「涌思&城资MES」完成登录（可调用 mes_open_workbench），连接后再继续。";

/**
 * 一次 activation 持有的 MES 运行态：连接状态、结果缓存、看板数据与工具清单。
 * Agent 工具的注册/释放由 `tools/register-tools.ts` 订阅这里的工具变化完成。
 */
export class MesRuntime {
	readonly results = new MesResultCache();
	private readonly settings: MesSettingsStore;
	private client: MesMcpClient | null = null;
	private tools: MesTool[] = [];
	private status: MesConnectionState["status"] = "unconfigured";
	private login: MesLoginInfo | null = null;
	private error: string | null = null;
	private overview: MesOverviewData | null = null;
	private overviewLoading = false;
	private workorders: MesWorkorderProgress[] = [];
	private workordersTotal = 0;
	private messages: MesMessageItem[] = [];
	private unreadCount = 0;
	private refreshedAt: number | null = null;
	private cached: MesRuntimeSnapshot | null = null;
	private readonly listeners = new Set<Listener>();
	private readonly toolListeners = new Set<ToolListener>();
	private connectSeq = 0;
	/** 概览刷新代次：刷新连接/断开时递增，进行中的旧 refreshOverview 结果作废。 */
	private overviewSeq = 0;
	private deviceAuthPhase: MesDeviceAuthPhase = "idle";
	private deviceAuthMessage: string | undefined;
	private deviceAuthUserCode: string | undefined;
	/** 设备授权开始前的连接状态：等待/取消/过期时恢复显示，不再把「等待授权」误报成未配置。 */
	private statusBeforeDeviceAuth: MesConnectionStatus = "unconfigured";
	private deviceAuthFlow: MesDeviceAuthFlow;

	constructor(private readonly ports: MesRuntimePorts) {
		this.settings = new MesSettingsStore(ports.storage, ports.secrets);
		this.deviceAuthFlow = new MesDeviceAuthFlow({
			network: ports.network,
			openExternal: (url) => ports.openExternal(url),
			clientVersion: ports.pluginVersion,
			onPhase: (phase, message) => {
				this.deviceAuthPhase = phase;
				this.deviceAuthMessage = message;
				// 授权码只在等待确认期间有意义，离开 waiting 就清掉。
				if (phase !== "waiting") this.deviceAuthUserCode = undefined;
				// 等待授权期间状态灯显示「连接中」；取消/过期/失败（尚未走到换 token）恢复原状态。
				// 授权成功后的失败走 connect 的 error，不能在这里覆盖。
				if ((phase === "idle" || phase === "expired" || phase === "failed") && this.status === "connecting") {
					this.status = this.statusBeforeDeviceAuth;
				}
				this.emit();
			},
			onCode: (userCode) => {
				this.deviceAuthUserCode = userCode;
				this.emit();
			},
			onToken: async (token) => {
				// 不把流程里推导出的网页地址写回配置：留空就保持留空，下次仍按服务地址推导。
				await this.settings.saveDeviceAuthToken(token);
				this.emit();
				// 连接失败要抛回授权流程（phase=failed + 状态灯 error），
				// 不能吞掉后还显示「授权成功，已连接」。
				await this.connect();
			},
		});
	}

	/** 供 `useSyncExternalStore` 使用：内容不变时必须返回同一引用。 */
	getSnapshot(): MesRuntimeSnapshot {
		if (!this.cached) this.cached = this.compute();
		return this.cached;
	}

	private compute(): MesRuntimeSnapshot {
		return {
			state: {
				status: this.status,
				config: this.settings.config,
				hasPassword: (this.settings.passwordValue?.length ?? 0) > 0,
				hasDeviceAuthToken: (this.settings.deviceAuthTokenValue?.length ?? 0) > 0,
				deviceAuth: {
					phase: this.deviceAuthPhase,
					...(this.deviceAuthMessage ? { message: this.deviceAuthMessage } : {}),
					...(this.deviceAuthUserCode ? { userCode: this.deviceAuthUserCode } : {}),
				},
				login: this.login,
				tools: this.tools,
				error: this.error,
			},
			overview: this.overview,
			overviewLoading: this.overviewLoading,
			workorders: this.workorders,
			workordersTotal: this.workordersTotal,
			messages: this.messages,
			unreadCount: this.unreadCount,
			refreshedAt: this.refreshedAt,
		};
	}

	get hasPassword(): boolean {
		return (this.settings.passwordValue?.length ?? 0) > 0;
	}

	get hasDeviceAuthToken(): boolean {
		return (this.settings.deviceAuthTokenValue?.length ?? 0) > 0;
	}

	subscribe(listener: Listener): () => void {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	}

	/** 工具清单变化（连接成功、缓存注册、断开）时通知；`tools/register-tools.ts` 据此重注册。 */
	onToolsChanged(listener: ToolListener): () => void {
		this.toolListeners.add(listener);
		listener(this.tools);
		return () => {
			this.toolListeners.delete(listener);
		};
	}

	/** 启动：读配置 → 有账号就用缓存工具先注册 → 后台真正连接。 */
	async initialize(): Promise<void> {
		// 配置与工具缓存互不依赖，并行读取缩短激活等待。
		const [, cached] = await Promise.all([this.settings.load(), readCachedTools(this.ports.storage)]);
		this.status = this.settings.isConfigured() ? "connecting" : "unconfigured";
		if (cached) this.applyTools(cached);
		this.emit();
		if (!this.settings.isConfigured()) return;
		try {
			await this.connect();
		} catch {
			// 启动自动重连失败是常态（token 过期/被吊销、MCP 服务未启动）：connect 已把
			// 失败写进 status/error 并由工作台登录卡展示，这里不再向外抛——激活路径据此
			// 区分「启动自动重连失败」（不弹全局 Toast）与用户主动操作失败（弹）。
		}
	}

	/** 用已保存（或刚保存）的凭据建立连接：校验登录 → 拉工具 → 应用。 */
	async connect(): Promise<void> {
		const auth = this.buildAuth();
		const { baseUrl } = this.settings.config;
		if (!auth) {
			this.status = "unconfigured";
			this.emit();
			return;
		}
		const seq = ++this.connectSeq;
		this.status = "connecting";
		this.error = null;
		this.emit();
		const client = new MesMcpClient(this.ports.network, baseUrl, auth, this.clientInfo());
		try {
			const login = parseLoginInfo(await client.callTool("check_login", {}));
			if (!login?.authenticated) {
				throw new Error(login?.message ?? "涌思&城资MES 登录校验未通过");
			}
			const tools = await client.listTools();
			if (seq !== this.connectSeq) return;
			this.client = client;
			this.login = login;
			this.status = "connected";
			this.applyTools(tools);
			await writeCachedTools(this.ports.storage, tools);
			this.emit();
			// 连接后的自动概览刷新失败不弹 Toast（与启动自动重连口径一致）；手动刷新才向用户报错。
			void this.refreshOverview().catch(() => undefined);
		} catch (error) {
			if (seq !== this.connectSeq) return;
			this.status = "error";
			this.error = error instanceof Error ? error.message : String(error);
			this.emit();
			throw error;
		}
	}

	/** 按当前配置装配 MCP 鉴权：deviceAuth 模式用 token，password 模式用账号密码。 */
	private buildAuth(): MesAuth | null {
		const { mode, baseUrl, username } = this.settings.config;
		if (mode === "deviceAuth") {
			const token = this.settings.deviceAuthTokenValue;
			return token ? { kind: "token", token } : null;
		}
		const password = this.settings.passwordValue;
		return username && password ? { kind: "password", username, password } : null;
	}

	/**
	 * 发起设备授权：在网页上确认授权后自动换 token 并重连。
	 * 默认只需要 MCP 服务地址：`webUrlInput` 为空时按服务地址推导网页地址（同主机、去 8765 端口），
	 * 且**只落盘显式填写的网页地址**（留空保持空串，不把推导值固化进配置）；
	 * 只有网页与 MCP 不同主机/端口时才需要显式传 `webUrlInput`。
	 */
	async beginDeviceAuth(webUrlInput?: string, baseUrlInput?: string): Promise<void> {
		const baseUrl = baseUrlInput?.trim() ? normalizeBaseUrl(baseUrlInput) : this.settings.config.baseUrl;
		if (!isValidBaseUrl(baseUrl)) {
			throw new Error("Invalid MES server URL");
		}
		const derivedWebUrl = suggestWebUrl(baseUrl);
		const requestedWebUrl = normalizeAuthUrl((webUrlInput ?? this.settings.config.authUrl ?? "").trim());
		// 历史配置里可能存着与推导结果相同的网页地址；视为「自动」，不固化为显式配置。
		const explicitAuthUrl = requestedWebUrl && requestedWebUrl !== derivedWebUrl ? requestedWebUrl : "";
		const webUrl = explicitAuthUrl || derivedWebUrl;
		if (!/^https?:\/\//i.test(webUrl)) {
			throw new Error("Invalid MES auth center URL");
		}
		await this.settings.save({ ...this.settings.config, baseUrl, authUrl: explicitAuthUrl });
		this.statusBeforeDeviceAuth = this.status === "connecting" ? "unconfigured" : this.status;
		this.status = "connecting";
		this.error = null;
		this.deviceAuthPhase = "waiting";
		this.deviceAuthMessage = undefined;
		this.deviceAuthUserCode = undefined;
		this.emit();
		this.deviceAuthFlow.start(webUrl);
	}

	cancelDeviceAuth(): void {
		this.deviceAuthFlow.cancel();
	}

	/** 只校验账号密码，不改变当前连接状态；供登录卡的「测试连接」使用。 */
	async testConnection(config: { baseUrl: string; username: string }, password: string): Promise<MesLoginInfo> {
		const client = new MesMcpClient(
			this.ports.network,
			normalizeBaseUrl(config.baseUrl),
			{ kind: "password", username: config.username.trim(), password },
			this.clientInfo(),
		);
		const login = parseLoginInfo(await client.callTool("check_login", {}));
		if (!login) throw new Error("涌思&城资MES 登录校验返回了无法识别的内容");
		return login;
	}

	async saveConnection(config: MesConnectionConfig, password?: string): Promise<void> {
		await this.settings.save(config, password);
		await this.connect();
	}

	/** 单独更新可选配置（授权中心地址），不影响当前连接状态。 */
	async saveAuthUrl(authUrl: string): Promise<void> {
		await this.settings.save({ ...this.settings.config, authUrl });
		this.emit();
	}

	async disconnect(): Promise<void> {
		this.connectSeq += 1;
		this.overviewSeq += 1;
		this.overviewLoading = false;
		this.deviceAuthFlow.cancel();
		this.client = null;
		this.login = null;
		this.overview = null;
		this.workorders = [];
		this.workordersTotal = 0;
		this.messages = [];
		this.unreadCount = 0;
		this.refreshedAt = null;
		this.error = null;
		this.applyTools([]);
		await this.settings.clearPassword();
		await this.settings.clearDeviceAuthToken();
		this.status = "unconfigured";
		this.emit();
	}

	/**
	 * 刷新/重置登录状态：取消进行中的设备授权，清掉上一次的失败与结果（错误提示、授权阶段、
	 * 看板/工单/消息数据、工具结果缓存与工具清单），重新读取已保存配置；
	 * 有可用凭据就重新连接，没有就回到干净的未配置登录卡。
	 */
	async refreshConnection(): Promise<void> {
		this.connectSeq += 1;
		this.overviewSeq += 1;
		this.deviceAuthFlow.cancel();
		this.deviceAuthPhase = "idle";
		this.deviceAuthMessage = undefined;
		this.deviceAuthUserCode = undefined;
		this.client = null;
		this.login = null;
		this.error = null;
		this.overview = null;
		this.overviewLoading = false;
		this.workorders = [];
		this.workordersTotal = 0;
		this.messages = [];
		this.unreadCount = 0;
		this.refreshedAt = null;
		this.results.clear();
		this.applyTools([]);
		this.status = "unconfigured";
		this.emit();
		await this.settings.load();
		this.emit();
		if (!this.settings.isConfigured() || !this.buildAuth()) return;
		await this.connect();
	}

	/**
	 * 刷新工作台概览：MCP 1.7.0 起 `home_summary` 已随报表类工具下线，
	 * 改为并行查询排产总览、生产中工单、我的消息、未读数、待检计数、库存预警与审批待办。
	 * 排产总览失败视为整轮失败；其余查询互不影响，失败时保留上一次结果。
	 */
	async refreshOverview(): Promise<void> {
		if (!this.client || this.overviewLoading) return;
		const seq = ++this.overviewSeq;
		const client = this.client;
		const previous = this.overview;
		this.overviewLoading = true;
		this.emit();
		try {
			const [
				summaryResult,
				workordersResult,
				messagesResult,
				unreadResult,
				pendingResult,
				alarmResult,
				approvalResult,
			] = await Promise.allSettled([
				client.callTool("workorder_query", { scope: "schedule_summary" }),
				client.callTool("workorder_query", { scope: "with_tasks", status: "PRODUCING", page_num: 1, page_size: 4 }),
				client.callTool("message_query", { scope: "my_list", page_num: 1, page_size: 4 }),
				client.callTool("message_query", { scope: "unread_count" }),
				client.callTool("pending_query", { scope: "counts" }),
				client.callTool("list_stock_alarm", { page_num: 1, page_size: 4 }),
				client.callTool("approval_write", { action: "pending_counts" }),
			]);
			// 刷新连接/断开会使本轮结果作废，不能把旧会话的数据写回新状态。
			if (seq !== this.overviewSeq) return;
			const stockAlarms =
				alarmResult.status === "fulfilled"
					? parseStockAlarms(alarmResult.value)
					: { total: previous?.stockAlarmTotal ?? 0, rows: previous?.stockAlarms ?? [] };
			this.overview = {
				workorderSummary:
					summaryResult.status === "fulfilled"
						? parseWorkorderSummary(summaryResult.value)
						: (previous?.workorderSummary ?? null),
				qcPending:
					pendingResult.status === "fulfilled"
						? parseQcPendingCounts(pendingResult.value)
						: (previous?.qcPending ?? null),
				approvalCounts:
					approvalResult.status === "fulfilled"
						? parseApprovalCounts(approvalResult.value)
						: (previous?.approvalCounts ?? null),
				stockAlarmTotal: stockAlarms.total,
				stockAlarms: stockAlarms.rows,
			};
			if (workordersResult.status === "fulfilled") {
				const workorders = parseWorkorderProgress(workordersResult.value);
				this.workorders = workorders.rows;
				this.workordersTotal = workorders.total;
			}
			if (messagesResult.status === "fulfilled") {
				this.messages = parseMessageList(messagesResult.value);
			}
			if (unreadResult.status === "fulfilled") {
				this.unreadCount = parseUnreadCount(unreadResult.value);
			}
			if (summaryResult.status === "fulfilled") this.refreshedAt = Date.now();
			if (summaryResult.status === "rejected") throw summaryResult.reason;
		} finally {
			if (seq === this.overviewSeq) {
				this.overviewLoading = false;
				this.emit();
			}
		}
	}

	/** Agent 工具调用复用同一客户端；未连接时抛错由调用方提示。 */
	async callTool(name: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<MesToolOutcome> {
		if (!this.client) throw new Error(NOT_CONNECTED_NEXT);
		const tool = this.tools.find((item) => item.name === name);
		if (!tool) throw new Error(`涌思&城资MES 工具不存在：${name}`);
		const result = await this.client.callTool(name, args, signal);
		return shapeToolResult(tool, result, this.results, this.ports.resultText);
	}

	get toolList(): readonly MesTool[] {
		return this.tools;
	}

	get toolCount(): number {
		return this.tools.length;
	}

	private clientInfo() {
		return { ...DEFAULT_MES_CLIENT, version: this.ports.pluginVersion || DEFAULT_MES_CLIENT.version };
	}

	dispose(): void {
		this.connectSeq += 1;
		this.deviceAuthFlow.cancel();
		this.listeners.clear();
		this.toolListeners.clear();
	}

	private applyTools(tools: MesTool[]): void {
		this.tools = tools;
		for (const listener of this.toolListeners) listener(tools);
	}

	private emit(): void {
		this.cached = null;
		const snapshot = this.getSnapshot();
		for (const listener of this.listeners) listener(snapshot);
	}
}

async function readCachedTools(storage: SettingsStoragePort): Promise<MesTool[] | null> {
	const text = await storage.readFile(TOOLS_CACHE_FILE, "utf8");
	if (text === null) return null;
	try {
		const parsed: unknown = JSON.parse(text);
		if (typeof parsed !== "object" || parsed === null) return null;
		const tools = (parsed as { tools?: unknown }).tools;
		if (!Array.isArray(tools)) return null;
		const cachedAt = (parsed as { cachedAt?: unknown }).cachedAt;
		// 缓存只用于首屏注册，超过 7 天就等真实连接，避免长期沿用下线的工具。
		if (typeof cachedAt !== "number" || Date.now() - cachedAt > 7 * 24 * 3600 * 1000) return null;
		return tools.filter(isToolShape);
	} catch {
		return null;
	}
}

async function writeCachedTools(storage: SettingsStoragePort, tools: MesTool[]): Promise<void> {
	await storage.writeFile(TOOLS_CACHE_FILE, JSON.stringify({ cachedAt: Date.now(), tools }), "utf8");
}

function isToolShape(value: unknown): value is MesTool {
	return typeof value === "object" && value !== null && typeof Reflect.get(value, "name") === "string";
}
