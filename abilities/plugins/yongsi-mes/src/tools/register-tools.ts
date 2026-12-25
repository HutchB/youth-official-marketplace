import type { Disposable, PluginAgentApi } from "@vetta-org/plugin-sdk";
import type { MesRuntime } from "../domain/mes-runtime.js";
import { buildToolDescription, DOMAIN_LABEL, domainOfTool, MODEL_TEXT } from "../domain/tool-catalog.js";
import type { MesTool } from "../domain/mes-types.js";

const STATUS_TOOL_ID = "mes_status";
const OPEN_TOOL_ID = "mes_open_workbench";
const ENTRY_TOOL_NAMES = new Set<string>([STATUS_TOOL_ID, OPEN_TOOL_ID]);
const SCOPE = ["conversation", "project"] as const;

/** `mes_status` / `mes_open_workbench` 不映射 MES 接口，消息卡片不为它们出骨架。 */
export function isEntryToolName(name: string): boolean {
	return ENTRY_TOOL_NAMES.has(name);
}

/**
 * 注册 Agent 工具面：
 * - 两个入口工具始终存在，让 Agent 能判断「能不能用」并把用户引去登录；
 * - MES 服务端工具在工具清单变化时整体重注册（连接成功 / 断开 / 缓存）。
 */
export function registerMesAgentTools(
	agent: Pick<PluginAgentApi, "registerTool">,
	runtime: MesRuntime,
	openWorkbench: () => void,
): Disposable {
	const entryDisposables = [
		registerStatusTool(agent, runtime),
		registerOpenWorkbenchTool(agent, openWorkbench),
	];
	const dynamicDisposables: Disposable[] = [];
	const offTools = runtime.onToolsChanged((tools) => {
		for (const disposable of dynamicDisposables) disposable.dispose();
		dynamicDisposables.length = 0;
		for (const tool of tools) dynamicDisposables.push(registerMesTool(agent, runtime, tool));
	});
	return {
		dispose: () => {
			offTools();
			for (const disposable of [...dynamicDisposables, ...entryDisposables]) disposable.dispose();
		},
	};
}

function registerStatusTool(agent: Pick<PluginAgentApi, "registerTool">, runtime: MesRuntime): Disposable {
	return agent.registerTool({
		id: STATUS_TOOL_ID,
		name: STATUS_TOOL_ID,
		label: "涌思&城资MES · 连接状态",
		description: [
			"查询涌思&城资MES插件的连接状态：是否已登录、登录账号、服务端版本、可用工具数量。",
			"用户问「MES 连上了吗 / 能不能用 MES」或你在调用其它 mes_* 工具收到「未连接」时调用。",
		].join("\n"),
		parameters: { type: "object", additionalProperties: false, properties: {} },
		scope_use: SCOPE,
		handler: () => {
			const { state } = runtime.getSnapshot();
			return {
				connected: state.status === "connected",
				status: state.status,
				authMode: state.config.mode,
				username: state.config.username || null,
				server: state.config.baseUrl,
				serverVersion: state.login?.server_version ?? null,
				roles: state.login?.roles ?? [],
				toolCount: state.tools.length,
				error: state.error,
				next: state.status === "connected" ? undefined : NOT_CONNECTED_NEXT,
			};
		},
	});
}

const NOT_CONNECTED_NEXT = "涌思&城资MES 未连接：请让用户打开「涌思&城资MES」完成登录（可调用 mes_open_workbench），连接后再继续。";

function registerOpenWorkbenchTool(agent: Pick<PluginAgentApi, "registerTool">, openWorkbench: () => void): Disposable {
	return agent.registerTool({
		id: OPEN_TOOL_ID,
		name: OPEN_TOOL_ID,
		label: "涌思&城资MES · 打开工作台",
		description:
			"打开涌思&城资MES 工作台（整页视图：登录、工作台概览、流程说明书、工具清单）。用户要看涌思&城资MES 工作台概览、问今天概况时可直接打开；未连接时也用它把用户带去登录。",
		parameters: { type: "object", additionalProperties: false, properties: {} },
		scope_use: SCOPE,
		handler: () => {
			openWorkbench();
			return { opened: true };
		},
	});
}

function registerMesTool(agent: Pick<PluginAgentApi, "registerTool">, runtime: MesRuntime, tool: MesTool): Disposable {
	return agent.registerTool<Record<string, unknown>>({
		id: `mes-${tool.name}`,
		name: `mes_${tool.name}`,
		label: `${DOMAIN_LABEL[domainOfTool(tool.name)]} · ${tool.annotations?.title ?? tool.name}`,
		description: buildToolDescription(tool, MODEL_TEXT),
		parameters: tool.inputSchema,
		scope_use: SCOPE,
		timeoutMs: 90_000,
		// SDK 0.3.24 的 handler 上下文没有 AbortSignal；单次调用由 MCP 客户端的 60s 超时兜底。
		handler: ({ trigger }) => runtime.callTool(tool.name, trigger.input ?? {}),
	});
}
