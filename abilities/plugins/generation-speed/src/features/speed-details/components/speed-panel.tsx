import { useTranslation, type GenerationMetricsSnapshot } from "@vetta-org/plugin-sdk";
import { toSpeedReadout } from "../../../domain/speed-readout";
import { formatDuration, formatSpeed, formatTokens } from "../../../shared/formatters/metric-format";
import { useSmoothedSpeed } from "../../turn-summary/hooks/use-smoothed-speed";
import type { SpeedSample } from "../../turn-summary/hooks/use-speed-history";
import { SpeedSparkline } from "./speed-sparkline";
import { StatTile } from "./stat-tile";
import { TokenUsageBar } from "./token-usage-bar";

const LEFT_COLUMN_WIDTH = 216;
const SPARKLINE_HEIGHT = 100;

/**
 * 详情浮层的「速度」页：左侧大号速度与走势，右侧指标与 token 构成。
 * 所有区块始终占位（没有数据显示「—」或占位文字），数据变化只改文字不改布局。
 * 浮层挂在 body 上：只用宿主全局样式已有的类名，尺寸与颜色写成内联值。
 */
export function SpeedPanel({
	snapshot,
	history,
	stale,
}: {
	snapshot: GenerationMetricsSnapshot;
	history: readonly SpeedSample[];
	stale: boolean;
}) {
	const { t } = useTranslation();
	const readout = toSpeedReadout(snapshot);
	const live = readout?.state === "live" && !stale;
	const smoothedLive = useSmoothedSpeed(live ? (readout?.tokensPerSecond ?? null) : null, live);
	const { call, turn } = snapshot;
	if (!readout || !call) {
		return (
			<div className="flex h-full items-center justify-center text-sm text-muted-foreground">
				{t("details.speedEmpty")}
			</div>
		);
	}

	const running = turn?.status === "running" && !stale;
	// 大号速度：生成中看最近 2 秒（始终估算，按 500ms 平滑），轮次结束后看整轮平均，其余看本次调用平均。
	// 停更时同样退到结算值：详情页在会话结束后应当显示最终数字，而不是一片横杠。
	const hero = live
		? { value: smoothedLive, approximate: true, caption: t("details.liveSpeed") }
		: turn && !running
			? { value: turn.tokensPerSecond, approximate: turn.estimated, caption: t("details.turnAverage") }
			: stale
				? {
						value: turn?.tokensPerSecond ?? call.tokensPerSecond,
						approximate: turn ? turn.estimated : call.estimated,
						caption: turn ? t("details.turnAverage") : t("details.callAverage"),
					}
				: { value: call.tokensPerSecond, approximate: call.estimated, caption: t("details.callAverage") };
	const heroText = formatSpeed(hero.value, hero.approximate).replace(/ tok\/s$/, "");
	// 轮次已有终态就是终态，哪怕这次调用漏了结束事件；只有「还在跑」才需要停更文案。
	const status =
		turn && turn.status !== "running"
			? t(`turnStatus.${turn.status}`)
			: stale
				? t("readout.ended")
				: running
					? t(`phase.${snapshot.phase}`)
					: t("turnStatus.completed");
	const showEstimateNote = hero.approximate || call.estimated;

	return (
		<div
			className="h-full min-h-0 overflow-hidden"
			style={{ display: "grid", gridTemplateColumns: `${LEFT_COLUMN_WIDTH}px minmax(0, 1fr)`, columnGap: 16 }}
		>
			<section className="flex min-w-0 flex-col gap-3">
				<div className="flex flex-col gap-1">
					<span className="truncate text-xs text-muted-foreground">{status}</span>
					<span className="text-3xl leading-none font-semibold tracking-tight tabular-nums text-foreground">
						{heroText}
					</span>
					<span className="truncate text-xs text-muted-foreground">tok/s · {hero.caption}</span>
				</div>
				<div className="flex flex-col gap-1">
					<SpeedSparkline
						samples={history}
						label={t("details.trend")}
						emptyText={t("details.trendEmpty")}
						height={SPARKLINE_HEIGHT}
					/>
					<span className="truncate text-xs text-muted-foreground">{t("details.trend")}</span>
				</div>
				<div className="mt-auto flex flex-col gap-1 text-xs text-muted-foreground">
					{/* 模型 ID 可能很长（provider/model/...），truncate 负责省略号；
					 * 额外加 title 让鼠标悬停能看到完整名。不改布局、不新增样式类。 */}
					<span className="truncate" title={call.model?.id ?? undefined}>
						{t("details.model", { value: call.model?.id ?? "—" })}
					</span>
					{/* estimated 时才可见；隐藏时仍占位，布局与数据无关。 */}
					<span className="truncate" style={{ visibility: showEstimateNote ? "visible" : "hidden" }}>
						{t("details.estimatedNote")}
					</span>
				</div>
			</section>

			<section className="flex min-w-0 flex-col gap-4">
				<div className="grid grid-cols-2 gap-3">
					<StatTile label={t("metric.timeToFirstToken")} value={formatDuration(call.timeToFirstTokenMs)} />
					<StatTile label={t("metric.callAverage")} value={formatSpeed(call.tokensPerSecond, call.estimated)} />
					<StatTile label={t("metric.turnAverage")} value={turn ? formatSpeed(turn.tokensPerSecond, turn.estimated) : "—"} />
					<StatTile label={t("metric.generationTime")} value={turn ? formatDuration(turn.generationMs) : "—"} />
					<StatTile
						label={t("metric.outputTokens")}
						value={
							turn ? formatTokens(turn.outputTokens, turn.estimated) : formatTokens(call.outputTokens, call.estimated)
						}
					/>
					<StatTile label={t("metric.modelCalls")} value={turn ? String(turn.modelCalls) : "—"} />
				</div>
				<div className="flex flex-col gap-2">
					<span className="text-xs font-semibold text-foreground">{t("details.usage")}</span>
					<TokenUsageBar
						usage={call.usage}
						// provider 不报 usage 时（估算模式）至少显示估算的输出 token，而不是四行全是「—」。
						fallbackOutput={call.outputTokens > 0 ? { tokens: call.outputTokens, estimated: call.estimated } : undefined}
						labels={{
							input: t("metric.inputTokens"),
							cacheRead: t("metric.cacheRead"),
							cacheWrite: t("metric.cacheWrite"),
							output: t("metric.outputTokens"),
						}}
					/>
				</div>
			</section>
		</div>
	);
}
