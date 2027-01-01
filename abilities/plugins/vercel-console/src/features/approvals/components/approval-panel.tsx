import { useTranslation } from "@vetta-org/plugin-sdk";
import { Button } from "@vetta-org/ui";
import { type ReactElement, useState } from "react";
import type { ConsoleDeck } from "../../../console-deck";
import type { OperationRecord, OperationStatus } from "../../../domain/operation-gate";
import { CodeLine } from "../../../shared/components/code-line";
import { StatusDot } from "../../../shared/components/status-dot";
import { formatBytes } from "../../../shared/formatters/file-size";
import { formatDateTime } from "../../../shared/formatters/local-time";
import { TONE_TEXT, type Tone } from "../../../shared/state/tone";
import { effectKey } from "../services/operation-wording";

export const STATUS_TONE: Record<OperationStatus, Tone> = {
	waiting: "warn",
	running: "busy",
	succeeded: "ok",
	failed: "danger",
	declined: "off",
	expired: "off",
};

/** One operation from request to outcome: what, where, why, and the decision. */
export function ApprovalPanel({ deck, record }: { deck: ConsoleDeck; record: OperationRecord }): ReactElement {
	const { t, locale } = useTranslation();
	const [remember, setRemember] = useState(false);
	const tone = STATUS_TONE[record.status];
	const facts: Array<[string, string | null | undefined]> = [
		[t("confirm.team"), record.team?.name],
		[t("confirm.project"), record.project.name],
		[t("confirm.version"), record.summary],
		[t(record.kind === "deploy-preview" ? "confirm.folder" : "confirm.address"), record.target],
		[
			t("confirm.upload"),
			record.upload && t("confirm.uploadSize", { files: record.upload.files, size: formatBytes(record.upload.bytes) }),
		],
		[t("confirm.domains"), record.domains.join("\n")],
		[t("approval.reason"), record.reason],
	];
	return (
		<div className="flex min-w-0 flex-col gap-2.5 text-[12.5px]">
			<div className="flex items-center gap-2">
				<StatusDot tone={tone} />
				<p className="min-w-0 flex-1 text-[13px] font-medium text-foreground">
					{t(record.actor.kind === "agent" ? "approval.byAgent" : "approval.byUser", {
						action: t(`operation.${record.kind}`),
					})}
				</p>
				<span className={`shrink-0 text-[11px] font-medium ${TONE_TEXT[tone]}`}>
					{t(`approval.status.${record.status}`)}
				</span>
			</div>
			<p
				className={`leading-relaxed ${record.impact === "production" ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}`}
			>
				{t(effectKey(record))}
			</p>
			<dl>
				{facts.map(([name, value]) =>
					value ? (
						<div key={name} className="flex gap-3 py-0.5">
							<dt className="w-16 shrink-0 text-muted-foreground">{name}</dt>
							<dd className="min-w-0 flex-1 whitespace-pre-line text-foreground/90 [overflow-wrap:anywhere]">
								{value}
							</dd>
						</div>
					) : null,
				)}
			</dl>
			{record.upload?.secrets.length ? (
				<p className={`leading-relaxed ${TONE_TEXT.warn}`}>
					{t("approval.secrets", {
						files: record.upload.secrets.slice(0, 5).join(", "),
						count: record.upload.secrets.length,
					})}
				</p>
			) : null}
			<CodeLine text={record.command} />
			{record.status === "waiting" ? (
				<div className="flex flex-wrap items-center gap-2 pt-0.5">
					<Button
						size="sm"
						variant={record.impact === "production" ? "destructive" : "primary"}
						onClick={() => deck.gate.approve(record.id, remember)}
					>
						{t("approval.approve")}
					</Button>
					<Button size="sm" variant="ghost" onClick={() => deck.gate.decline(record.id)}>
						{t("approval.decline")}
					</Button>
					{deck.gate.canRemember(record) ? (
						<label className="flex cursor-pointer select-none items-center gap-1.5 pl-1 text-[12px] text-muted-foreground">
							<input
								type="checkbox"
								className="size-3.5 accent-primary"
								checked={remember}
								onChange={(event) => setRemember(event.target.checked)}
							/>
							{t("approval.remember")}
						</label>
					) : null}
				</div>
			) : null}
			{record.status === "expired" && !record.output ? (
				<p className="text-muted-foreground">{t("approval.expired")}</p>
			) : null}
			{record.confirmed === false ? <p className={TONE_TEXT.warn}>{t("approval.unconfirmed")}</p> : null}
			{record.output && record.status !== "succeeded" ? (
				<pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-md bg-foreground/[0.05] px-2.5 py-1.5 font-mono text-[11.5px] leading-relaxed text-foreground/85 [overflow-wrap:anywhere]">
					{record.output}
				</pre>
			) : null}
			<div className="flex items-center gap-2 text-[11px] text-muted-foreground/70">
				<span className="tabular-nums">{formatDateTime(record.requestedAt, locale)}</span>
				{record.deploymentId ? (
					<Button
						size="xs"
						variant="link"
						onClick={() =>
							deck.open({ tab: "deployments", project: record.project.id, deployment: record.deploymentId! })
						}
					>
						{t("approval.openDeployment")}
					</Button>
				) : null}
			</div>
		</div>
	);
}
