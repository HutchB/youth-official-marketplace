import { BaseEdge, type EdgeProps, type InternalNode, type Rect, useInternalNode } from "@xyflow/react";
import type { ReactElement } from "react";
import { useTopologyLive } from "../hooks/use-topology-live";
import { linkGeometry } from "../services/link-geometry";
import type { LinkFlowEdge, LinkKind } from "../services/topology-flow";
import { hasTraffic } from "../services/topology-traffic";
import { ARROW_MARKER_ID } from "./link-arrow";

const DASH: Partial<Record<LinkKind, string>> = { volume: "6 4", bridge: "2 5" };

const rectOf = (node: InternalNode): Rect => ({
	...node.internals.positionAbsolute,
	width: node.width ?? 0,
	height: node.height ?? 0,
});

export function LinkEdge({ id, source, target, data }: EdgeProps<LinkFlowEdge>): ReactElement | null {
	const { relation, trafficRates } = useTopologyLive();
	const sourceNode = useInternalNode(source);
	const targetNode = useInternalNode(target);
	if (!data || !sourceNode || !targetNode) return null;

	const { path, offset, planned } = linkGeometry(data, rectOf(sourceNode), rectOf(targetNode));
	const related = relation?.edges.has(id) ?? false;
	const dim = relation !== null && !related;
	const arrow = data.kind === "depends" || data.kind === "port";
	// Links of one network overlap on the rail, so the color is opaque: stacking must not make it darker.
	const stroke = related ? "var(--dc-line-active)" : "var(--dc-line)";
	return (
		<g
			transform={`translate(${offset.x} ${offset.y})`}
			className={`transition-opacity duration-150 ${dim ? "opacity-10" : ""}`}
		>
			<BaseEdge
				path={path}
				interactionWidth={0}
				style={{ stroke, strokeDasharray: DASH[data.kind] }}
				markerEnd={arrow ? `url(#${ARROW_MARKER_ID})` : undefined}
			/>
			{data.kind === "network" && hasTraffic(trafficRates, source) ? (
				<path d={path} fill="none" className="dc-topology-flow" />
			) : null}
			{planned && data.junction ? (
				<circle cx={data.junction.x} cy={data.junction.y} r={1.8} style={{ fill: stroke }} />
			) : null}
		</g>
	);
}
