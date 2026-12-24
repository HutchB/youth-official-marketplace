import type { MesWorkorderProgress } from "../../../domain/mes-types.js";
import { formatNumber } from "../../../shared/formatters/format-number.js";
import { TONES } from "../../../shared/styles/palette.js";
import type { Translate } from "../../../shared/plugin-deps.js";
import { OverviewPanel } from "./overview-panel.js";

const WORKORDER_STATUS_KEY: Record<string, string> = {
	PREPARE: "overview.workorderStatus.prepare",
	CONFIRMED: "overview.workorderStatus.confirmed",
	SCHEDULED: "overview.workorderStatus.scheduled",
	PRODUCING: "overview.workorderStatus.producing",
	FINISHED: "overview.workorderStatus.finished",
	CANCELED: "overview.workorderStatus.canceled",
};

/** 生产中工单进度：进度 = 已入库 / 计划数量，需求日期按逾期/明日到期/正常三档标注。 */
export function WorkordersPanel({
	rows,
	total,
	t,
}: {
	rows: readonly MesWorkorderProgress[];
	total: number;
	t: Translate;
}) {
	return (
		<OverviewPanel
			title={t("dashboard.workordersTitle")}
			badge={
				total > 0 ? (
					<span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold tabular-nums text-muted-foreground">
						{t("dashboard.workordersActive", { count: total })}
					</span>
				) : null
			}
			caption={t("dashboard.workordersSub")}
		>
			{rows.length === 0 ? (
				<div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 pb-8 pt-4 text-center">
					<span className="icon-[solar--clipboard-list-linear] text-xl text-muted-foreground opacity-50" />
					<p className="text-[12px] text-muted-foreground">{t("dashboard.noWorkorders")}</p>
				</div>
			) : (
				<div className="flex flex-col px-2 pb-2 pt-1">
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
									<span className="font-mono text-[12px] font-semibold text-foreground">{row.workorderCode}</span>
									{row.productName ? (
										<span className="min-w-0 truncate text-[12px] text-muted-foreground">{row.productName}</span>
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
														? { color: TONES.amber.color, fontWeight: 600 }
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
		</OverviewPanel>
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
