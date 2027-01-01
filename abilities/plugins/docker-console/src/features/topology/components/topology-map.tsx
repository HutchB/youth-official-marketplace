import { useTranslation } from "@vetta-org/plugin-sdk";
import { MiniMap, type ReactFlowState, useStore } from "@xyflow/react";
import type { ReactElement } from "react";
import { containerTone, type Tone } from "../../../shared/state/container-tone";
import type { TopologyFlowNode } from "../services/topology-flow";

const TONE_COLOR: Partial<Record<Tone, string>> = { danger: "var(--color-red-500)", warn: "var(--color-amber-500)" };

function nodeColor(node: TopologyFlowNode): string {
	if (node.type === "project") return "var(--dc-map-project)";
	if (node.type !== "container") return "transparent";
	return TONE_COLOR[containerTone(node.data.node.container)] ?? "var(--dc-map-container)";
}

/** Projects enclose everything else, so checking them is enough. */
function isPartlyHidden({ nodes, transform: [x, y, zoom], width, height }: ReactFlowState): boolean {
	return nodes.some(
		(node) =>
			!node.parentId &&
			(node.position.x * zoom + x < 0 ||
				node.position.y * zoom + y < 0 ||
				(node.position.x + (node.width ?? 0)) * zoom + x > width ||
				(node.position.y + (node.height ?? 0)) * zoom + y > height),
	);
}

/** Only there when part of the graph is off screen; otherwise it would just cover the graph. */
export function TopologyMap(): ReactElement | null {
	const { t } = useTranslation();
	if (!useStore(isPartlyHidden)) return null;
	return (
		<MiniMap<TopologyFlowNode>
			pannable
			zoomable
			ariaLabel={t("topology.map.label")}
			nodeColor={nodeColor}
			nodeBorderRadius={8}
			className="overflow-hidden rounded-lg border border-foreground/[0.08]"
			style={{ width: 160, height: 104 }}
		/>
	);
}
