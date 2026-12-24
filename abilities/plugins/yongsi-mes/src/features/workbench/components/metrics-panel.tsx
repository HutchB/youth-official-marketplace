import type { ReactNode } from "react";
import type { MesHomeKpi } from "../../../domain/mes-types.js";
import { formatNumber } from "../../../shared/formatters/format-number.js";
import type { Translate } from "../../../shared/plugin-deps.js";
import { OverviewPanel } from "./overview-panel.js";

/** 运营指标：与涌思&城资MES 首页同口径的 8 项次级指标。 */
export function MetricsPanel({ kpi, t }: { kpi: MesHomeKpi | undefined; t: Translate }) {
	const num = (value: number | undefined): number => (typeof value === "number" ? value : 0);
	return (
		<OverviewPanel title={t("dashboard.metrics")} caption={t("dashboard.subtitle")}>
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
							<span className="ml-1 text-[12px] text-muted-foreground">/ {formatNumber(num(kpi?.machineryTotal))}</span>
						</>
					}
				/>
				<MetricCell label={t("dashboard.equipmentRepairing")} value={formatNumber(num(kpi?.machineryRepair))} />
				<MetricCell label={t("dashboard.equipmentStopped")} value={formatNumber(num(kpi?.machineryStop))} />
			</div>
		</OverviewPanel>
	);
}

function MetricCell({ label, value }: { label: string; value: React.ReactNode }) {
	return (
		<div className="mes-metric">
			<div className="truncate text-[11px] text-muted-foreground">{label}</div>
			<div className="mt-1 text-[17px] font-semibold leading-6 tracking-tight tabular-nums text-foreground">{value}</div>
		</div>
	);
}
