import { suggestWebUrl } from "../../../domain/connection-settings.js";
import { MES_SKILLS } from "../../../domain/skill-catalog.js";
import { ActionButton } from "../../../shared/components/action-button.js";
import { LoadingSpinner } from "../../../shared/components/loading-spinner.js";
import { useMesSnapshot } from "../../../shared/hooks/use-runtime-snapshot.js";
import { TONES } from "../../../shared/styles/palette.js";
import type { MesUiDeps } from "../../../shared/plugin-deps.js";

export type WorkbenchTab = "overview" | "tools" | "skills";

const TABS: readonly { id: WorkbenchTab; labelKey: string; titleKey: string }[] = [
	{ id: "overview", labelKey: "wb.tab.overview", titleKey: "dashboard.title" },
	{ id: "tools", labelKey: "wb.tab.tools", titleKey: "tools.title" },
	{ id: "skills", labelKey: "wb.tab.skills", titleKey: "skills.title" },
];

/** 工作台页头：按页签显示标题与数据口径，右侧操作区，下方为下划线标签页。 */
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
	const { state, homeLoading } = snapshot;
	const webUrl = state.config.authUrl.trim() || suggestWebUrl(state.config.baseUrl);
	const activeTitleKey = TABS.find((tab) => tab.id === activeTab)?.titleKey ?? "dashboard.title";

	const refresh = async () => {
		try {
			await runtime.refreshHome();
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
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="min-w-0">
					<h1 className="text-lg font-semibold tracking-tight text-foreground">{t(activeTitleKey)}</h1>
					<div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
						{activeTab === "overview" ? (
							<>
								<span className="inline-flex items-center gap-1.5">
									<span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: TONES.emerald.color }} />
									<span className="font-medium text-foreground">
										{(state.login?.username ?? state.config.username) || "—"}
									</span>
									{state.login?.nick_name && state.login.nick_name !== state.login.username ? (
										<span>· {state.login.nick_name}</span>
									) : null}
								</span>
								{state.login?.roles?.length ? (
									<>
										<span className="opacity-40">·</span>
										<span>{t("connection.roles", { roles: state.login.roles.join(" / ") })}</span>
									</>
								) : null}
								{state.login?.server_version ? (
									<>
										<span className="opacity-40">·</span>
										<span>{t("connection.serverVersion", { version: state.login.server_version })}</span>
									</>
								) : null}
								<span className="opacity-40">·</span>
								<span>{t("connection.toolsReady", { count: state.tools.length })}</span>
							</>
						) : null}
						{activeTab === "tools" ? (
							<span>
								{t("tools.subtitle")} · {t("tools.count", { count: state.tools.length })}
							</span>
						) : null}
						{activeTab === "skills" ? <span>{t("skills.subtitle", { count: state.tools.length })}</span> : null}
					</div>
				</div>
				<div className="flex shrink-0 items-center gap-1.5">
					{webUrl ? (
						<ActionButton size="sm" variant="secondary" onClick={() => void openWeb()}>
							<span className="icon-[solar--square-arrow-right-up-linear]" />
							{t("connection.openWeb")}
						</ActionButton>
					) : null}
					<ActionButton size="sm" variant="ghost" onClick={() => void refresh()} disabled={homeLoading}>
						{homeLoading ? <LoadingSpinner /> : <span className="icon-[solar--refresh-square-linear]" />}
						{t("common.refresh")}
					</ActionButton>
					<ActionButton size="sm" variant="ghost" onClick={() => void runtime.disconnect()}>
						<span className="icon-[solar--logout-2-linear]" />
						{t("connection.logout")}
					</ActionButton>
				</div>
			</div>

			<nav className="flex items-center gap-5 border-b border-border">
				{TABS.map((tab) => {
					const active = activeTab === tab.id;
					const count = tab.id === "tools" && state.tools.length > 0 ? state.tools.length : tab.id === "skills" ? MES_SKILLS.length : null;
					return (
						<button
							key={tab.id}
							type="button"
							onClick={() => onTabChange(tab.id)}
							className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-0.5 pb-2.5 text-[13px] font-medium transition-colors ${
								active
									? "border-primary text-foreground"
									: "border-transparent text-muted-foreground hover:text-foreground"
							}`}
						>
							<span className={active ? "font-semibold" : undefined}>{t(tab.labelKey)}</span>
							{count !== null ? (
								<span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-muted-foreground">
									{count}
								</span>
							) : null}
						</button>
					);
				})}
			</nav>
		</div>
	);
}
