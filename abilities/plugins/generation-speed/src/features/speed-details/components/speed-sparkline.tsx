import type { SpeedSample } from "../../turn-summary/hooks/use-speed-history";

const WIDTH = 320;
/** 只有一个采样点时也要有一个非零跨度，否则除零。 */
const MIN_SPAN_MS = 1_000;
/** 少于两个点画不出线，按空态处理。 */
const MIN_POINTS = 2;

/**
 * 实时速度走势，固定高度：数据不足时显示占位文字，不改变占位尺寸。
 * 对话框挂在 body 上，插件的作用域样式管不到，所以颜色与尺寸写在属性和内联样式里。
 */
export function SpeedSparkline({
	samples,
	label,
	emptyText,
	height,
}: {
	samples: readonly SpeedSample[];
	label: string;
	emptyText: string;
	height: number;
}) {
	if (samples.length < MIN_POINTS) {
		return (
			<div
				className="flex items-center justify-center rounded-xl bg-muted/50 text-xs text-muted-foreground"
				style={{ height }}
			>
				{emptyText}
			</div>
		);
	}

	/**
	 * 横轴铺满整条画布：跨度取**保留样本**的首尾时刻，不再按 30 秒固定窗口截一刀。
	 *
	 * 采样是零星到达的（工具执行期间完全没有点），按时间截窗口会把首点落在画布中段，
	 * 左边空一大块——用户看到的就是「曲线没从卡片左侧开始」。样本上限已由
	 * `SPEED_HISTORY_LIMIT` 控制，这里只需把它们均匀铺满。
	 */
	const first = samples[0].at;
	const last = samples[samples.length - 1].at;
	const span = Math.max(last - first, MIN_SPAN_MS);

	// 纵轴上限取「最大值」并不低于 10 tok/s：
	// 全部点都很小（窗口里几乎没新 token）时，至少给 10 一个参照标尺，
	// 否则曲线会贴在底边、看起来像没有数据。
	const max = Math.max(...samples.map((sample) => sample.value), 10);
	const xOf = (at: number): number => ((at - first) / span) * WIDTH;
	const yOf = (value: number): number => height - 4 - (value / max) * (height - 8);

	const points = samples.map((sample) => ({ x: xOf(sample.at), y: yOf(sample.value) }));
	const line = points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
	/**
	 * 填充区的左右两个角落在首尾采样点上（首点必然是 x=0、末点必然是 x=WIDTH）。
	 * 用 `0` / `WIDTH` 硬写也行，但保留 `head.x` / `tail.x` 能让不规则样本也同样对齐。
	 */
	const head = points[0];
	const tail = points[points.length - 1];
	const area = `${head.x.toFixed(1)},${height} ${line} ${tail.x.toFixed(1)},${height}`;

	return (
		<svg
			role="img"
			aria-label={label}
			viewBox={`0 0 ${WIDTH} ${height}`}
			preserveAspectRatio="none"
			width="100%"
			height={height}
			style={{ display: "block", color: "#0ea5e9" }}
		>
			<polygon points={area} fill="currentColor" fillOpacity={0.12} />
			<polyline
				points={line}
				fill="none"
				stroke="currentColor"
				strokeWidth={1.5}
				strokeLinejoin="round"
				strokeLinecap="round"
				vectorEffect="non-scaling-stroke"
			/>
		</svg>
	);
}
