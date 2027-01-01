import { definePlugin, type PluginCardProps, type PluginWorkspaceViewProps } from "@vetta-org/plugin-sdk";
import { ConsoleDeck } from "./console-deck";
import { APPROVAL_CARD_TYPE, PROJECT_TAB_ID, WORKSPACE_VIEW_ID } from "./constants";
import { ApprovalCard } from "./features/approvals/components/approval-card";
import { pendingApprovalCard } from "./features/approvals/pending-approval-card";
import { ProjectPanel } from "./features/project-panel/components/project-panel";
import { useProjectTab } from "./features/project-panel/hooks/use-project-tab";
import { VercelWorkspace } from "./features/workspace/components/vercel-workspace";
import { registerAgentAccess } from "./tools/register-tools";
import "./style.css";

export default definePlugin({
	activate(ctx) {
		const deck = new ConsoleDeck(ctx);
		ctx.ui.registerWorkspaceView({
			id: WORKSPACE_VIEW_ID,
			label: "%view.label%",
			description: "%view.description%",
			icon: "icon-[solar--rocket-2-linear]",
			component: (props: PluginWorkspaceViewProps) => <VercelWorkspace {...props} deck={deck} />,
		});
		ctx.ui.registerActivityTab({
			id: PROJECT_TAB_ID,
			label: "%tab.project%",
			scope_use: ["project", "conversation"],
			component: () => <ProjectPanel deck={deck} />,
			useMeta: ({ cwd }) => useProjectTab(deck, cwd),
		});
		ctx.ui.registerCardRenderer({
			type: APPROVAL_CARD_TYPE,
			title: "%card.approval%",
			component: (props: PluginCardProps) => <ApprovalCard {...props} deck={deck} />,
			pendingFor: pendingApprovalCard,
		});
		const access = registerAgentAccess(deck);
		const stopBadge = deck.gate.records.subscribe(() => {
			const count = deck.gate.records.get().filter((record) => record.status === "waiting").length;
			ctx.ui.setWorkspaceViewBadge(WORKSPACE_VIEW_ID, count ? { kind: "count", count, tone: "warning" } : null);
		});
		void deck.ready;
		return () => {
			stopBadge();
			for (const registration of access) registration.dispose();
			// Last: it answers every waiting request, so no agent call is left hanging.
			deck.dispose();
		};
	},
});
