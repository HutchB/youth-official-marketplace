import { suggestWebUrl } from "../../../domain/connection-settings.js";
import { MES_SKILLS } from "../../../domain/skill-catalog.js";
import { ActionButton } from "../../../shared/components/action-button.js";
import { LoadingSpinner } from "../../../shared/components/loading-spinner.js";
import { useMesSnapshot } from "../../../shared/hooks/use-runtime-snapshot.js";
import type { MesUiDeps } from "../../../shared/plugin-deps.js";

export type WorkbenchTab = "overview" | "tools" | "skills";

const TABS: readonly { id: WorkbenchTab; labelKey: string; titleKey: string }[] = [
	{ id: "overview", labelKey: "wb.tab.overview", titleKey: "dashboard.title" },
	{ id: "tools", labelKey: "wb.tab.tools", titleKey: "tools.title" },
	{ id: "skills", labelKey: "wb.tab.skills", titleKey: "skills.title" },
];

/** 工作台工具栏：页标题 + 分段页签 + 连接操作，全部收进一行。 */
export function WorkbenchHeader({
	deps,
	activeTab,
	onTabChange,
}: {
	deps: MesUiDeps;
	activeTab: WorkbenchTab;
	onTabChange: (tab: WorkbenchTab) => void;
}) {
	const { runtime, t, notify } = deps;
	const snapshot = useMesSnapshot(runtime);
	const { state, overviewLoading } = snapshot;
	const webUrl = state.config.authUrl.trim() || suggestWebUrl(state.config.baseUrl);
	const activeTitleKey = TABS.find((tab) => tab.id === activeTab)?.titleKey ?? "dashboard.title";
	const toolCount = state.tools.length;

	const refresh = async () => {
		try {
			await runtime.refreshOverview();
		} catch (error) {
			notify({ message: t("notify.dashboardFailed"), error });
		}
	};

	const openWeb = async () => {
		try {
			await deps.ui.openExternal(webUrl);
		} catch (error) {
			notify({ message: t("notify.openWebFailed"), error });
		}
	};

	return (
		<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
			<div className="flex min-w-0 flex-wrap items-center gap-3">
				<h1 className="text-[18px] font-semibold leading-7 tracking-tight text-foreground">{t(activeTitleKey)}</h1>
				<div
					role="tablist"
					aria-label={t("wb.tabsLabel")}
					className="inline-flex items-center gap-0.5 rounded-[10px] border border-border bg-card p-[3px]"
				>
					{TABS.map((tab) => {
						const active = activeTab === tab.id;
						const count =
							tab.id === "tools" && toolCount > 0 ? toolCount : tab.id === "skills" ? MES_SKILLS.length : null;
						return (
							<button
								key={tab.id}
								type="button"
								role="tab"
								aria-selected={active}
								onClick={() => onTabChange(tab.id)}
								className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[12px] transition-colors ${
									active ? "bg-muted font-semibold text-foreground" : "text-muted-foreground hover:text-foreground"
								}`}
							>
								<span>{t(tab.labelKey)}</span>
								{count !== null ? (
									<span
										className={`rounded-full px-1.5 py-px text-[10px] tabular-nums ${
											active ? "bg-background text-foreground" : "bg-muted text-muted-foreground"
										}`}
									>
										{count}
									</span>
								) : null}
							</button>
						);
					})}
				</div>
			</div>
			<div className="flex shrink-0 items-center gap-1.5">
				{webUrl ? (
					<ActionButton size="sm" variant="secondary" onClick={() => void openWeb()}>
						<span className="icon-[solar--square-arrow-right-up-linear]" />
						{t("connection.openWeb")}
					</ActionButton>
				) : null}
				<ActionButton size="sm" variant="ghost" onClick={() => void refresh()} disabled={overviewLoading}>
					{overviewLoading ? <LoadingSpinner /> : <span className="icon-[solar--refresh-square-linear]" />}
					{t("common.refresh")}
				</ActionButton>
				<ActionButton size="sm" variant="ghost" onClick={() => void runtime.disconnect()}>
					<span className="icon-[solar--logout-2-linear]" />
					{t("connection.logout")}
				</ActionButton>
			</div>
		</div>
	);
}
