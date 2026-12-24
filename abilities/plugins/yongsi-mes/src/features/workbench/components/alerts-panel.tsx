import type { MesHomeAlert } from "../../../domain/mes-types.js";
import { TONES, type Tone } from "../../../shared/styles/palette.js";
import type { Translate } from "../../../shared/plugin-deps.js";
import { OverviewPanel } from "./overview-panel.js";

const ALERT_MODULE_DOMAIN: Record<string, string> = {
	PRO: "production",
	WM: "warehouse",
	QC: "quality",
	DV: "equipment",
};

const LEVEL_TONE: Record<string, Tone> = { HIGH: TONES.rose, MID: TONES.amber, LOW: TONES.sky };

/** 告警提示：按等级着色，点击跳转涌思&城资MES 对应页面。 */
export function AlertsPanel({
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
		<OverviewPanel
			title={t("dashboard.alerts")}
			badge={
				alerts.length > 0 ? (
					<span
						className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
						style={{ background: TONES.rose.background, color: TONES.rose.color }}
					>
						{t("dashboard.alertsCount", { count: alerts.length })}
					</span>
				) : null
			}
		>
			{shown.length === 0 ? (
				<div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 pb-8 pt-4 text-center">
					<span className="icon-[solar--shield-check-linear] text-xl text-muted-foreground opacity-50" />
					<p className="text-[12px] text-muted-foreground">{t("dashboard.noAlerts")}</p>
				</div>
			) : (
				<div className="flex flex-1 flex-col px-2 pb-2 pt-1">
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
								className={`flex w-full items-start gap-2.5 px-2.5 py-2.5 text-left transition-colors hover:bg-muted ${
									index > 0 ? "border-t border-border" : ""
								}`}
							>
								<span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: tone.color }} />
								<div className="min-w-0 flex-1">
									<div className="truncate text-[12px] leading-[18px] font-semibold text-foreground">
										{alert.text ?? alert.type ?? "—"}
									</div>
									{alert.sub ? (
										<div className="mt-0.5 truncate text-[11px] leading-4 text-muted-foreground">{alert.sub}</div>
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
					{alerts.length > shown.length ? (
						<div className="border-t border-border px-2.5 py-2 text-[11px] text-muted-foreground">
							{t("dashboard.alertsMore", { count: alerts.length - shown.length })}
						</div>
					) : null}
				</div>
			)}
		</OverviewPanel>
	);
}
