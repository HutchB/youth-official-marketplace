import { definePlugin, type PluginContext } from "@vetta-org/plugin-sdk";
import { hasConnectionSettings, SETTINGS_FILE } from "./domain/connection-settings.js";
import { MesRuntime } from "./domain/mes-runtime.js";
import { RESULT_CARD_TYPE, type ToolResultText } from "./domain/tool-results.js";
import { isEntryToolName, registerMesAgentTools } from "./tools/register-tools.js";
import { createMesWorkbench } from "./features/workbench/create-workbench.js";
import { WORKBENCH_VIEW_ID } from "./features/workbench/components/mes-workbench.js";
import type { Translate } from "./shared/plugin-deps.js";
import "./style.css";

const PLUGIN_ID = "yongsi-mes";
const ONBOARDING_FILE = "onboarding.json";


export default definePlugin({
	activate(ctx) {
		const t: Translate = (key, params) => ctx.i18n.t(key, params);
		const notify = ctx.ui.notify;

		const runtime = new MesRuntime({
			storage: ctx.storage,
			secrets: ctx.secrets,
			network: ctx.network,
			pluginVersion: ctx.plugin.version,
			openWorkbench: () => ctx.ui.openWorkspaceView(WORKBENCH_VIEW_ID),
			openExternal: (url) => void ctx.ui.openExternal(url),
			resultText: resultText(t),
		});

		const workbench = createMesWorkbench({
			runtime,
			t,
			notify,
			ui: ctx.ui,
			iconUrl: ctx.plugin.iconUrl,
		});

		const toolsDisposable = registerMesAgentTools(ctx.agent, runtime, () => ctx.ui.openWorkspaceView(WORKBENCH_VIEW_ID));

		ctx.ui.registerWorkspaceView({
			id: WORKBENCH_VIEW_ID,
			label: "%view.workbench.label%",
			icon: "icon-[solar--cpu-bolt-linear]",
			description: "%view.workbench.description%",
			component: workbench.Workbench,
		});

		// 插件详情页顶部的快速配置与引导：这里保存连接后，工作台与 Agent 工具立即生效。
		ctx.ui.registerAbilityDetailSlot({
			id: "setup",
			abilityId: PLUGIN_ID,
			component: workbench.AbilitySetup,
		});

		ctx.ui.registerCardRenderer({
			type: RESULT_CARD_TYPE,
			title: t("cards.query"),
			component: workbench.ResultCard,
			pendingFor: (toolCall) =>
				toolCall.toolName.startsWith("mes_") && !isEntryToolName(toolCall.toolName)
					? { type: RESULT_CARD_TYPE, title: toolCall.toolName.slice(4) }
					: null,
		});


		// 首次启用引导通知不等 runtime.initialize()（凭据库/缓存/连接串行等待会拖几秒），
		// 激活后立刻并发检查 onboarding + settings 两个存储文件即可发出。
		void announceOnboardingOnce(ctx, t);
		void runtime.initialize().catch((error) => {
			// 启动自动重连失败（token 过期、服务未启动）已在 runtime 状态里，由工作台
			// 登录卡展示「登录已过期 + 重新授权」，不在这里弹全局错误 Toast；
			// 走到 catch 的只剩读配置/凭据库等意外失败。
			notify({ message: t("notify.connectionFailed"), error });
		});

		return () => {
			toolsDisposable.dispose();
			runtime.dispose();
		};
	},
});

/**
 * 安装 / 首次启用后的引导提示：只在从未提示过且尚未配置时弹一次全局 Toast，
 * 告诉用户去哪里配置、去哪里使用。提示过之后持久化标记，避免每次启动都打扰。
 * 只读 onboarding.json + settings.json（不碰加密凭据库），激活时即时发出。
 */
async function announceOnboardingOnce(ctx: PluginContext, t: Translate): Promise<void> {
	try {
		const [existing, settingsText] = await Promise.all([
			ctx.storage.readFile(ONBOARDING_FILE, "utf8"),
			ctx.storage.readFile(SETTINGS_FILE, "utf8"),
		]);
		if (existing !== null) return;
		if (hasConnectionSettings(settingsText)) return;
		ctx.ui.notify({
			title: t("plugin.name"),
			message: t("notify.setupGuide"),
			variant: "info",
			durationMs: 6000,
		});
		await ctx.storage.writeFile(ONBOARDING_FILE, JSON.stringify({ notifiedAt: Date.now() }), "utf8");
	} catch {
		// 引导标记读写失败不影响连接与使用，下次启动会再提示一次。
	}
}

function resultText(t: Translate): ToolResultText {
	return {
		writeAccepted: "写入已受理。把返回的单据编号与状态告诉用户，并用对应查询工具核对结果后再进行下一步。",
		writeRejected: "写入被拒绝：先向用户复述要写入的内容，取得明确同意后以 confirm=true 重新调用。",
		callFailed: "调用失败：按 message 修正参数后重试；ID 类字段必须来自查询结果，不要编造。",
		emptyRows: "没有查到数据：换筛选条件再查，或向用户确认对象编码/名称。",
		rows: (count) => t("cards.rows", { count }),
	};
}
