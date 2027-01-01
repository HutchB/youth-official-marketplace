import type { NodeProps } from "@xyflow/react";
import type { ReactElement } from "react";
import { useTopologyLive } from "../hooks/use-topology-live";
import type { NetworkFlowNode } from "../services/topology-flow";
import { FlowHandles } from "./flow-handles";

export function NetworkNode({ id, data: { bus } }: NodeProps<NetworkFlowNode>): ReactElement {
	const { relation } = useTopologyLive();
	const related = relation?.nodes.has(id) ?? false;
	const dim = relation !== null && !related;
	return (
		<div
			title={bus.network}
			className={`flex size-full items-center justify-center whitespace-nowrap rounded-full border bg-background font-mono text-[9.5px] leading-none transition-[opacity,color,border-color] duration-150 ${related ? "border-foreground/45 text-foreground" : "border-foreground/15 text-muted-foreground"} ${dim ? "opacity-20" : ""}`}
		>
			<FlowHandles />
			{bus.label}
		</div>
	);
}
