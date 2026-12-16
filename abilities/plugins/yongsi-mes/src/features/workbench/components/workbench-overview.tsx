import { suggestWebUrl } from "../../../domain/connection-settings.js";
import type { MesHomeAlert, MesHomeTodo, MesMessageItem, MesWorkorderProgress } from "../../../domain/mes-types.js";
import { formatNumber } from "../../../shared/formatters/format-number.js";
import { IconTile } from "../../../shared/components/icon-tile.js";
import { useMesSnapshot } from "../../../shared/hooks/use-runtime-snapshot.js";
import { TONES, type Tone, type ToneName } from "../../../shared/styles/palette.js";
import type { Translate, MesUiDeps } from "../../../shared/plugin-deps.js";

const WORKORDER_STATUS_KEY: Record<string, string> = {
	PREPARE: "overview.workorderStatus.prepare",
	CONFIRMED: "overview.workorderStatus.confirmed",
	SCHEDULED: "overview.workorderStatus.scheduled",
	PRODUCING: "overview.workorderStatus.producing",
	FINISHED: "overview.workorderStatus.finished",
	CANCELED: "overview.workorderStatus.canceled",
};

const ALERT_MODULE_DOMAIN: Record<string, string> = {
	PRO: "production",
	WM: "warehouse",
	QC: "quality",
	DV: "equipment",
};

const TODO_ICON: Record<string, string> = {
	PURCHASE_AUDIT: "icon-[solar--cart-large-2-linear]",
	DOC_AUDIT: "icon-[solar--clipboard-list-linear]",
	FEEDBACK_AUDIT: "icon-[solar--pen-new-square-linear]",
	REPAIR_TODO: "icon-[solar--settings-linear]",
};

const LEVEL_TONE: Record<string, Tone> = { HIGH: TONES.rose, MID: TONES.amber, LOW: TONES.sky };

