import { useGenerationMetrics, type GenerationMetricsSnapshot } from "@vetta-org/plugin-sdk";
import { Popover } from "@vetta-org/ui";
import { useState } from "react";
import { HudDetailsPopover, type HudTab } from "../../hud-details/components/hud-details-popover";
import { useTurnSources } from "../../turn-sources/hooks/use-turn-sources";
import { useEffectiveMetrics } from "../hooks/use-effective-metrics";
import { useSnapshotStaleness } from "../hooks/use-snapshot-staleness";
import { useSpeedHistory, type SpeedSample } from "../hooks/use-speed-history";
import { SpeedCapsule } from "./speed-capsule";

/**
 * 浮层里的来源页。只在浮层真正打开时挂载：它会订阅宿主整个对话流并重扫链接，
 * 收起状态（生成中或结束后）都不应该让这份订阅跟着每次文字批次重渲。
 */
function ReplyHudDetails({
	tab,
	onTabChange,
	snapshot,
	history,
	stale,
}: {
	tab: HudTab;
	onTabChange: (tab: HudTab) => void;
	snapshot: GenerationMetricsSnapshot;
	history: readonly SpeedSample[];
	stale: boolean;
}) {
	const sources = useTurnSources();
	return (
		<HudDetailsPopover
			tab={tab}
			onTabChange={onTabChange}
			snapshot={snapshot}
			history={history}
			stale={stale}
			sources={sources}
		/>
	);
}

/**
 * 输入框上方状态胶囊行里的紧凑 HUD：实时速度与本轮 token 数。
 * 点击胶囊在上方展开浮层查看走势、指标与本轮来源（来源只在浮层打开时才订阅）。
 */
export function ReplyHudCard() {
	// 宿主最后一次调用可能只剩一个壳（没有首字、用量、模型）：用同轮上一次真正跑出过
	// token 的调用补齐，否则浮层里「首字延迟 / 本次平均 / 模型 / token 构成」全是横杠。
	const snapshot = useEffectiveMetrics(useGenerationMetrics());
	const history = useSpeedHistory(snapshot);
	const stale = useSnapshotStaleness(snapshot);
	const [openTab, setOpenTab] = useState<HudTab | null>(null);
	if (!snapshot.supported || !snapshot.call) return null;

	return (
		<Popover
			open={openTab !== null}
			onOpenChange={(next) => setOpenTab(next ? (openTab ?? "speed") : null)}
		>
			<SpeedCapsule snapshot={snapshot} stale={stale} />
			{openTab ? (
				<ReplyHudDetails
					tab={openTab}
					onTabChange={setOpenTab}
					snapshot={snapshot}
					history={history}
					stale={stale}
				/>
			) : null}
		</Popover>
	);
}