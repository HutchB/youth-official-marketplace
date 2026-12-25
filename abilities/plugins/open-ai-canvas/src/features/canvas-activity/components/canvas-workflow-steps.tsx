import type { JSX } from "react";
import { useTranslation } from "@vetta-org/plugin-sdk";
import type { WorkStep } from "../../../domain/canvas-work-report.ts";
import { nodeTypeTint } from "../canvas-node-visuals.ts";
import { toolLabel } from "../../../shared/formatters/tool-label.ts";

/**
 * 工作流步骤流。
 *
 * 汇报的主体不是计数，而是「这些动作按什么顺序发生、现在停在哪一步」。所以每一步都画出来，
 * 用一条竖线连起来：状态点、步号、工具、目标、错误原文。进行中的那一步是唯一带脉冲的，
 * 用户一眼能看出还在跑还是已经收工。
 *
 * 只负责显示，不裁剪数据：折叠多少由调用方决定，避免这里和卡片各有一套阈值。
 */
const STATUS_DOT: Record<WorkStep["status"], string> = {
	pending: "bg-amber-500",
	success: "bg-emerald-500",
	error: "bg-rose-500",
	cancelled: "bg-muted-foreground",
};

const STATUS_TEXT: Record<WorkStep["status"], string> = {
	pending: "report.step.running",
	success: "report.step.done",
	error: "report.step.failed",
	cancelled: "report.step.cancelled",
};

export function WorkflowSteps({
	steps,
	actionable,
	onFocus,
}: {
	steps: readonly WorkStep[];
	/** 有 nodeId 的步骤才给「定位」，没有就没得定位。 */
	actionable: boolean;
	onFocus(step: WorkStep): void;
}): JSX.Element {
	const { t } = useTranslation();

	return (
		<ol className="mt-2 space-y-0">
			{steps.map((step, position) => {
				const last = position === steps.length - 1;
				const target = step.title ?? step.nodeId?.slice(0, 8);
				return (
					<li key={step.key} className="relative flex gap-2 pl-0">
						{/* 连接线画在点的下方，最后一步不画，避免尾部悬空。 */}
						<span className="relative flex w-3 shrink-0 flex-col items-center">
							<span
								aria-hidden
								className={`mt-1.5 size-2 shrink-0 rounded-full ${STATUS_DOT[step.status]} ${
									step.status === "pending" ? "canvas-step-pulse" : ""
								}`}
							/>
							{last ? null : <span aria-hidden className="w-px flex-1 bg-border/70" />}
						</span>

						<div className={`flex min-w-0 flex-1 items-center gap-1.5 ${last ? "" : "pb-1.5"}`}>
							<span className="w-4 shrink-0 text-right text-[10px] tabular-nums text-muted-foreground">
								{step.index}
							</span>
							<span
								aria-hidden
								className="h-3 w-0.5 shrink-0 rounded-full"
								style={{ backgroundColor: nodeTypeTint(step.nodeType) }}
							/>
							<span className="shrink-0 font-medium">{toolLabel(t, step.tool)}</span>
							{target ? <span className="min-w-0 truncate text-muted-foreground">{target}</span> : null}

							<span className="ml-auto flex shrink-0 items-center gap-1.5">
								{step.error ? (
									<span className="max-w-36 truncate text-[11px] text-rose-600 dark:text-rose-400">
										{step.error}
									</span>
								) : null}
								<span className="text-[10px] text-muted-foreground">{t(STATUS_TEXT[step.status])}</span>
								{actionable && step.nodeId ? (
									<button
										type="button"
										onClick={() => onFocus(step)}
										className="rounded px-1 text-[11px] text-primary hover:bg-primary/10"
									>
										{t("report.action.focus")}
									</button>
								) : null}
							</span>
						</div>
					</li>
				);
			})}
		</ol>
	);
}
