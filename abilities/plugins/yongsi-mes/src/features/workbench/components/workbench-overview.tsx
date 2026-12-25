import { suggestWebUrl } from "../../../domain/connection-settings.js";
import { formatNumber } from "../../../shared/formatters/format-number.js";
import { LoadingSpinner } from "../../../shared/components/loading-spinner.js";
import { useMesSnapshot } from "../../../shared/hooks/use-runtime-snapshot.js";
import { TONES } from "../../../shared/styles/palette.js";
import type { MesUiDeps } from "../../../shared/plugin-deps.js";
import { AlertsPanel, type OverviewAlertItem } from "./alerts-panel.js";
import { ApprovalsPanel } from "./approvals-panel.js";
import { MessagesPanel } from "./messages-panel.js";
import { OverviewKpiBand, type OverviewKpiItem } from "./overview-kpi-band.js";
import { WorkordersPanel } from "./workorders-panel.js";

/**
 * 工作台概览：KPI 带 + 生产中工单 / 告警 / 审批待办 / 我的消息。
 * 数据全部来自 MCP 1.8.0 仍保留的查询工具（home_summary 已随报表类工具下线）。
 */
export function WorkbenchOverview({ deps }: { deps: MesUiDeps }) {
	const { t, runtime } = deps;
	const snapshot = useMesSnapshot(runtime);
	const { state, overview, overviewLoading, workorders, workordersTotal, messages, unreadCount, refreshedAt } = snapshot;

	if (overviewLoading && !overview) {
		return (
			<div className="flex min-h-[260px] flex-col items-center justify-center gap-2.5 rounded-xl border border-border bg-card text-[12px] text-muted-foreground">
				<LoadingSpinner />
				<span>{t("dashboard.loading")}</span>
			</div>
		);
	}

	const summary = overview?.workorderSummary ?? null;
	const qc = overview?.qcPending ?? { total: 0, iqc: 0, pqc: 0, oqc: 0, rqc: 0 };
	const openWorkorders = summary ? summary.confirmed + summary.scheduled + summary.producing : 0;
	const overdue = summary?.overdue ?? 0;
	const stockAlarmTotal = overview?.stockAlarmTotal ?? 0;
	const stockAlarms = overview?.stockAlarms ?? [];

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

	const updatedTime = refreshedAt
		? new Date(refreshedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
		: null;

	const alerts: OverviewAlertItem[] = [];
	if (overdue > 0) {
		alerts.push({
			key: "workorder-overdue",
			level: "HIGH",
			module: "PRO",
			title: t("dashboard.overdueAlert", { count: overdue }),
			sub: t("dashboard.overdueAlertSub"),
			path: "/mes/pro/workorder",
		});
	}
	for (const [index, alarm] of stockAlarms.entries()) {
		const name = alarm.itemName ?? alarm.itemCode ?? "—";
		alerts.push({
			key: `stock-${alarm.itemCode ?? index}`,
			level: "HIGH",
			module: "WM",
			title: t("dashboard.stockAlarmAlert", { name }),
			sub: t("dashboard.stockAlarmAlertSub", {
				current: formatNumber(alarm.currentStock ?? 0),
				min: formatNumber(alarm.minStock ?? 0),
			}),
			path: "/mes/wm/stockalarm",
		});
	}
	const stockAlarmMore = Math.max(0, stockAlarmTotal - stockAlarms.length);

	const kpiItems: OverviewKpiItem[] = [
		{
			label: t("dashboard.openWorkorders"),
			value: formatNumber(openWorkorders),
			icon: "icon-[solar--clipboard-list-linear]",
			tone: "sky",
			sub: (
				<span style={overdue > 0 ? { color: TONES.rose.color, fontWeight: 600 } : undefined}>
					{t("dashboard.openWorkordersSub", { count: overdue })}
				</span>
			),
		},
		{
			label: t("dashboard.overdue"),
			value: formatNumber(overdue),
			icon: "icon-[solar--alarm-linear]",
			tone: "rose",
			hot: overdue > 0,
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
			value: formatNumber(qc.total),
			icon: "icon-[solar--shield-check-linear]",
			tone: "emerald",
			sub: (
				<span>
					{t("dashboard.qcBreakdown", {
						iqc: qc.iqc,
						pqc: qc.pqc,
						oqc: qc.oqc,
						rqc: qc.rqc,
					})}
				</span>
			),
		},
		{
			label: t("dashboard.stockAlarm"),
			value: formatNumber(stockAlarmTotal),
			icon: "icon-[solar--bell-bing-bold]",
			tone: "amber",
			hot: stockAlarmTotal > 0,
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
				<AlertsPanel alerts={alerts} moreCount={stockAlarmMore} t={t} onOpen={openPath} />
				<ApprovalsPanel counts={overview?.approvalCounts ?? null} t={t} onOpen={openPath} />
				<MessagesPanel messages={messages} unreadCount={unreadCount} t={t} onOpen={openPath} />
			</div>
		</div>
	);
}
