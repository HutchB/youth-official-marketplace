import { useEffect, useState } from "react";
import type { PluginWorkspaceViewHeader } from "@vetta-org/plugin-sdk";
import type { MesUiDeps } from "../../../shared/plugin-deps.js";
import { ConnectionStatusPill } from "../../../shared/components/connection-status-pill.js";
import { IconTile } from "../../../shared/components/icon-tile.js";
import { useMesSnapshot } from "../../../shared/hooks/use-runtime-snapshot.js";
import type { ToneName } from "../../../shared/styles/palette.js";
import { ConnectionForm } from "../../connection/components/connection-form.js";
import { SkillsPanel } from "../../skills/components/skills-panel.js";
import { ToolInventory } from "../../tool-inventory/components/tool-inventory.js";
import { WorkbenchHeader, type WorkbenchTab } from "./workbench-header.js";
import { WorkbenchOverview } from "./workbench-overview.js";

export const WORKBENCH_VIEW_ID = "workbench";

const LOGIN_FEATURES: readonly { icon: string; tone: ToneName; titleKey: string; descKey: string }[] = [
	{ icon: "icon-[solar--server-square-linear]", tone: "sky", titleKey: "workbench.capTools", descKey: "workbench.capToolsDesc" },
	{ icon: "icon-[solar--book-bookmark-linear]", tone: "violet", titleKey: "workbench.capDomains", descKey: "workbench.capDomainsDesc" },
	{ icon: "icon-[solar--chart-square-linear]", tone: "emerald", titleKey: "workbench.capDashboard", descKey: "workbench.capDashboardDesc" },
];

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
				<div className="mes-login-glow flex min-h-full items-center justify-center px-6 py-10">
					<div className="grid w-full max-w-[980px] items-center gap-8 lg:grid-cols-[minmax(0,1fr)_430px]">
						<div className="flex flex-col gap-5">
							<div className="flex items-start gap-3.5">
								{deps.iconUrl ? (
									<img
										src={deps.iconUrl}
										alt=""
										className="mes-login-card flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-border bg-background object-contain p-2"
									/>
								) : (
									<span className="mes-login-card flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-border bg-background text-primary">
										<span className="icon-[solar--cpu-bolt-bold] text-2xl" />
									</span>
								)}
								<div className="min-w-0">
									<h1 className="text-[22px] font-semibold leading-8 tracking-tight text-foreground">{t("plugin.name")}</h1>
									<p className="mt-1 max-w-[440px] text-[13px] leading-6 text-muted-foreground">
										{t("workbench.loginSubtitle")}
									</p>
								</div>
							</div>
							<ul className="flex flex-col gap-2.5">
								{LOGIN_FEATURES.map((feature) => (
									<li
										key={feature.titleKey}
										className="flex items-start gap-3 rounded-xl border border-border bg-card px-3.5 py-3"
									>
										<IconTile icon={feature.icon} tone={feature.tone} size="sm" />
										<div className="min-w-0">
											<div className="text-[13px] font-semibold text-foreground">{t(feature.titleKey)}</div>
											<div className="mt-0.5 text-[12px] leading-5 text-muted-foreground">{t(feature.descKey)}</div>
										</div>
									</li>
								))}
							</ul>
						</div>

						<div className="mes-login-card rounded-xl border border-border bg-background p-5">
							<ConnectionForm deps={deps} />
							<p className="mt-4 text-center text-[11px] leading-4 text-muted-foreground">
								{t("workbench.sharedConfigNote")}
							</p>
						</div>
					</div>
				</div>
			</div>
		);
	}

	return (
		<div className="mes-canvas mes-scroll h-full overflow-y-auto">
			<div className="mx-auto flex w-full max-w-[1160px] flex-col gap-4 px-5 py-5 lg:px-7">
				<WorkbenchHeader deps={deps} activeTab={tab} onTabChange={setTab} />
				{tab === "overview" ? <WorkbenchOverview deps={deps} /> : null}
				{tab === "tools" ? <ToolInventory deps={deps} /> : null}
				{tab === "skills" ? <SkillsPanel deps={deps} /> : null}
			</div>
		</div>
	);
}