/** 工作台概览：核心 KPI + 生产中工单进度 + 告警 + 今日待办 + 我的消息 + 运营指标。 */
export function WorkbenchOverview({ deps }: { deps: MesUiDeps }) {
	const { t, runtime } = deps;
	const snapshot = useMesSnapshot(runtime);
	const { state, home, workorders, workordersTotal, messages } = snapshot;
	const kpi = home?.kpi;
	const todos = home?.todos ?? [];
	const alerts = home?.alerts ?? [];
	const num = (value: number | undefined): number => (typeof value === "number" ? value : 0);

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

	return (
		<div className="flex flex-col gap-3.5">
			<div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
				<KpiCard
					label={t("dashboard.openWorkorders")}
					value={formatNumber(num(kpi?.workorderOpen))}
					icon="icon-[solar--clipboard-list-linear]"
					tone="sky"
					sub={
						<span style={num(kpi?.workorderOverdue) > 0 ? { color: TONES.rose.color, fontWeight: 600 } : undefined}>
							{t("dashboard.openWorkordersSub", { count: num(kpi?.workorderOverdue) })}
						</span>
					}
				/>
				<KpiCard
					label={t("dashboard.overdue")}
					value={formatNumber(num(kpi?.workorderOverdue))}
					icon="icon-[solar--alarm-linear]"
					tone="rose"
					hot={num(kpi?.workorderOverdue) > 0}
					sub={
						<span
							className="rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold"
							style={{ background: TONES.rose.background, color: TONES.rose.color }}
						>
							{t("dashboard.overdueSub")}
						</span>
					}
				/>
				<KpiCard
					label={t("dashboard.pendingInspectTitle")}
					value={formatNumber(num(kpi?.pendingInspect))}
					icon="icon-[solar--shield-check-linear]"
					tone="emerald"
					sub={
						<span>
							{t("dashboard.qcBreakdown", {
								iqc: num(kpi?.qcIqc),
								pqc: num(kpi?.qcPqc),
								oqc: num(kpi?.qcOqc),
								rqc: num(kpi?.qcRqc),
							})}
						</span>
					}
				/>
				<KpiCard
					label={t("dashboard.stockAlarm")}
					value={formatNumber(num(kpi?.stockAlarm))}
					icon="icon-[solar--bell-bing-bold]"
					tone="amber"
					hot={num(kpi?.stockAlarm) > 0}
					sub={
						<span
							className="rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold"
							style={{ background: TONES.rose.background, color: TONES.rose.color }}
						>
							{t("dashboard.stockAlarmSub")}
						</span>
					}
				/>
			</div>

			<div className="grid gap-3.5 lg:grid-cols-3">
				<WorkordersPanel
					rows={workorders}
					total={workordersTotal}
					t={t}
				/>
				<AlertsPanel alerts={alerts} t={t} onOpen={openPath} />
			</div>

			<div className="grid gap-3.5 lg:grid-cols-3">
				<TodosPanel todos={visibleTodos} t={t} onOpen={openPath} />
				<MessagesPanel
					messages={messages}
					unreadCount={unreadCount}
					t={t}
					onOpen={openPath}
				/>
			</div>

			<section className="rounded-2xl border border-border bg-card shadow-sm">
				<div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-1 pt-3.5">
					<h2 className="text-[13px] font-semibold text-foreground">{t("dashboard.metrics")}</h2>
					<span className="text-[11.5px] text-muted-foreground">{t("dashboard.subtitle")}</span>
				</div>
				<div className="mes-metrics px-2 pb-2 pt-1">
					<MetricCell label={t("dashboard.approvalPending")} value={formatNumber(num(kpi?.approvalPending))} />
					<MetricCell label={t("dashboard.pendingIssue")} value={formatNumber(num(kpi?.pendingIssue))} />
					<MetricCell label={t("dashboard.pendingRecpt")} value={formatNumber(num(kpi?.pendingProductRecpt))} />
					<MetricCell label={t("dashboard.pendingItemRecpt")} value={formatNumber(num(kpi?.pendingItemRecpt))} />
					<MetricCell label={t("dashboard.pendingShip")} value={formatNumber(num(kpi?.pendingSales))} />
					<MetricCell
						label={t("dashboard.equipmentRunning")}
						value={
							<>
								{formatNumber(num(kpi?.machineryWorking))}
								<span className="ml-1 text-xs font-medium text-muted-foreground">
									/ {formatNumber(num(kpi?.machineryTotal))}
								</span>
							</>
						}
					/>
					<MetricCell label={t("dashboard.equipmentRepairing")} value={formatNumber(num(kpi?.machineryRepair))} />
					<MetricCell label={t("dashboard.equipmentStopped")} value={formatNumber(num(kpi?.machineryStop))} />
				</div>
			</section>
		</div>
	);
}

function KpiCard({
	label,
	value,
	sub,
	icon,
	tone,
	hot,
}: {
	label: string;
	value: string;
	sub: React.ReactNode;
	icon: string;
	tone: ToneName;
	hot?: boolean;
}) {
	return (
		<article
			className={`flex flex-col gap-3 rounded-2xl border border-border bg-card px-4 py-4 shadow-sm ${hot ? "mes-hot-card" : ""}`}
		>
			<div className="flex items-center justify-between gap-2">
				<span className="text-xs font-medium text-muted-foreground">{label}</span>
				<IconTile icon={icon} tone={tone} />
			</div>
			<div
				className="text-[30px] font-semibold leading-none tracking-tight tabular-nums text-foreground"
				style={hot ? { color: TONES.rose.color } : undefined}
			>
				{value}
			</div>
			<div className="text-[11.5px] leading-4 text-muted-foreground">{sub}</div>
		</article>
	);
}

