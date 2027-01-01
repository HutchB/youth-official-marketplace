import { type Edge, type Node, type NodeHandle, Position, type XYPosition } from "@xyflow/react";
import {
	GROUP_BOTTOM,
	GROUP_HEADER,
	GROUP_PAD_X,
	NETWORK_HEIGHT,
	PORT_GAP,
	PORT_WIDTH,
	type TopologyBus,
	type TopologyGroup,
	type TopologyLayout,
	type TopologyNode,
	type TopologyPort,
} from "./topology-layout";

export type ProjectFlowNode = Node<{ group: TopologyGroup }, "project">;
export type ContainerFlowNode = Node<{ node: TopologyNode }, "container">;
export type NetworkFlowNode = Node<{ bus: TopologyBus }, "network">;
export type PortFlowNode = Node<{ port: TopologyPort }, "port">;
export type TopologyFlowNode = ProjectFlowNode | ContainerFlowNode | NetworkFlowNode | PortFlowNode;

export type LinkKind = "depends" | "volume" | "network" | "bridge" | "port";

export type LinkFlowEdge = Edge<
	{
		kind: LinkKind;
		/** Route planned by the layout, which avoids other containers. Valid while both ends keep their relative position. */
		route: string;
		/** Where the layout put both ends, to tell whether the route still fits. */
		sourceOrigin: XYPosition;
		targetOrigin: XYPosition;
		/** Network name, for `network` and `bridge` links. */
		network?: string;
		/** Where a container joins its network's lane. */
		junction?: XYPosition;
	},
	"link"
>;

export interface TopologyFlow {
	nodes: TopologyFlowNode[];
	edges: LinkFlowEdge[];
}

export type DraggedPositions = Readonly<Record<string, XYPosition>>;

const projectId = (groupId: string): string => `project:${groupId}`;
const networkId = (busId: string): string => `network:${busId}`;

/**
 * Sizes and handles are declared, not measured: nodes are rebuilt whenever Docker reports something
 * new, and React Flow would otherwise drop the links until it had measured them again.
 */
function box(width: number, height: number): Pick<Node, "width" | "height" | "measured" | "handles"> {
	const handles: NodeHandle[] = [
		{ type: "source", position: Position.Right, x: width, y: height / 2 },
		{ type: "target", position: Position.Left, x: 0, y: height / 2 },
	];
	return { width, height, measured: { width, height }, handles };
}

