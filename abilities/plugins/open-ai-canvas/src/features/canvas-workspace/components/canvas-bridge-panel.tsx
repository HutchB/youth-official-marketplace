import { useTranslation } from "@vetta-org/plugin-sdk";
import { Button } from "@vetta-org/ui";
import type { JSX } from "react";
import type { CanvasController, CanvasState } from "../../../runtime.ts";
import { InfoTip, MetricPill, SectionHeading, SettingRow } from "../../../shared/components/setting-section.tsx";
import { HostModelPicker } from "./host-model-picker.tsx";

/**
 * 模型桥：两个方向、三类模型的完整矩阵。
 *
 * 版式与概览一致：分区标题在卡片外，卡片里只有行。同步结果固定占一行高度，更新时只换文字，
 * 不会把页面上下顶来顶去。
 */
export function CanvasBridgePanel({
	state,
	busy,
	controller,
}: {
	state: CanvasState;
	busy: boolean;
	controller: CanvasController;
}): JSX.Element {
	const { t } = useTranslation();
	const { bridge } = state;
	const running = state.phase === "running";
	const counts = bridge.counts;
	const projection = bridge.projection;
	const imageProjection = bridge.imageProjection;
	const videoProjection = bridge.videoProjection;
	const registered = bridge.mediaRegistered;
	const hostVerified = bridge.hostVerified;
	const textHostRegistered = bridge.textHostRegistered;
	const textHostAvailable = bridge.textHostAvailable;
	const canAct = !busy && running && !bridge.busy;
	const hasAnyRegistered =
		(registered ?? 0) > 0 || (textHostRegistered ?? 0) > 0 || hostVerified === true;

	const syncText = bridge.noticeKey
		? t(bridge.noticeKey)
		: bridge.detail
			? bridge.detail
			: t("bridge.status.idle");

	return (
		<div className="flex flex-col gap-5">
			{/* 固定高度状态条：更新时只替换文字，不改变页面高度。 */}
			<div
				className="flex h-8 min-w-0 items-center gap-2 rounded-lg bg-muted/50 px-3 text-[11.5px] text-muted-foreground"
			>
				<span className="shrink-0 font-medium text-foreground">{t("bridge.status.label")}</span>
				<span className="min-w-0 flex-1 truncate">{syncText}</span>
				{bridge.detail ? <InfoTip text={bridge.detail} label={t("bridge.status.label")} /> : null}
				{bridge.busy ? <span className="shrink-0">{t("bridge.notice.running")}</span> : null}
			</div>

			<section>
				<SectionHeading title={t("bridge.matrix.hostToCanvas")} hint={t("bridge.projectionScope")} />
				<div className="canvas-glass-card overflow-hidden rounded-xl">
					<SettingRow title={t("bridge.kind.text")} description={t("bridge.matrix.hostTextHint")}>
						<MetricPill
							value={`${projection?.usable ?? 0} / ${projection?.requested ?? 0}`}
							tone={projection && projection.usable > 0 ? "success" : "muted"}
						/>
						{bridge.textError ? <MetricPill value={bridge.textError} tone="danger" /> : null}
					</SettingRow>
					<SettingRow
						title={t("bridge.kind.image")}
						description={
							imageProjection
								? t("bridge.matrix.breakdown", {
										usable: imageProjection.usable,
										requested: imageProjection.requested,
										blocked: imageProjection.blocked,
										missing: imageProjection.missing,
									})
								: t("bridge.matrix.hostImageHint")
						}
					>
						{/* 没跑过同步时显示「—」：0/0 会被读成"宿主没有图片模型"，那是另一回事。 */}
						<MetricPill
							value={
								imageProjection
									? `${imageProjection.usable} / ${imageProjection.requested}`
									: "—"
							}
							tone={imageProjection && imageProjection.usable > 0 ? "success" : "muted"}
						/>
						{bridge.imageError ? <MetricPill value={bridge.imageError} tone="danger" /> : null}
					</SettingRow>
					<SettingRow
						title={t("bridge.kind.video")}
						description={
							videoProjection
								? t("bridge.matrix.breakdown", {
										usable: videoProjection.usable,
										requested: videoProjection.requested,
										blocked: videoProjection.blocked,
										missing: videoProjection.missing,
									})
								: t("bridge.matrix.hostVideoHint")
						}
					>
						<MetricPill
							value={
								videoProjection
									? `${videoProjection.usable} / ${videoProjection.requested}`
									: "—"
							}
							tone={videoProjection && videoProjection.usable > 0 ? "success" : "muted"}
						/>
						{bridge.videoError ? <MetricPill value={bridge.videoError} tone="danger" /> : null}
					</SettingRow>
				</div>
			</section>

			<HostModelPicker state={state} busy={busy} controller={controller} />

			<section>
				<SectionHeading
					title={t("bridge.matrix.canvasToHost")}
					status={bridge.executorOnline ? t("bridge.online") : t("bridge.offline")}
				/>
				<div className="canvas-glass-card overflow-hidden rounded-xl">
					<SettingRow
						title={t("bridge.kind.text")}
						description={
							bridge.textHostError
								? bridge.textHostError
								: t("bridge.matrix.canvasTextHint", {
										registered: textHostRegistered ?? 0,
										available: textHostAvailable ?? counts?.text ?? 0,
									})
						}
					>
						<MetricPill
							value={`${textHostRegistered ?? 0} / ${textHostAvailable ?? counts?.text ?? 0}`}
							tone={(textHostRegistered ?? 0) > 0 ? "success" : "muted"}
						/>
					</SettingRow>
					<SettingRow title={t("bridge.kind.image")} description={t("bridge.matrix.canvasMediaHint")}>
						<MetricPill
							value={`${counts?.image ?? 0}`}
							tone={(counts?.image ?? 0) > 0 ? "success" : "muted"}
						/>
						{registered !== undefined ? (
							<MetricPill
								value={hostVerified === true ? t("bridge.mediaRow.verified") : t("bridge.mediaRow.unverified")}
								tone={hostVerified === true ? "success" : "warning"}
							/>
						) : null}
					</SettingRow>
					<SettingRow title={t("bridge.kind.video")} description={t("bridge.matrix.canvasMediaHint")}>
						<MetricPill
							value={`${counts?.video ?? 0}`}
							tone={(counts?.video ?? 0) > 0 ? "success" : "muted"}
						/>
					</SettingRow>
					<SettingRow title={t("bridge.matrix.canvasAction")} description={t("bridge.mediaRow.connectHint")}>
						<Button
							size="sm"
							variant="primary"
							disabled={!canAct}
							onClick={() => void controller.connectCanvasMediaToHost()}
						>
							{hasAnyRegistered ? t("bridge.mediaRow.reconnect") : t("bridge.mediaRow.doConnect")}
						</Button>
						{hasAnyRegistered ? (
							<Button size="sm" variant="ghost" disabled={busy} onClick={() => void controller.disconnectCanvasMediaFromHost()}>
								{t("bridge.disconnectMedia")}
							</Button>
						) : null}
					</SettingRow>
				</div>
			</section>

			{!running ? <p className="m-0 px-0.5 text-[11px] text-muted-foreground">{t("models.needsRunning")}</p> : null}
		</div>
	);
}
