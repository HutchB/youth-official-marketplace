import { useTranslation } from "@vetta-org/plugin-sdk";
import { Button } from "@vetta-org/ui";
import type { JSX } from "react";
import type { CanvasController, CanvasState } from "../../../runtime.ts";
import { CopyButton } from "../../../shared/components/copy-button.tsx";
import { MetricPill, SectionHeading, SettingRow } from "../../../shared/components/setting-section.tsx";

/** 诊断信息的纯文本形态：一键复制后可以直接贴给人。 */
function diagnosticsText(state: CanvasState): string {
	return [
		`phase: ${state.phase}`,
		`message: ${state.messageKey ?? ""}`,
		`detail: ${state.detail ?? ""}`,
		`origin: ${state.origin ?? ""}`,
		`platform: ${state.platform ?? ""}`,
		`supported: ${(state.supportedPlatforms ?? []).join(",")}`,
		`payload: ${state.payloadVersion ?? ""}`,
		`loginRequired: ${String(state.loginRequired)}`,
		`bridge: online=${String(state.bridge.executorOnline)} models=${state.bridge.models}`,
		`tools: ${state.tools?.length ?? 0}`,
		"--- log ---",
		state.log ?? "(empty)",
	].join("\n");
}

/**
 * 诊断。
 *
 * 只放「要复制给别人的读数」与「卡住时能自救的三个动作」。版式与前两页同一套，
 * 读数用等宽胶囊，不再有指标网格与卡内标题栏。
 */
export function CanvasDiagnosticsPanel({
	state,
	busy,
	controller,
}: {
	state: CanvasState;
	busy: boolean;
	controller: CanvasController;
}): JSX.Element {
	const { t } = useTranslation();
	const failed = state.phase === "error";
	const reason = state.messageKey ? t(state.messageKey) : undefined;

	return (
		<div className="flex flex-col gap-5">
			{failed || state.featuresError === "loginRequired" ? (
				<section>
					<SectionHeading title={t("diag.actionsTitle")} status={t(`status.${state.phase}`)} />
					<div className="canvas-glass-card overflow-hidden rounded-xl">
						<SettingRow title={reason ?? t("login.title")} description={state.detail ?? t("login.description")}>
							<Button size="sm" variant="primary" disabled={busy} onClick={() => void controller.restart()}>
								{t("action.restart")}
							</Button>
						</SettingRow>
					</div>
				</section>
			) : null}

			<section>
				<SectionHeading title={t("diag.title")} hint={t("diag.description")} />
				<div className="canvas-glass-card overflow-hidden rounded-xl">
					<SettingRow title={t("diag.address")}>
						<span className="max-w-[15rem] truncate font-mono text-[11.5px] text-muted-foreground">{state.origin ?? state.baseUrl ?? "—"}</span>
						<CopyButton
							text={state.origin ?? state.baseUrl ?? ""}
							label={t("bar.copyAddress")}
							copiedLabel={t("bar.copied")}
							failedLabel={t("bar.copyFailed")}
							className="h-6 px-1.5 text-[11px]"
						/>
					</SettingRow>
					<SettingRow title={t("diag.platform")}>
						<span className="max-w-[15rem] truncate font-mono text-[11.5px] text-muted-foreground">{state.platform ?? "—"}</span>
					</SettingRow>
					<SettingRow title={t("diag.upstream")}>
						<span className="max-w-[15rem] truncate font-mono text-[11.5px] text-muted-foreground">{state.canvasVersion ?? "—"}</span>
					</SettingRow>
					<SettingRow title={t("diag.commit")}>
						<span className="font-mono text-[11.5px] text-muted-foreground">{state.canvasCommit?.slice(0, 12) ?? "—"}</span>
					</SettingRow>
					<SettingRow title={t("diag.payload")}>
						<MetricPill value={state.payloadVersion ?? "—"} tone={state.payloadVersion ? "success" : "muted"} />
					</SettingRow>
					<SettingRow title={t("diag.session")}>
						<MetricPill value={t(state.loginRequired ? "diag.sessionMissing" : "diag.sessionReady")} tone={state.loginRequired ? "warning" : "success"} />
					</SettingRow>
					<SettingRow title={t("diag.bridge")} description={t("bridge.modelCount", { count: state.bridge.models })}>
						<MetricPill value={t(state.bridge.executorOnline ? "bridge.online" : "bridge.offline")} tone={state.bridge.executorOnline ? "success" : "muted"} />
					</SettingRow>
					<SettingRow title={t("diag.tools")}>
						<MetricPill value={state.tools ? state.tools.length : "—"} tone="muted" />
					</SettingRow>
					<SettingRow title={t("diag.copyTitle")} description={state.detail ?? undefined}>
						<CopyButton
							text={() => diagnosticsText(state)}
							label={t("action.copyDiagnostics")}
							copiedLabel={t("action.diagnosticsCopied")}
							failedLabel={t("action.diagnosticsFailed")}
							className="h-6 px-1.5 text-[11px]"
						/>
					</SettingRow>
				</div>
			</section>

			<section>
				<SectionHeading title={t("diag.actionsTitle")} hint={t("diag.actionsDescription")} />
				<div className="canvas-glass-card overflow-hidden rounded-xl">
					<SettingRow title={t("action.reloadAll")}>
						<Button size="sm" variant="outline" disabled={busy} onClick={() => void controller.reloadAll()}>
							{t("action.reloadAll")}
						</Button>
					</SettingRow>
					<SettingRow title={t("action.restart")}>
						<Button size="sm" variant="outline" disabled={busy} onClick={() => void controller.restart()}>
							{t("action.restart")}
						</Button>
					</SettingRow>
					<SettingRow title={t("action.stop")}>
						<Button size="sm" variant="outline" disabled={busy} onClick={() => void controller.stop()}>
							{t("action.stop")}
						</Button>
					</SettingRow>
					<SettingRow title={t("action.clearResidue")} description={t("action.clearResidueHint")}>
						<Button size="sm" variant="outline" disabled={busy} onClick={() => void controller.clearPayloadResidue()}>
							{t("action.clearResidue")}
						</Button>
					</SettingRow>
				</div>
			</section>
		</div>
	);
}
