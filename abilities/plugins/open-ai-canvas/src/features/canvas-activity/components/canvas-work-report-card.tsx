import { useEffect, useState, type JSX } from "react";
import { useTranslation } from "@vetta-org/plugin-sdk";
import { cn } from "@vetta-org/ui";
import type { WorkReport, WorkStep } from "../../../domain/canvas-work-report.ts";
import { StatusPill } from "../../../shared/components/status-pill.tsx";
import { writeClipboard } from "../../canvas-workspace/services/clipboard.ts";
import { formatWorkReportMarkdown } from "../work-report-markdown.ts";
import { WorkflowSteps } from "./canvas-workflow-steps.tsx";

/**
 * 本轮工作汇报（ 二 + 七）。
 *
 * 形态是**工作流**而不是静态摘要：步骤流按发生顺序铺开，进行中的那一步带脉冲，
 * 出错的那一步就地给出原文。顶部四格读数只做摘要，回答「改了多少」；步骤流回答
 * 「做到哪一步、还差什么」。两者都不编：没有的数据就不画。
 */
export interface CanvasWorkReportActions {
	openCanvas(): void;
	/** 返回在收指令的画布页面数；null 表示请求没发出去（服务没起）。 */
	focusNode(input: { canvasId?: string; nodeId?: string; label?: string }): Promise<number | null>;
}

/** 折叠阈值：超过就只留最近 8 步，并明确写出被折叠了几步。 */
const VISIBLE_STEPS = 8;

export function CanvasWorkReportCard({
	report,
	actions,
}: {
	report: WorkReport;
	actions: CanvasWorkReportActions;
}): JSX.Element {
	const { t } = useTranslation();
	const [notice, setNotice] = useState<string | null>(null);
	const [copied, setCopied] = useState(false);

	useEffect(() => {
		if (!copied) return;
		const timer = setTimeout(() => setCopied(false), 1600);
		return () => clearTimeout(timer);
	}, [copied]);

	const taskCount = report.tasks.running + report.tasks.done + report.tasks.failed;
	const hidden = Math.max(0, report.steps.length - VISIBLE_STEPS);
	const visibleSteps = hidden > 0 ? report.steps.slice(-VISIBLE_STEPS) : report.steps;

	const metrics = [
		{ key: "actions", label: t("report.metric.actions"), value: report.actions },
		{ key: "nodes", label: t("report.metric.nodes"), value: report.nodes },
		{ key: "observes", label: t("report.metric.observes"), value: report.observes },
		{
			key: "failed",
			label: t("report.metric.failed"),
			value: report.failed,
			tone: report.failed > 0 ? "text-rose-600 dark:text-rose-400" : undefined,
		},
	];

	const focus = (step: WorkStep) => {
		void actions
			.focusNode({
				...(step.canvasId ? { canvasId: step.canvasId } : {}),
				nodeId: step.nodeId as string,
				...(step.title ? { label: step.title } : {}),
			})
			.then((viewers) => {
				if (viewers === null) setNotice(t("report.focus.failed"));
				else if (viewers === 0) setNotice(t("report.focus.noViewer"));
				else setNotice(t("report.focus.sent"));
			});
	};

	const copy = async () => {
		const markdown = formatWorkReportMarkdown(report, {
			title: t("report.title"),
			metrics: `${t("report.metric.actions")} ${report.actions} · ${t("report.metric.nodes")} ${report.nodes} · ${t("report.metric.failed")} ${report.failed}`,
			steps: t("report.steps.title"),
			canvasId: (canvasId) => `${t("report.canvas")} ${canvasId.slice(0, 8)}`,
		});
		if (await writeClipboard(markdown)) {
			setCopied(true);
			setNotice(null);
		} else {
			// 静默失败会让人以为剪贴板坏了：明确说这次没复制成功。
			setNotice(t("report.action.copyFailed"));
		}
	};

	return (
		<section className="my-2 rounded-xl border border-border/60 bg-card px-3.5 py-3 text-[12px] leading-5">
			<header className="flex flex-wrap items-center gap-x-2 gap-y-1">
				<span className="text-[13px] font-semibold">{t("report.title")}</span>
				<StatusPill tone={report.running ? "warning" : "success"}>
					{report.running ? t("report.status.running") : t("report.status.settled")}
				</StatusPill>
				{report.turn > 0 ? (
					<span className="ml-auto font-mono text-[11px] text-muted-foreground">
						{t("report.turn", { turn: report.turn })}
					</span>
				) : null}
			</header>

			<div className="mt-2.5 grid grid-cols-4 gap-2">
				{metrics.map((metric) => (
					<div key={metric.key} className="min-w-0">
						<div className={cn("text-[15px] leading-6 font-semibold tabular-nums", metric.tone)}>
							{metric.value}
						</div>
						<div className="truncate text-[10px] leading-4 text-muted-foreground">{metric.label}</div>
					</div>
				))}
			</div>

			{hidden > 0 ? (
				<div className="mt-2 text-[11px] text-muted-foreground">
					{t("report.steps.folded", { count: hidden })}
				</div>
			) : null}

			<WorkflowSteps steps={visibleSteps} actionable onFocus={focus} />

			{taskCount > 0 ? (
				<div className="mt-1.5 text-[11px] text-muted-foreground">
					{t("report.tasks.line", {
						running: report.tasks.running,
						done: report.tasks.done,
						failed: report.tasks.failed,
					})}
				</div>
			) : null}

			{!report.turnEventsSeen ? (
				<div className="mt-1.5 text-[11px] text-muted-foreground">{t("report.partial")}</div>
			) : null}

			<footer className="mt-2.5 flex flex-wrap items-center gap-2">
				<button
					type="button"
					onClick={actions.openCanvas}
					className="rounded-md bg-primary/10 px-2.5 py-1 text-[12px] font-medium text-primary hover:bg-primary/15"
				>
					{t("report.action.open")}
				</button>
				<button
					type="button"
					onClick={() => void copy()}
					className="rounded-md px-2.5 py-1 text-[12px] text-muted-foreground hover:bg-muted/60"
				>
					{copied ? t("report.action.copied") : t("report.action.copy")}
				</button>
				{notice ? <span className="ml-auto text-[11px] text-muted-foreground">{notice}</span> : null}
			</footer>
		</section>
	);
}
