import { suggestWebUrl } from "../../../domain/connection-settings.js";
import { formatNumber } from "../../../shared/formatters/format-number.js";
import { LoadingSpinner } from "../../../shared/components/loading-spinner.js";
import { useMesSnapshot } from "../../../shared/hooks/use-runtime-snapshot.js";
import { TONES } from "../../../shared/styles/palette.js";
import type { MesUiDeps } from "../../../shared/plugin-deps.js";
import { AlertsPanel } from "./alerts-panel.js";
import { MessagesPanel } from "./messages-panel.js";
import { MetricsPanel } from "./metrics-panel.js";
import { OverviewKpiBand, type OverviewKpiItem } from "./overview-kpi-band.js";
import { TodosPanel } from "./todos-panel.js";
import { WorkordersPanel } from "./workorders-panel.js";

/** 工作台概览：KPI 带 + 生产中工单 / 告警 / 今日待办 / 我的消息 + 运营指标。 */
export function WorkbenchOverview({ deps }: { deps: MesUiDeps }) {
	const { t, runtime } = deps;
	const snapshot = useMesSnapshot(runtime);
	const { state, home, homeLoading, workorders, workordersTotal, messages, refreshedAt } = snapshot;
	const kpi = home?.kpi;
	const todos = home?.todos ?? [];
	const alerts = home?.alerts ?? [];
	const num = (value: number | undefined): number => (typeof value === "number" ? value : 0);

	if (homeLoading && !home) {
		return (
			<div className="flex min-h-[260px] flex-col items-center justify-center gap-2.5 rounded-xl border border-border bg-card text-[12px] text-muted-foreground">
				<LoadingSpinner />
				<span>{t("dashboard.loading")}</span>
			</div>
		);
	}

	const webBase = state.config.authUrl.trim() || suggestWebUrl(state.config.baseUrl);
	const openPath = async (path?: string) => {
		if (!path) return;
		const target = /^https?:\/\//i.test(path)
			? path
			: `${webBase.replace(/\/+$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
		try {
			await deps.ui.openExternal(target);
		} catch (error) {
			deps.notify({ message: t("notify.openWebFailed"), error });
		}
	};

	const unreadCount = (() => {
		const messageTodo = todos.find((todo) => todo.type === "MY_MESSAGE");
		if (typeof messageTodo?.count === "number") return messageTodo.count;
		return messages.filter((message) => message.status === "UNREAD").length;
	})();
	const visibleTodos = todos.filter((todo) => todo.type !== "MY_MESSAGE");
	const updatedTime = refreshedAt
		? new Date(refreshedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
		: null;

	const kpiItems: OverviewKpiItem[] = [
		{
			label: t("dashboard.openWorkorders"),
			value: formatNumber(num(kpi?.workorderOpen)),
			icon: "icon-[solar--clipboard-list-linear]",
			tone: "sky",
			sub: (
				<span style={num(kpi?.workorderOverdue) > 0 ? { color: TONES.rose.color, fontWeight: 600 } : undefined}>
					{t("dashboard.openWorkordersSub", { count: num(kpi?.workorderOverdue) })}
				</span>
			),
		},
		{
			label: t("dashboard.overdue"),
			value: formatNumber(num(kpi?.workorderOverdue)),
			icon: "icon-[solar--alarm-linear]",
			tone: "rose",
			hot: num(kpi?.workorderOverdue) > 0,
			sub: (
				<span
					className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
					style={{ background: TONES.rose.background, color: TONES.rose.color }}
				>
					{t("dashboard.overdueSub")}
				</span>
			),
		},
		{
			label: t("dashboard.pendingInspectTitle"),
			value: formatNumber(num(kpi?.pendingInspect)),
			icon: "icon-[solar--shield-check-linear]",
			tone: "emerald",
			sub: (
				<span>
					{t("dashboard.qcBreakdown", {
						iqc: num(kpi?.qcIqc),
						pqc: num(kpi?.qcPqc),
						oqc: num(kpi?.qcOqc),
						rqc: num(kpi?.qcRqc),
					})}
				</span>
			),
		},
		{
			label: t("dashboard.stockAlarm"),
			value: formatNumber(num(kpi?.stockAlarm)),
			icon: "icon-[solar--bell-bing-bold]",
			tone: "amber",
			hot: num(kpi?.stockAlarm) > 0,
			sub: (
				<span
					className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
					style={{ background: TONES.rose.background, color: TONES.rose.color }}
				>
					{t("dashboard.stockAlarmSub")}
				</span>
			),
		},
	];

	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] leading-[18px] text-muted-foreground">
				<span>{t("dashboard.subtitle")}</span>
				{state.login?.roles?.length ? (
					<>
						<span className="opacity-40">·</span>
						<span>{t("connection.roles", { roles: state.login.roles.join(" / ") })}</span>
					</>
				) : null}
				{updatedTime ? (
					<>
						<span className="opacity-40">·</span>
						<span>{t("dashboard.updatedAt", { time: updatedTime })}</span>
					</>
				) : null}
			</div>

			<OverviewKpiBand items={kpiItems} />

			<div className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
				<WorkordersPanel rows={workorders} total={workordersTotal} t={t} />
				<AlertsPanel alerts={alerts} t={t} onOpen={openPath} />
				<TodosPanel todos={visibleTodos} t={t} onOpen={openPath} />
				<MessagesPanel messages={messages} unreadCount={unreadCount} t={t} onOpen={openPath} />
			</div>

			<MetricsPanel kpi={kpi} t={t} />
		</div>
	);
}
