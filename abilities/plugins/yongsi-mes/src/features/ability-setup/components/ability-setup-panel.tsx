import { ActionButton } from "../../../shared/components/action-button.js";
import { ConnectionStatusPill } from "../../../shared/components/connection-status-pill.js";
import { IconTile } from "../../../shared/components/icon-tile.js";
import { useMesSnapshot } from "../../../shared/hooks/use-runtime-snapshot.js";
import type { MesUiDeps } from "../../../shared/plugin-deps.js";
import { ConnectionForm } from "../../connection/components/connection-form.js";
import { ConnectionSummary } from "../../connection/components/connection-summary.js";
import { OnboardingSteps } from "../../connection/components/onboarding-steps.js";

/**
 * 插件详情页顶部的快速配置与引导（ui.slot.ability-detail）。
 * 与独立工作台共用同一份运行态：这里保存连接后，工作台与 Agent 工具立即生效。
 */
export function AbilitySetupPanel({
	deps,
	enabled,
}: {
	deps: MesUiDeps;
	enabled: boolean;
}) {
	const { t } = deps;
	const snapshot = useMesSnapshot(deps.runtime);
	const { state } = snapshot;
	const connected = state.status === "connected";

	const openWorkbench = () => deps.ui.openWorkspaceView("workbench");

	return (
		<section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="flex items-start gap-3">
					<IconTile icon="icon-[solar--plug-circle-bold]" tone="sky" size="lg" />
					<div className="min-w-0">
						<div className="flex flex-wrap items-center gap-2">
							<h2 className="text-base font-semibold text-foreground">{t("abilitySetup.title")}</h2>
							<ConnectionStatusPill status={state.status} t={t} />
						</div>
						<p className="mt-1 text-xs leading-5 text-muted-foreground">{t("abilitySetup.subtitle")}</p>
					</div>
				</div>
				<ActionButton variant="primary" onClick={openWorkbench}>
					<span className="icon-[solar--widget-2-linear]" />
					{t("abilitySetup.openWorkbench")}
				</ActionButton>
			</div>

			{!enabled ? (
				<p
					className="rounded-lg px-3 py-2 text-xs"
					style={{ border: "1px solid rgba(245, 158, 11, 0.4)", background: "rgba(245, 158, 11, 0.08)", color: "#b45309" }}
				>
					{t("abilitySetup.needsEnable")}
				</p>
			) : connected ? (
				<>
					<OnboardingSteps t={t} connected />
					<ConnectionSummary deps={deps} />
					<p className="text-[11px] leading-4 text-muted-foreground">{t("abilitySetup.nextHint")}</p>
				</>
			) : (
				<>
					<OnboardingSteps t={t} connected={false} />
					<ConnectionForm deps={deps} />
					<p className="text-[11px] leading-4 text-muted-foreground">{t("connection.howTo")}</p>
				</>
			)}
		</section>
	);
}
