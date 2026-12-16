import { useState } from "react";
import type { CardDescriptor } from "@vetta-org/plugin-sdk";
import { extractRows } from "../../../domain/tool-catalog.js";
import type { MesToolOutcome } from "../../../domain/tool-results.js";
import { ActionButton } from "../../../shared/components/action-button.js";
import { LoadingSpinner } from "../../../shared/components/loading-spinner.js";
import type { MesUiDeps } from "../../../shared/plugin-deps.js";

interface ResultCardPayload {
	resultId?: string;
	rowCount?: number;
	message?: string;
	ok?: boolean;
}

/** 消息下方的 MES 结果卡：卡片只拿到结果 id，内容从运行时缓存按需取。 */
export function MesResultCard({
	descriptor,
	pending,
	deps,
}: {
	descriptor: CardDescriptor;
	pending: boolean;
	deps: MesUiDeps;
}) {
	const { runtime, t } = deps;
	const payload = (descriptor.payload ?? {}) as ResultCardPayload;
	const outcome = payload.resultId ? runtime.results.get(payload.resultId) : undefined;
	const [open, setOpen] = useState(false);

	if (pending) {
		return (
			<div className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-xs text-muted-foreground">
				<LoadingSpinner />
				{t("cards.pending")}
			</div>
		);
	}
	if (!outcome) return null;
	const rows = extractRows(outcome.data);
	const writeBadge = outcome.action === "write";
	return (
		<div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 text-xs">
			<div className="flex flex-wrap items-center gap-2">
				<span className="h-2 w-2 rounded-full" style={{ background: outcome.ok ? "#10b981" : outcome.message ? "#f59e0b" : "#f43f5e" }} />
				<span className="font-mono text-[11px] font-medium text-foreground">{outcome.tool}</span>
				<span
					className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
					style={writeBadge ? { background: "rgba(245, 158, 11, 0.14)", color: "#b45309" } : { background: "rgba(14, 165, 233, 0.12)", color: "#0369a1" }}
				>
					{writeBadge ? t("cards.badgeWrite") : t("cards.badgeQuery")}
				</span>
				{rows ? <span className="text-[11px] text-muted-foreground">{t("cards.rows", { count: rows.length })}</span> : null}
				{!outcome.ok ? (
					<span className="text-[11px] font-medium" style={{ color: "#dc2626" }}>
						{t("cards.error")}
					</span>
				) : null}
				<ActionButton size="sm" variant="ghost" className="ml-auto shrink-0" onClick={() => deps.ui.openWorkspaceView("workbench")}>
					<span className="icon-[solar--widget-2-linear]" />
					{t("cards.open")}
				</ActionButton>
			</div>
			{outcome.message ? <p className="leading-5 text-muted-foreground">{outcome.message}</p> : null}
			{outcome.next ? <p className="leading-5 text-muted-foreground">→ {outcome.next}</p> : null}
			<OutcomePreview outcome={outcome} open={open} onToggle={() => setOpen((value) => !value)} t={t} />
		</div>
	);
}

function OutcomePreview({
	outcome,
	open,
	onToggle,
	t,
}: {
	outcome: MesToolOutcome;
	open: boolean;
	onToggle: () => void;
	t: MesUiDeps["t"];
}) {
	const text = formatOutcomeJson(outcome);
	if (!text) return null;
	return (
		<div>
			<button type="button" className="text-[11px] text-muted-foreground" onClick={onToggle}>
				{t("cards.preview")} {open ? "▲" : "▼"}
			</button>
			{open ? (
				<pre className="mes-scroll mt-1 max-h-64 overflow-auto rounded-lg bg-muted p-2 text-[10px] leading-4 text-foreground">{text}</pre>
			) : null}
		</div>
	);
}

function formatOutcomeJson(outcome: MesToolOutcome): string | null {
	const text = typeof outcome.data === "string" ? outcome.data : JSON.stringify(outcome.data, null, 2);
	return text && text !== "null" ? text : null;
}
