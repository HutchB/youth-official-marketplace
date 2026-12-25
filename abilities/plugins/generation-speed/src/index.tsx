import { definePlugin } from "@vetta-org/plugin-sdk";
import { fetchedPagesStore } from "./features/turn-sources/services/fetched-pages-store";
import { ReplyHudCard } from "./features/turn-summary/components/reply-hud-card";
import { setPluginContext } from "./plugin-context";
// Tailwind pipeline only — business CSS here would leak into the host page.
import "./style.css";

export default definePlugin({
	activate(ctx) {
		setPluginContext(ctx);

		// 最新一轮回复下方的 HUD：宿主算好的生成读数 + 本轮来源，点击打开详情。
		// 先注册卡片再订阅事件：订阅要 `agent.session.read`，宿主拒绝订阅不该让 HUD 一起消失。
		const card = ctx.ui.registerTurnCard({
			id: "turn-speed",
			component: ReplyHudCard,
			scope_use: ["conversation", "project"],
		});

		// 生成读数走 `useGenerationMetrics`（宿主计算、provider 上报），这里只订阅工具打开的网页。
		let conversationEvents: { dispose(): void } | null = null;
		try {
			conversationEvents = ctx.conversation.on((event) => fetchedPagesStore.handle(event));
		} catch (error) {
			console.warn("[generation-speed] conversation events unavailable; the sources row stays empty", error);
		}

		return () => {
			conversationEvents?.dispose();
			card.dispose();
			setPluginContext(null);
		};
	},
});
