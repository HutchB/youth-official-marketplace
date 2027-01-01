import { useTranslation } from "@vetta-org/plugin-sdk";
import { type NodeProps, useReactFlow, useStoreApi } from "@xyflow/react";
import type { FocusEvent, ReactElement } from "react";
import type { ContainerSummary } from "../../../domain/docker-types";
import { StatusDot } from "../../../shared/components/status-dot";
import { formatPercent } from "../../../shared/formatters/quantities";
import { containerTone, type Tone } from "../../../shared/state/container-tone";
import { useTopologyLive } from "../hooks/use-topology-live";
import type { ContainerFlowNode } from "../services/topology-flow";
import { FlowHandles } from "./flow-handles";

function borderClass(tone: Tone, selected: boolean): string {
	if (selected) return "border-foreground/60";
	if (tone === "danger") return "border-red-500/45 hover:border-red-500/70";
	if (tone === "warn") return "border-amber-500/40 hover:border-amber-500/65";
	return "border-foreground/[0.12] hover:border-foreground/35";
}

function stateText(container: ContainerSummary, t: (key: string) => string): string {
	if (container.health) return t(`topology.health.${container.health}`);
	if (container.state === "exited") return `${t("topology.state.exited")} ${container.exitCode}`;
	return t(`topology.state.${container.state}`);
}

export function ContainerNode({
	id,
	data,
	width = 0,
	height = 0,
	positionAbsoluteX,
	positionAbsoluteY,
}: NodeProps<ContainerFlowNode>): ReactElement {
	const { t } = useTranslation();
	const { latest, selectedId, relation, onHover } = useTopologyLive();
	const { setCenter } = useReactFlow();
	const store = useStoreApi();
	const { container } = data.node;
	const tone = containerTone(container);
	const sample = latest.get(id);
	const cpu = sample ? formatPercent(sample.cpuPercent) : "—";
	const state = stateText(container, t);
	const selected = selectedId === id;
	const dim = relation !== null && !relation.nodes.has(id);

	const handleFocus = (event: FocusEvent<HTMLButtonElement>): void => {
		onHover(id);
		// Tabbing can reach a container that is outside the canvas; bring it into view.
		if (!event.currentTarget.matches(":focus-visible")) return;
		const {
			transform: [x, y, zoom],
			width: canvasWidth,
			height: canvasHeight,
		} = store.getState();
		const left = positionAbsoluteX * zoom + x;
		const top = positionAbsoluteY * zoom + y;
		if (left >= 0 && top >= 0 && left + width * zoom <= canvasWidth && top + height * zoom <= canvasHeight) return;
		void setCenter(positionAbsoluteX + width / 2, positionAbsoluteY + height / 2, { zoom });
	};

	// Clicks, including Enter and Space, bubble up to React Flow's onNodeClick.
	return (
		<div className={`size-full transition-opacity duration-150 ${dim ? "opacity-20" : ""}`}>
			<FlowHandles />
			<button
				type="button"
				aria-label={t("topology.node.aria", { name: container.name, state, cpu })}
				aria-pressed={selected}
				title={container.name}
				onFocus={handleFocus}
				onBlur={() => onHover(null)}
				className={`flex size-full cursor-pointer flex-col justify-center gap-1.5 rounded-[10px] border bg-card px-3.5 text-left outline-none transition-colors duration-150 focus-visible:border-foreground/60 ${borderClass(tone, selected)}`}
			>
				<span className="flex w-full items-center gap-2">
					<StatusDot tone={tone} />
					<span className="truncate text-[11px] font-medium leading-4 text-foreground">{container.name}</span>
				</span>
				<span className="flex w-full items-baseline justify-between gap-2 text-[10px] leading-3.5">
					<span className="truncate text-muted-foreground">{state}</span>
					<span className="font-mono text-[10.5px] tabular-nums text-foreground/75">{cpu}</span>
				</span>
			</button>
		</div>
	);
}