/** Turn the layout into React Flow elements: projects hold containers and networks, containers hold their ports. */
export function buildTopologyFlow(layout: TopologyLayout): TopologyFlow {
	const groups = new Map(layout.groups.map((group) => [group.id, group] as const));
	const containers = new Map(layout.nodes.map((node) => [node.id, node] as const));
	const ported = new Set(layout.ports.map((port) => port.containerId));
	const inGroup = (groupId: string, x: number, y: number): XYPosition => {
		const group = groups.get(groupId)!;
		return { x: x - group.x, y: y - group.y };
	};

	const projectNodes = layout.groups.map(
		(group): ProjectFlowNode => ({
			id: projectId(group.id),
			type: "project",
			position: { x: group.x, y: group.y },
			data: { group },
			...box(group.width, group.height),
		}),
	);
	// Dragging stops at the project's header and left edge; to the right and below, the project grows instead.
	const containerNodes = layout.nodes.map(
		(node): ContainerFlowNode => ({
			id: node.id,
			type: "container",
			parentId: projectId(node.groupId),
			position: inGroup(node.groupId, node.x, node.y),
			extent: [
				[GROUP_PAD_X + (ported.has(node.id) ? PORT_WIDTH + PORT_GAP : 0), GROUP_HEADER],
				[Infinity, Infinity],
			],
			data: { node },
			...box(node.width, node.height),
		}),
	);
	const networkNodes = layout.buses.map(
		(bus): NetworkFlowNode => ({
			id: networkId(bus.id),
			type: "network",
			parentId: projectId(bus.groupId),
			position: inGroup(bus.groupId, bus.labelX, bus.y - NETWORK_HEIGHT / 2),
			extent: [
				[GROUP_PAD_X, GROUP_HEADER],
				[Infinity, Infinity],
			],
			data: { bus },
			...box(bus.labelWidth, NETWORK_HEIGHT),
		}),
	);
	const portNodes = layout.ports.map((port): PortFlowNode => {
		const owner = containers.get(port.containerId)!;
		return {
			id: `port:${port.id}`,
			type: "port",
			parentId: owner.id,
			position: { x: port.x - owner.x, y: port.y - owner.y },
			draggable: false,
			data: { port },
			...box(port.width, port.height),
		};
	});
	// React Flow needs parents before their children.
	const nodes: TopologyFlowNode[] = [...projectNodes, ...containerNodes, ...networkNodes, ...portNodes];

	const link = (
		id: string,
		source: string,
		target: string,
		label: string,
		data: NonNullable<LinkFlowEdge["data"]>,
	): LinkFlowEdge => ({ id, type: "link", source, target, ariaLabel: label, data });
	const origin = ({ x, y }: XYPosition): XYPosition => ({ x, y });

	const edges: LinkFlowEdge[] = [
		...layout.edges.map((edge) => {
			const from = containers.get(edge.from)!;
			const to = containers.get(edge.to)!;
			return link(edge.id, edge.from, edge.to, `${from.container.name} → ${to.container.name}`, {
				kind: edge.kind,
				route: edge.path,
				sourceOrigin: origin(from),
				targetOrigin: origin(to),
			});
		}),
		// One link per member. They share the lane and the rail, so together they read as one bus.
		...layout.buses.flatMap((bus) =>
			bus.taps.map((tap) => {
				const from = containers.get(tap.nodeId)!;
				return link(
					`${networkId(bus.id)}:${tap.nodeId}`,
					tap.nodeId,
					networkId(bus.id),
					`${from.container.name} → ${bus.label}`,
					{
						kind: "network",
						network: bus.network,
						route: `M ${tap.fromX} ${tap.y} L ${tap.toX} ${tap.y} L ${tap.toX} ${bus.y} L ${bus.labelX} ${bus.y}`,
						junction: { x: tap.toX, y: tap.y },
						sourceOrigin: origin(from),
						targetOrigin: { x: bus.labelX, y: bus.y - NETWORK_HEIGHT / 2 },
					},
				);
			}),
		),
		...layout.bridges.map((bridge) =>
			link(bridge.id, projectId(bridge.groupA), projectId(bridge.groupB), bridge.network, {
				kind: "bridge",
				network: bridge.network,
				route: bridge.path,
				sourceOrigin: origin(groups.get(bridge.groupA)!),
				targetOrigin: origin(groups.get(bridge.groupB)!),
			}),
		),
		...layout.ports.map((port) => {
			const owner = containers.get(port.containerId)!;
			return link(`port:${port.id}`, `port:${port.id}`, owner.id, `:${port.hostPort} → ${owner.container.name}`, {
				kind: "port",
				route: port.path,
				sourceOrigin: origin(port),
				targetOrigin: origin(owner),
			});
		}),
	];
	return { nodes, edges };
}

/** Apply what the user dragged, and grow each project so it still encloses its members. Untouched nodes keep their identity. */
export function applyDraggedPositions(
	nodes: readonly TopologyFlowNode[],
	positions: DraggedPositions,
): TopologyFlowNode[] {
	const moved = nodes.map((node) => {
		const position = positions[node.id];
		return position ? { ...node, position } : node;
	});
	const reach = new Map<string, { right: number; bottom: number }>();
	for (const node of moved) {
		if (!node.parentId || !positions[node.id]) continue;
		const current = reach.get(node.parentId) ?? { right: 0, bottom: 0 };
		reach.set(node.parentId, {
			right: Math.max(current.right, node.position.x + node.width! + GROUP_PAD_X),
			bottom: Math.max(current.bottom, node.position.y + node.height! + GROUP_BOTTOM),
		});
	}
	return moved.map((node) => {
		const needed = reach.get(node.id);
		if (!needed || (needed.right <= node.width! && needed.bottom <= node.height!)) return node;
		return {
			...node,
			...box(Math.ceil(Math.max(node.width!, needed.right)), Math.ceil(Math.max(node.height!, needed.bottom))),
		};
	});
}
