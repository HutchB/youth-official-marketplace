import { useEffect, useState } from "react";
import type { PluginWorkspaceViewHeader } from "@vetta-org/plugin-sdk";
import type { MesUiDeps } from "../../../shared/plugin-deps.js";
import { ConnectionStatusPill } from "../../../shared/components/connection-status-pill.js";
import { useMesSnapshot } from "../../../shared/hooks/use-runtime-snapshot.js";
import { ConnectionForm } from "../../connection/components/connection-form.js";
import { SkillsPanel } from "../../skills/components/skills-panel.js";
import { ToolInventory } from "../../tool-inventory/components/tool-inventory.js";
import { WorkbenchHeader, type WorkbenchTab } from "./workbench-header.js";
import { WorkbenchOverview } from "./workbench-overview.js";

export const WORKBENCH_VIEW_ID = "workbench";

/** 工作台：未连接时是品牌登录页；连接后按「概览 / 工具 / 技能」标签页展示。 */
export function MesWorkbenchView({ deps }: { deps: MesUiDeps }) {
	const { t, runtime } = deps;
	const snapshot = useMesSnapshot(runtime);
	const { state } = snapshot;
	const [tab, setTab] = useState<WorkbenchTab>("overview");
	const connected = state.status === "connected";

	// 把标题与状态搬进宿主页头；实时 setter，状态变了就重推一次。
	useEffect(() => {
		const header: PluginWorkspaceViewHeader = {
			hideTitle: true,
			left: (
				<div className="no-drag flex items-center gap-2.5">
					<span className="icon-[solar--cpu-bolt-linear] text-base text-primary" />
					<span className="text-sm font-semibold text-foreground">{t("view.workbench.label")}</span>
					<ConnectionStatusPill status={state.status} t={t} />
					{connected && state.login?.username ? (
						<span className="hidden text-xs text-muted-foreground sm:inline">{state.login.username}</span>
					) : null}
				</div>
			),
			right: (
				<div className="no-drag flex items-center gap-2">
					{state.login?.server_version ? (
						<span className="hidden text-[11px] text-muted-foreground md:inline">ktg-mes · {state.login.server_version}</span>
					) : null}
					{state.tools.length > 0 ? (
						<span className="rounded-full bg-muted px-2 py-0.5 text-[10px] tabular-nums text-muted-foreground">
							{t("tools.count", { count: state.tools.length })}
						</span>
					) : null}
				</div>
			),
		};
		deps.ui.setWorkspaceViewHeader(WORKBENCH_VIEW_ID, header);
	});

	useEffect(() => () => deps.ui.setWorkspaceViewHeader(WORKBENCH_VIEW_ID, null), [deps.ui]);

	if (!connected) {
		return (
			<div className="mes-canvas mes-scroll h-full overflow-y-auto">
				<div className="mes-login-glow flex min-h-full flex-col items-center justify-center px-6 py-9">
					<div className="w-full max-w-[430px]">
						<div className="mb-5 flex flex-col items-center gap-3 text-center">
							{deps.iconUrl ? (
								<img
									src={deps.iconUrl}
									alt=""
									className="mes-login-card flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-background object-contain p-2"
								/>
							) : (
								<span
									className="mes-login-card flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-background text-primary"
								>
									<span className="icon-[solar--cpu-bolt-bold] text-2xl" />
								</span>
							)}
							<h1 className="text-xl font-semibold tracking-tight text-foreground">{t("plugin.name")}</h1>
							<p className="max-w-[380px] text-xs leading-5 text-muted-foreground">{t("workbench.loginSubtitle")}</p>
						</div>

						<div className="mes-login-card rounded-[18px] border border-border bg-background p-5">
							<ConnectionForm deps={deps} />
						</div>

						<p className="mt-4 text-center text-[11px] text-muted-foreground">{t("workbench.sharedConfigNote")}</p>
						<div className="mt-2.5 flex items-center justify-center gap-3 text-[11px] text-muted-foreground">
							<span>{t("workbench.capTools")}</span>
							<span className="h-[3px] w-[3px] rounded-full bg-muted-foreground opacity-50" />
							<span>{t("workbench.capDomains")}</span>
							<span className="h-[3px] w-[3px] rounded-full bg-muted-foreground opacity-50" />
							<span>{t("workbench.capDashboard")}</span>
						</div>
					</div>
				</div>
			</div>
		);
	}

	return (
		<div className="mes-canvas mes-scroll h-full overflow-y-auto">
			<div className="mx-auto flex w-full max-w-[1120px] flex-col gap-4 px-6 py-6">
				<WorkbenchHeader deps={deps} activeTab={tab} onTabChange={setTab} />
				{tab === "overview" ? <WorkbenchOverview deps={deps} /> : null}
				{tab === "tools" ? <ToolInventory deps={deps} /> : null}
				{tab === "skills" ? <SkillsPanel deps={deps} /> : null}
			</div>
		</div>
	);
}
