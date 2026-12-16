/** MES MCP 服务的工具描述（tools/list 返回项的子集）。 */
export interface MesTool {
	name: string;
	description?: string;
	inputSchema: Record<string, unknown>;
	annotations?: MesToolAnnotations;
}

export interface MesToolAnnotations {
	title?: string;
	readOnlyHint?: boolean;
	destructiveHint?: boolean;
	idempotentHint?: boolean;
	openWorldHint?: boolean;
	tags?: string[];
	[key: string]: unknown;
}

/** tools/call 返回的单条内容。 */
export interface MesToolContent {
	type: string;
	text?: string;
	data?: string;
	mimeType?: string;
	[key: string]: unknown;
}

export interface MesToolResult {
	content: MesToolContent[];
	structuredContent?: Record<string, unknown>;
	isError?: boolean;
}

/** `check_login` 工具的结构化返回。 */
export interface MesLoginInfo {
	authenticated: boolean;
	message?: string;
	username?: string;
	nick_name?: string;
	roles?: string[];
	server_version?: string;
	action?: string;
}

/** `workorder_query(scope=with_tasks)` 返回的工单行子集（看板生产进度用）。 */
export interface MesWorkorderProgress {
	workorderId?: number;
	workorderCode: string;
	productName?: string;
	quantity?: number;
	/** 累计已入库（生产进度口径）。 */
	quantityReceipted?: number;
	/** 报工累计产出。 */
	quantityProduced?: number;
	status?: string;
	requestDate?: string | number;
}

/** `message_query(scope=my_list)` 返回的消息行子集（看板「我的消息」用）。 */
export interface MesMessageItem {
	messageId?: number;
	messageTitle?: string;
	messageContent?: string;
	senderNick?: string;
	processTime?: string;
	status?: string;
	messageLevel?: string;
	jumpUrl?: string;
}

/** `home_summary` 工具里插件会用到的子集；其余字段原样保留给模型。 */
export interface MesHomeKpi {
	workorderOpen?: number;
	workorderOverdue?: number;
	todayOutput?: number;
	qualityRate?: number;
	pendingInspect?: number;
	qcIqc?: number;
	qcPqc?: number;
	qcOqc?: number;
	qcRqc?: number;
	approvalPending?: number;
	pendingIssue?: number;
	pendingProductRecpt?: number;
	pendingItemRecpt?: number;
	pendingSales?: number;
	stockAlarm?: number;
	machineryTotal?: number;
	machineryWorking?: number;
	machineryRepair?: number;
	machineryStop?: number;
	[key: string]: unknown;
}

export interface MesHomeAlert {
	module?: string;
	level?: string;
	type?: string;
	text?: string;
	sub?: string;
	path?: string;
}

export interface MesHomeTodo {
	type?: string;
	title?: string;
	extra?: string;
	path?: string;
	count?: number;
	level?: string;
}

export interface MesHomeSummary {
	kpi?: MesHomeKpi;
	todos?: MesHomeTodo[];
	alerts?: MesHomeAlert[];
	trend?: Array<Record<string, unknown>>;
	[key: string]: unknown;
}

/** 插件与 MES 的鉴权方式：账号密码（MCP 代登录）或设备授权 token（Bearer 直传）。 */
export type MesLoginMode = "password" | "deviceAuth";

/** 持久化的非密钥连接配置。 */
export interface MesConnectionConfig {
	baseUrl: string;
	username: string;
	/** MES 网页地址（设备授权页挂在它下面）；空串表示未配置，设备授权启动时按服务地址推导。 */
	authUrl: string;
	/** 鉴权方式：账号密码为 `password`，设备授权成功后写为 `deviceAuth`。 */
	mode: MesLoginMode;
	/** false 时密码只在内存里，重开 App 需重新输入。 */
	rememberPassword: boolean;
}

export type MesConnectionStatus = "unconfigured" | "connecting" | "connected" | "error";

/** 设备授权流程的可见状态；插件 UI 据此渲染等待/成功/失败。 */
export type MesDeviceAuthPhase = "idle" | "waiting" | "success" | "expired" | "failed";

export interface MesConnectionState {
	status: MesConnectionStatus;
	config: MesConnectionConfig;
	hasPassword: boolean;
	hasDeviceAuthToken: boolean;
	/** user_code 供用户与浏览器授权页比对（防钓鱼），离开 waiting 后清空。 */
	deviceAuth: { phase: MesDeviceAuthPhase; message?: string; userCode?: string };
	login: MesLoginInfo | null;
	tools: MesTool[];
	error: string | null;
}
