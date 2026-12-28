import { useTranslation, type GenerationMetricsSnapshot } from "@vetta-org/plugin-sdk";
import { ButtonGroup, ButtonGroupItem, PopoverContent } from "@vetta-org/ui";
import type { TurnSource } from "../../../domain/turn-sources";
import { SpeedPanel } from "../../speed-details/components/speed-panel";
import { SourceListPanel } from "../../turn-sources/components/source-list-panel";
import type { SpeedSample } from "../../turn-summary/hooks/use-speed-history";

export type HudTab = "speed" | "sources";

/**
 * 上方浮层的固定尺寸：生成中数据每 250ms 刷新，尺寸随内容变化会抖。
 * 比旧居中对话框窄，但仍能容纳左侧大号速度/走势和右侧两列指标。
 */
const POPOVER_WIDTH = 600;
const POPOVER_HEIGHT = 420;

/**
 * 状态胶囊点击后的上方详情浮层：标签页切换「速度 / 来源」。
 * 用宿主设计系统的 PopoverContent / ButtonGroup——与输入框上方其它状态胶囊的浮层同一套观感，
 * 焦点、Esc、外部点击关闭由 Radix 负责。
 *
 * 浮层挂在 body 上，插件 scoped CSS 管不到，所以布局尺寸与间距写成内联样式，
 * 颜色与常规排版只使用宿主全局已有的类名。
 */
export function HudDetailsPopover({
	tab,
	onTabChange,
	snapshot,
	history,
	stale,
	sources,
}: {
	tab: HudTab;
	onTabChange: (tab: HudTab) => void;
	snapshot: GenerationMetricsSnapshot;
	history: readonly SpeedSample[];
	stale: boolean;
	sources: readonly TurnSource[];
}) {
	const { t } = useTranslation();
	const { turn } = snapshot;
	const live = turn?.status === "running" && !stale;
	const statusText =
		turn && turn.status !== "running"
			? t(`turnStatus.${turn.status}`)
			: stale
				? t("readout.ended")
				: live
					? t("turnStatus.running")
					: t("turnStatus.completed");

	return (
		<PopoverContent
			side="top"
			align="center"
			sideOffset={6}
			aria-label={t("details.title")}
			className="gap-0 overflow-hidden rounded-xl p-0"
			style={{
				width: POPOVER_WIDTH,
				maxWidth: "calc(100vw - 1.5rem)",
				height: POPOVER_HEIGHT,
				maxHeight: "min(70dvh, var(--radix-popover-content-available-height))",
				padding: 0,
				gap: 0,
				display: "flex",
				flexDirection: "column",
			}}
		>
			<div className="flex items-center gap-2 px-3 pt-3 pb-2">
				<h2 className="min-w-0 truncate text-[13px] font-semibold text-foreground">{t("details.title")}</h2>
				<span
					className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-medium ${
						live ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
					}`}
				>
					{live ? (
						<span
							aria-hidden="true"
							style={{ width: 5, height: 5, borderRadius: 9999, backgroundColor: "currentColor", flexShrink: 0 }}
						/>
					) : null}
					{statusText}
				</span>
			</div>
			<div className="px-3 pb-2">
				<ButtonGroup variant="flat" role="tablist" aria-label={t("details.title")} className="self-start">
					<ButtonGroupItem
						role="tab"
						aria-selected={tab === "speed"}
						active={tab === "speed"}
						label={t("tab.speed")}
						onClick={() => onTabChange("speed")}
					/>
					<ButtonGroupItem
						role="tab"
						aria-selected={tab === "sources"}
						active={tab === "sources"}
						label={t("tab.sources", { count: sources.length })}
						onClick={() => onTabChange("sources")}
					/>
				</ButtonGroup>
			</div>
			<div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto border-t border-border/60 px-3 py-3">
				{tab === "speed" ? (
					<SpeedPanel snapshot={snapshot} history={history} stale={stale} />
				) : (
					<SourceListPanel sources={sources} />
				)}
			</div>
		</PopoverContent>
	);
}