import type { TopologyFlow } from "./topology-flow";

export interface TopologyRelation {
	nodes: ReadonlySet<string>;
	edges: ReadonlySet<string>;
}

/** What to keep lit while a container or network is pointed at: its links, and everything on the same networks. */
export function relatedElements({ nodes, edges }: TopologyFlow, activeId: string | null): TopologyRelation | null {
	const active = activeId ? nodes.find((node) => node.id === activeId) : undefined;
	if (!active || (active.type !== "container" && active.type !== "network")) return null;
	const relatedNodes = new Set([active.id]);
	const relatedEdges = new Set<string>();
	const networks = new Set(
		active.type === "network"
			? [active.data.bus.network]
			: active.data.node.container.networks.map((network) => network.name),
	);

	if (active.type === "container") {
		for (const edge of edges) {
			if (edge.source !== active.id && edge.target !== active.id) continue;
			relatedEdges.add(edge.id);
			relatedNodes.add(edge.source).add(edge.target);
		}
	}
	for (const node of nodes) {
		if (node.type === "container" && node.data.node.container.networks.some((network) => networks.has(network.name)))
			relatedNodes.add(node.id);
		if (node.type === "network" && networks.has(node.data.bus.network)) relatedNodes.add(node.id);
	}
	for (const edge of edges) if (edge.data?.network && networks.has(edge.data.network)) relatedEdges.add(edge.id);
	return { nodes: relatedNodes, edges: relatedEdges };
}
