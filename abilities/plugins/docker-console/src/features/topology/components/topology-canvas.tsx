import { useTranslation } from "@vetta-org/plugin-sdk";
import { Background, type NodeChange, ReactFlow } from "@xyflow/react";
import { type ReactElement, useMemo } from "react";
import type { StatsSample } from "../../../domain/docker-types";
import { TopologyLiveProvider } from "../hooks/use-topology-live";
import { MAX_ZOOM, MIN_ZOOM } from "../services/readable-viewport";
import type { TopologyFlow, TopologyFlowNode } from "../services/topology-flow";
import { relatedElements } from "../services/topology-relation";
import { ContainerNode } from "./container-node";
import { LinkArrow } from "./link-arrow";
import { LinkEdge } from "./link-edge";
import { NetworkNode } from "./network-node";
import { PortNode } from "./port-node";
import { ProjectNode } from "./project-node";
import { TopologyMap } from "./topology-map";

const NODE_TYPES = { project: ProjectNode, container: ContainerNode, network: NetworkNode, port: PortNode };
const EDGE_TYPES = { link: LinkEdge };

export function TopologyCanvas({
	flow,
	latest,
	trafficRates,
	selectedId,
	hoveredId,
	onHover,
	onSelect,
	onNodesChange,
}: {
	flow: TopologyFlow;
	latest: ReadonlyMap<string, StatsSample>;
	trafficRates: ReadonlyMap<string, number>;
	selectedId: string | null;
	hoveredId: string | null;
	onHover: (id: string | null) => void;
	onSelect: (id: string | null) => void;
	onNodesChange: (changes: NodeChange<TopologyFlowNode>[]) => void;
}): ReactElement {
	const { t } = useTranslation();
	const activeId = hoveredId ?? selectedId;
	const relation = useMemo(() => relatedElements(flow, activeId), [flow, activeId]);
	const live = useMemo(
		() => ({ latest, trafficRates, selectedId, relation, onHover }),
		[latest, trafficRates, selectedId, relation, onHover],
	);

	return (
		<TopologyLiveProvider value={live}>
			<LinkArrow />
			{/* Selection lives in the page address, and nothing here can be connected or deleted, so React Flow's own handling is off. */}
			<ReactFlow
				className="dc-topology"
				data-testid="topology-canvas"
				role="group"
				aria-label={t("topology.canvas.label")}
				nodes={flow.nodes}
				edges={flow.edges}
				nodeTypes={NODE_TYPES}
				edgeTypes={EDGE_TYPES}
				onNodesChange={onNodesChange}
				onNodeClick={(_event, node) => {
					if (node.type === "container") onSelect(node.id);
					if (node.type === "project") onSelect(null);
				}}
				onNodeMouseEnter={(_event, node) => {
					if (node.type === "container" || node.type === "network") onHover(node.id);
				}}
				onNodeMouseLeave={() => onHover(null)}
				onPaneClick={() => onSelect(null)}
				onKeyDown={(event) => {
					if (event.key === "Escape") onSelect(null);
				}}
				minZoom={MIN_ZOOM}
				maxZoom={MAX_ZOOM}
				nodeDragThreshold={4}
				nodesConnectable={false}
				nodesFocusable={false}
				edgesFocusable={false}
				elementsSelectable={false}
				zoomOnDoubleClick={false}
				disableKeyboardA11y
				deleteKeyCode={null}
				selectionKeyCode={null}
				multiSelectionKeyCode={null}
				attributionPosition="bottom-left"
			>
				<Background gap={22} size={1.6} />
				<TopologyMap />
			</ReactFlow>
		</TopologyLiveProvider>
	);
}
