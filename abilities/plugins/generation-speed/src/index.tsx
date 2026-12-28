import { definePlugin } from "@vetta-org/plugin-sdk";
import type { PluginTurnCardContribution } from "@vetta-org/plugin-sdk";
import { fetchedPagesStore } from "./features/turn-sources/services/fetched-pages-store";
import { ReplyHudCard } from "./features/turn-summary/components/reply-hud-card";
import { setPluginContext } from "./plugin-context";
// Tailwind pipeline only — business CSS here would leak into the host page.
import "./style.css";

/**
 * `placement` 是较新 SDK 的 turn card 字段；本插件安装的旧 SDK 0.3.17 还没有它。
 * 旧宿主忽略这个多余字段并回落到 footer，所以这里不抬高 `pluginApiVersion`。
 */
type TurnCardWithPlacement = PluginTurnCardContribution & {
	placement?: "footer" | "composer-status";
};

export default definePlugin({
	activate(ctx) {
		setPluginContext(ctx);

		// 输入框上方状态胶囊行里的紧凑 HUD：实时速度与本轮 token 数，点击在上方展开详情。
		// 先注册卡片再订阅事件：订阅要 `agent.session.read`，宿主拒绝订阅不该让 HUD 一起消失。
		const contribution = {
			id: "turn-speed",
			component: ReplyHudCard,
			scope_use: ["conversation", "project"],
			placement: "composer-status",
		} satisfies TurnCardWithPlacement;
		const card = ctx.ui.registerTurnCard(contribution);

		// 生成读数走 `useGenerationMetrics`（宿主计算、provider 上报），这里只订阅工具打开的网页。
		let conversationEvents: { dispose(): void } | null = null;
		try {
			conversationEvents = ctx.conversation.on((event) => fetchedPagesStore.handle(event));
		} catch (error) {
			console.warn("[generation-speed] conversation events unavailable; the sources list stays empty", error);
		}

		return () => {
			conversationEvents?.dispose();
			card.dispose();
			setPluginContext(null);
		};
	},
});