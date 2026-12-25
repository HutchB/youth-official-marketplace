import type { JSX } from "react";
import { useTranslation } from "@vetta-org/plugin-sdk";
import { cn } from "@vetta-org/ui";
import type { PluginToolCallSlotToolCall } from "@vetta-org/plugin-sdk";
import type { CanvasActionEntry, CanvasActionStatus } from "../../../domain/canvas-action-ledger.ts";
import { canvasToolIdentity } from "../../../domain/canvas-tool-kinds.ts";
import { StatusPill, type PillTone } from "../../../shared/components/status-pill.tsx";
import { nodeTypeTint } from "../canvas-node-visuals.ts";
import { toolLabel } from "../../../shared/formatters/tool-label.ts";

/**
 * 非锚点的画布调用：单行动作行。
 *
 * 为什么不做成小卡片：一轮里常常连续十几次调用，卡片会让回复变成一堵墙。
 * 行只回答「这次做了什么、成没成」，汇总留给锚点卡。整行可点，点击打开画布。
 */

const STATUS_TONE: Record<CanvasActionStatus, PillTone> = {
	pending: "warning",
	success: "success",
	error: "danger",
	cancelled: "muted",
};

const STATUS_LABEL: Record<CanvasActionStatus, string> = {
	pending: "card.status.pending",
	success: "card.status.success",
	error: "card.status.error",
	cancelled: "card.status.cancelled",
};

export function actionTarget(entry: CanvasActionEntry | undefined): string | undefined {
	if (!entry) return undefined;
	if (entry.title) return entry.title;
	if (entry.nodeId) return entry.nodeId.slice(0, 8);
	return undefined;
}

export function CanvasActionRow({
	toolCall,
	entry,
	onOpenCanvas,
}: {
	toolCall: PluginToolCallSlotToolCall;
	entry?: CanvasActionEntry;
	onOpenCanvas(): void;
}): JSX.Element {
	const { t } = useTranslation();
	// 账本里没有条目（旧宿主/账本刚切会话）时，toolName 还带着 `mcp__<server>__` 前缀；
	// 不剥掉会显示成 card.tool.mcp__open-ai-canvas__add_node 的兜底原文。
	const bareTool = entry?.tool ?? canvasToolIdentity(toolCall.toolName)?.tool ?? toolCall.toolName;
	const label = toolLabel(t, bareTool);
	const target = actionTarget(entry);
	const status = (entry?.status ?? toolCall.status) as CanvasActionStatus;

	return (
		<button
			type="button"
			onClick={onOpenCanvas}
			title={entry?.error ?? t("report.action.open")}
			className={cn(
				"my-0.5 flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-[12px] leading-5",
				"hover:bg-muted/60",
			)}
		>
			<span
				aria-hidden
				className="size-1.5 shrink-0 rounded-full"
				style={{ backgroundColor: nodeTypeTint(entry?.nodeType) }}
			/>
			<span className="shrink-0 font-medium">{label}</span>
			{target ? <span className="min-w-0 truncate text-muted-foreground">{target}</span> : null}
			<span className="ml-auto flex shrink-0 items-center gap-1.5">
				{status === "error" && entry?.error ? (
					<span className="max-w-40 truncate text-rose-600 dark:text-rose-400">{entry.error}</span>
				) : null}
				<StatusPill tone={STATUS_TONE[status]}>{t(STATUS_LABEL[status])}</StatusPill>
			</span>
		</button>
	);
}
