import { useTranslation } from "@vetta-org/plugin-sdk";
import { Button } from "@vetta-org/ui";
import type { JSX } from "react";
import type { CanvasController, CanvasState } from "../../../runtime.ts";
import { CopyButton } from "../../../shared/components/copy-button.tsx";
import { MetricPill, SectionHeading, SettingRow } from "../../../shared/components/setting-section.tsx";
import { featureLabel } from "../../../shared/formatters/feature-label.ts";
import { briefText, describeTool } from "./capability-brief.ts";

/**
 * 能力（工具与功能开关）。
 *
 * 版式与另两页一致：分区标题在卡片外，卡片里只有行。工具按组聚合成行，右侧是「点串 + 数量」，
 * 不再是每条工具占一行的大清单——28 个工具铺开会把功能开关挤到屏幕外。
 */
export function CanvasCapabilitiesPanel({
	state,
	busy,
	controller,
}: {
	state: CanvasState;
	busy: boolean;
	controller: CanvasController;
}): JSX.Element {
	const { t } = useTranslation();
	const tools = state.tools;
	const failed = state.toolsError === "unreachable";
	const featureItems = Object.entries(state.features?.items ?? {});
	const featureOff = featureItems.filter(([, on]) => !on);
	const running = state.phase === "running";

	const groups = new Map<string, { count: number; sample: string[] }>();
	for (const tool of tools ?? []) {
		const entry = groups.get(tool.group) ?? { count: 0, sample: [] as string[] };
		entry.count += 1;
		if (entry.sample.length < 3) entry.sample.push(tool.name);
		groups.set(tool.group, entry);
	}
	const ordered = [...groups.entries()].sort((a, b) => b[1].count - a[1].count);

	return (
		<div className="flex flex-col gap-5">
			<section>
				<SectionHeading title={t("features.title")} hint={t("features.count", { enabled: featureItems.length - featureOff.length, total: featureItems.length })} />
				<div className="canvas-glass-card overflow-hidden rounded-xl">
					{state.featuresError === "pending" ? (
						<SettingRow title={t("features.loading")} />
					) : state.featuresError === "loginRequired" ? (
						<SettingRow title={t("features.loginRequired")} description={t("features.description")} />
					) : featureItems.length ? (
						featureItems.map(([key, on]) => (
							<SettingRow key={key} title={featureLabel(t, key)} description={on ? undefined : t("features.settingsHint")}>
								<MetricPill value={on ? t("status.running") : t("features.off")} tone={on ? "success" : "muted"} />
							</SettingRow>
						))
					) : (
						<SettingRow title={failed ? t("tools.unreachable") : t("features.unavailable")} description={t("features.description")} />
					)}
					<SettingRow title={t("features.settingsEntry")} description={t("features.settingsHint")}>
						<Button size="sm" variant="outline" disabled={busy || state.featuresError === "pending"} onClick={() => void controller.loadFeatures(true)}>
							{t("features.retry")}
						</Button>
						<Button
							size="sm"
							variant="primary"
							disabled={busy || !running}
							onClick={() => void controller.openCanvasPath(state.features?.settingsPath ?? "/admin/settings/features")}
						>
							{t("features.openSettings")}
						</Button>
					</SettingRow>
				</div>
			</section>

			<section>
				<SectionHeading title={t("tools.title")} status={tools && tools.length > 0 ? t("tools.count", { count: tools.length }) : t("tools.loading")} />
				<div className="canvas-glass-card overflow-hidden rounded-xl">
					{ordered.length ? (
						ordered.map(([group, entry]) => (
							<SettingRow
								key={group}
								title={t(`tools.group.${group}`)}
								description={entry.sample.length ? entry.sample.join(" · ") : undefined}
							>
								<MetricPill value={entry.count} unit={t("bridge.unitTools")} />
							</SettingRow>
						))
					) : (
						<SettingRow title={failed ? t("tools.unreachable") : t("tools.loading")} description={t("tools.description")}>
							<Button size="sm" variant="outline" disabled={busy} onClick={() => void controller.loadToolCatalog(true)}>
								{t("tools.retry")}
							</Button>
						</SettingRow>
					)}
					<SettingRow title={t("tools.copyBrief")} description={t("tools.usageHint")}>
						<CopyButton
							text={() => briefText(tools, t("tools.briefHeader"), (tool) => describeTool(tool, t))}
							label={t("tools.copyBrief")}
							copiedLabel={t("action.diagnosticsCopied")}
							failedLabel={t("action.diagnosticsFailed")}
							className="h-6 px-1.5 text-[11px]"
						/>
					</SettingRow>
				</div>
			</section>
		</div>
	);
}
