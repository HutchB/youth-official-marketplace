import { useTranslation } from "@vetta-org/plugin-sdk";
import type { NodeProps } from "@xyflow/react";
import type { ReactElement } from "react";
import { useTopologyLive } from "../hooks/use-topology-live";
import type { PortFlowNode } from "../services/topology-flow";
import { FlowHandles } from "./flow-handles";

export function PortNode({ id, data: { port } }: NodeProps<PortFlowNode>): ReactElement {
	const { t } = useTranslation();
	const { relation } = useTopologyLive();
	const dim = relation !== null && !relation.nodes.has(id);
	return (
		<div
			title={t("topology.port.aria", { host: port.hostPort, container: port.containerPort })}
			className={`flex size-full items-center justify-center whitespace-nowrap rounded-md border border-foreground/15 bg-background font-mono text-[10px] leading-none text-foreground/80 transition-opacity duration-150 ${dim ? "opacity-20" : ""}`}
		>
			<FlowHandles />:{port.hostPort} → {port.containerPort}
		</div>
	);
}
