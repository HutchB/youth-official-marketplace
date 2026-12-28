import { useTranslation } from "@vetta-org/plugin-sdk";
import type { GenerationMetricsSnapshot } from "@vetta-org/plugin-sdk";
import { Button, PopoverTrigger } from "@vetta-org/ui";
import { toSpeedReadout } from "../../../domain/speed-readout";
import { formatCompactTokens, formatSpeed } from "../../../shared/formatters/metric-format";
import { useSmoothedSpeed } from "../hooks/use-smoothed-speed";
import { SpeedIcon } from "./speed-icon";

/**
 * 输入框上方状态胶囊行里的实时读数：速度图标 + 平滑后的 tok/s + 紧凑 token 数。
 *
 * 这一行还会并排显示待办、子代理、命令面板和变更胶囊，所以收起态只保留两个数字：
 * 不放阶段文案、分隔条、来源和首字延迟（这些都在点击后的上方浮层里）。
 * token 数在收起态只显示紧凑数值，`tok`/`token` 单位留在悬停提示与详情里，避免重复单位撑宽胶囊。
 * 速度与 token 位保留紧凑的最小宽度，生成中每 500ms 更新一次也不会把胶囊左右撑动；
 * 没有 token 时不渲染那一格，等待首字阶段也不会预留空白。
 */
export function SpeedCapsule({
	snapshot,
	stale,
}: {
	snapshot: GenerationMetricsSnapshot;
	/** 停更判定由卡片统一维护，胶囊内不再另挂一份秒级时钟。 */
	stale: boolean;
}) {
	const { t } = useTranslation();
	const readout = toSpeedReadout(snapshot);
	const live = readout?.state === "live" && !stale;
	const smoothedLive = useSmoothedSpeed(live ? (readout?.tokensPerSecond ?? null) : null, live);
	const { call, turn } = snapshot;
	if (!readout || !call || readout.state === "empty") return null;
	const running = turn?.status === "running" && !stale;
	/**
	 * 停更（会话已结束、宿主漏了终态事件）时退到最近一次结算值，而不是显示横杠。
	 * 用户看到的应该是这一轮最终的读数——横杠只说明「拿不到数」，并不说明没有数。
	 */
	const settled = { value: turn?.tokensPerSecond ?? call.tokensPerSecond, approximate: turn ? turn.estimated : call.estimated };
	// 轮次结束后用整轮平均（不含工具执行时间），进行中用平滑后的实时读数。
	const speed =
		!running && turn
			? formatSpeed(turn.tokensPerSecond, turn.estimated)
			: stale
				? formatSpeed(settled.value, settled.approximate)
				: readout.state === "waiting"
					? t("readout.waiting")
					: readout.state === "live"
						? formatSpeed(smoothedLive, true)
						: formatSpeed(readout.tokensPerSecond, readout.approximate);
	const tokenValue = turn ? turn.outputTokens : call.outputTokens;
	const tokenApproximate = turn ? turn.estimated : call.estimated;
	const compactTokens = tokenValue > 0 ? formatCompactTokens(tokenValue, tokenApproximate) : "";
	const tokenText = compactTokens ? t("capsule.tokens", { value: compactTokens }) : "";
	const statusText =
		turn && turn.status !== "running"
			? t(`turnStatus.${turn.status}`)
			: stale
				? t("readout.stale")
				: running
					? t(`phase.${snapshot.phase}`)
					: t("turnStatus.completed");
	const title = [statusText, speed, tokenText, t("card.openDetails")].filter(Boolean).join(" · ");

	return (
		<PopoverTrigger asChild>
			<Button
				type="button"
				variant="outline"
				size="sm"
				title={title}
				data-speed-capsule=""
				className="h-7 min-w-0 shrink-0 gap-1 rounded-full border-border bg-popover px-1.5 text-[11px] font-medium text-foreground shadow-sm hover:bg-muted/40 aria-expanded:bg-muted/40"
			>
				<span
					aria-hidden="true"
					className={`flex size-3.5 shrink-0 items-center justify-center ${live ? "text-sky-500" : "text-muted-foreground"}`}
				>
					<SpeedIcon live={live} />
				</span>
				<span className="inline-block min-w-[3.25rem] shrink-0 text-left leading-none font-medium whitespace-nowrap tabular-nums">
					{speed}
				</span>
				{compactTokens ? (
					<span className="inline-block min-w-8 shrink-0 text-left leading-none whitespace-nowrap text-muted-foreground tabular-nums">
						{compactTokens}
					</span>
				) : null}
			</Button>
		</PopoverTrigger>
	);
}