function WorkordersPanel({
	rows,
	total,
	t,
}: {
	rows: readonly MesWorkorderProgress[];
	total: number;
	t: Translate;
}) {
	return (
		<section className="rounded-2xl border border-border bg-card shadow-sm lg:col-span-2">
			<div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
				<div className="flex flex-wrap items-center gap-2">
					<h2 className="text-[13px] font-semibold text-foreground">{t("dashboard.workordersTitle")}</h2>
					{total > 0 ? (
						<span className="rounded-full bg-muted px-2 py-0.5 text-[10.5px] font-medium tabular-nums text-muted-foreground">
							{t("dashboard.workordersActive", { count: total })}
						</span>
					) : null}
				</div>
				<span className="text-[11.5px] text-muted-foreground">{t("dashboard.workordersSub")}</span>
			</div>
			{rows.length === 0 ? (
				<p className="px-4 py-8 text-center text-xs text-muted-foreground">{t("dashboard.noWorkorders")}</p>
			) : (
				<div className="flex flex-col px-2 pb-2 pt-1.5">
					{rows.slice(0, 4).map((row, index) => {
						const totalQty = row.quantity ?? 0;
						const receivedQty = row.quantityReceipted ?? row.quantityProduced ?? 0;
						const percent = totalQty > 0 ? Math.min(100, Math.round((receivedQty / totalQty) * 100)) : 0;
						const due = dueInfo(row.requestDate, t);
						const overdue = due?.tone === "overdue";
						const statusKey = row.status ? WORKORDER_STATUS_KEY[row.status] : undefined;
						const statusLabel = statusKey ? t(statusKey) : (row.status ?? "—");
						const activeStatus = row.status === "PRODUCING" || row.status === "SCHEDULED";
						return (
							<div
								key={row.workorderId ?? row.workorderCode}
								className={`px-2.5 py-2.5 ${index > 0 ? "border-t border-border" : ""}`}
							>
								<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
									<span className="font-mono text-xs font-semibold text-foreground">{row.workorderCode}</span>
									{row.productName ? (
										<span className="min-w-0 truncate text-xs text-muted-foreground">{row.productName}</span>
									) : null}
									<span
										className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${activeStatus ? "" : "bg-muted text-muted-foreground"}`}
										style={activeStatus ? { background: TONES.sky.background, color: TONES.sky.color } : undefined}
									>
										{statusLabel}
									</span>
									{due ? (
										<span
											className="ml-auto shrink-0 text-[11px] tabular-nums"
											style={
												overdue
													? { color: TONES.rose.color, fontWeight: 600 }
													: due.tone === "warn"
														? { color: TONES.amber.color, fontWeight: 550 }
														: { color: "var(--muted-foreground)" }
											}
										>
											{due.text}
										</span>
									) : null}
								</div>
								<div className="mt-2 flex items-center gap-2.5">
									<div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
										<div
											className="h-full rounded-full"
											style={{ width: `${percent}%`, background: overdue ? TONES.rose.color : "var(--primary)" }}
										/>
									</div>
									<span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
										{t("overview.receivedQty", {
											done: formatNumber(receivedQty),
											total: formatNumber(totalQty),
										})}
									</span>
									<span className="w-8 shrink-0 text-right text-[11px] font-semibold tabular-nums text-foreground">
										{percent}%
									</span>
								</div>
							</div>
						);
					})}
				</div>
			)}
		</section>
	);
}

function AlertsPanel({
	alerts,
	t,
	onOpen,
}: {
	alerts: readonly MesHomeAlert[];
	t: Translate;
	onOpen: (path?: string) => Promise<void>;
}) {
	const shown = alerts.slice(0, 5);
	return (
		<section className="rounded-2xl border border-border bg-card shadow-sm">
			<div className="flex items-center justify-between gap-2 px-4 pt-4">
				<h2 className="text-[13px] font-semibold text-foreground">{t("dashboard.alerts")}</h2>
				{alerts.length > 0 ? (
					<span
						className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
						style={{ background: TONES.rose.background, color: TONES.rose.color }}
					>
						{t("dashboard.alertsCount", { count: alerts.length })}
					</span>
				) : null}
			</div>
			{shown.length === 0 ? (
				<p className="px-4 py-8 text-center text-xs text-muted-foreground">{t("dashboard.noAlerts")}</p>
			) : (
				<div className="flex flex-col px-2 pb-2 pt-1.5">
					{shown.map((alert, index) => {
						const level = (alert.level ?? "LOW").toUpperCase();
						const tone = LEVEL_TONE[level] ?? TONES.slate;
						const domain = alert.module ? ALERT_MODULE_DOMAIN[alert.module] : undefined;
						const moduleLabel = domain ? t(`domains.${domain}`) : alert.module;
						return (
							<button
								key={`${alert.type ?? "alert"}-${index}`}
								type="button"
								onClick={() => void onOpen(alert.path)}
								className={`flex w-full items-start gap-2.5 rounded-[10px] px-2.5 py-2.5 text-left transition-colors hover:bg-muted ${index > 0 ? "border-t border-border" : ""}`}
							>
								<span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: tone.color }} />
								<div className="min-w-0 flex-1">
									<div className="truncate text-xs font-medium text-foreground">{alert.text ?? alert.type ?? "—"}</div>
									{alert.sub ? (
										<div className="mt-0.5 truncate text-[11px] text-muted-foreground">{alert.sub}</div>
									) : null}
								</div>
								{moduleLabel ? (
									<span
										className="mt-px shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
										style={{ background: tone.background, color: tone.color }}
									>
										{moduleLabel}
									</span>
								) : null}
							</button>
						);
					})}
				</div>
			)}
		</section>
	);
}

function TodosPanel({
	todos,
	t,
	onOpen,
}: {
	todos: readonly MesHomeTodo[];
	t: Translate;
	onOpen: (path?: string) => Promise<void>;
}) {
	return (
		<section className="rounded-2xl border border-border bg-card shadow-sm lg:col-span-2">
			<div className="flex items-center justify-between gap-2 px-4 pt-4">
				<h2 className="text-[13px] font-semibold text-foreground">{t("dashboard.todos")}</h2>
				<span className="text-[11.5px] text-muted-foreground">{t("dashboard.todosSub")}</span>
			</div>
			{todos.length === 0 ? (
				<p className="px-4 py-8 text-center text-xs text-muted-foreground">{t("dashboard.todosEmpty")}</p>
			) : (
				<div className="grid grid-cols-1 gap-0.5 px-2 pb-2 pt-1.5 md:grid-cols-2">
					{todos.map((todo, index) => (
						<button
							key={`${todo.type ?? "todo"}-${index}`}
							type="button"
							onClick={() => void onOpen(todo.path)}
							className="flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2.5 text-left transition-colors hover:bg-muted"
						>
							<span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
								<span className={`${TODO_ICON[todo.type ?? ""] ?? "icon-[solar--clipboard-check-linear]"} text-sm`} />
							</span>
							<span className="shrink-0 text-xs font-medium text-foreground">{todo.title}</span>
							{todo.extra ? (
								<span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">{todo.extra}</span>
							) : (
								<span className="flex-1" />
							)}
							{typeof todo.count === "number" && todo.count > 0 ? (
								<span className="shrink-0 rounded-full bg-accent px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums text-accent-foreground">
									{todo.count}
								</span>
							) : null}
						</button>
					))}
				</div>
			)}
		</section>
	);
}

function MessagesPanel({
	messages,
	unreadCount,
	t,
	onOpen,
}: {
	messages: readonly MesMessageItem[];
	unreadCount: number;
	t: Translate;
	onOpen: (path?: string) => Promise<void>;
}) {
	const shown = messages.slice(0, 4);
	return (
		<section className="rounded-2xl border border-border bg-card shadow-sm">
			<div className="flex items-center justify-between gap-2 px-4 pt-4">
				<div className="flex flex-wrap items-center gap-2">
					<h2 className="text-[13px] font-semibold text-foreground">{t("dashboard.messages")}</h2>
					{unreadCount > 0 ? (
						<span className="rounded-full bg-accent px-2 py-0.5 text-[10.5px] font-semibold tabular-nums text-accent-foreground">
							{t("dashboard.unreadCount", { count: unreadCount })}
						</span>
					) : null}
				</div>
				<button
					type="button"
					onClick={() => void onOpen("/my-message")}
					className="text-[11.5px] font-medium text-primary"
				>
					{t("dashboard.viewAll")}
				</button>
			</div>
			{shown.length === 0 ? (
				<p className="px-4 py-8 text-center text-xs text-muted-foreground">{t("dashboard.noMessages")}</p>
			) : (
				<div className="flex flex-col px-2 pb-2 pt-1.5">
					{shown.map((message, index) => {
						const unread = message.status === "UNREAD";
						const meta = [message.senderNick, message.processTime].filter(Boolean).join(" · ");
						const content = previewText(message.messageContent);
						return (
							<button
								key={`${message.messageId ?? "message"}-${index}`}
								type="button"
								onClick={() => void onOpen(message.jumpUrl)}
								className={`flex w-full items-start gap-2 rounded-[10px] px-2.5 py-2.5 text-left transition-colors hover:bg-muted ${index > 0 ? "border-t border-border" : ""}`}
							>
								<span
									className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
									style={{ background: unread ? "var(--primary)" : "transparent" }}
								/>
								<div className="min-w-0 flex-1">
									<div
										className={`truncate text-xs ${unread ? "font-semibold text-foreground" : "font-medium text-muted-foreground"}`}
									>
										{message.messageTitle || message.messageContent || "—"}
									</div>
									{meta ? <div className="mt-0.5 text-[10.5px] text-muted-foreground">{meta}</div> : null}
									{content && content !== message.messageTitle ? (
										<div className="mt-1 truncate text-[11.5px] text-muted-foreground">{content}</div>
									) : null}
								</div>
							</button>
						);
					})}
				</div>
			)}
		</section>
	);
}

function MetricCell({ label, value }: { label: string; value: React.ReactNode }) {
	return (
		<div className="mes-metric">
			<div className="truncate text-[11px] text-muted-foreground">{label}</div>
			<div className="mt-1 text-lg font-semibold tracking-tight tabular-nums text-foreground">{value}</div>
		</div>
	);
}

function dueInfo(
	raw: string | number | undefined,
	t: Translate,
): { text: string; tone: "normal" | "warn" | "overdue" } | null {
	const due = parseDateOnly(raw);
	if (!due) return null;
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	const diffDays = Math.round((due.getTime() - today.getTime()) / 86_400_000);
	const date = `${String(due.getMonth() + 1).padStart(2, "0")}-${String(due.getDate()).padStart(2, "0")}`;
	if (diffDays < 0) return { text: t("overview.dueOverdue", { date, days: -diffDays }), tone: "overdue" };
	if (diffDays === 1) return { text: t("overview.dueSoon", { date }), tone: "warn" };
	return { text: t("overview.dueDate", { date }), tone: "normal" };
}

function parseDateOnly(raw: string | number | undefined): Date | null {
	if (typeof raw === "number" && Number.isFinite(raw)) {
		const date = new Date(raw);
		if (Number.isNaN(date.getTime())) return null;
		date.setHours(0, 0, 0, 0);
		return date;
	}
	if (typeof raw !== "string") return null;
	const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw.trim());
	if (!match) return null;
	return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function previewText(raw?: string): string {
	if (!raw) return "";
	return raw
		.replace(/<[^>]*>/g, " ")
		.replace(/&nbsp;/gi, " ")
		.replace(/\s+/g, " ")
		.trim();
}
