import { useTranslation } from "@vetta-org/plugin-sdk";
import type { NodeProps } from "@xyflow/react";
import type { ReactElement } from "react";
import { useTopologyLive } from "../hooks/use-topology-live";
import type { ProjectFlowNode } from "../services/topology-flow";
import { FlowHandles } from "./flow-handles";

export function ProjectNode({ data: { group } }: NodeProps<ProjectFlowNode>): ReactElement {
	const { t } = useTranslation();
	const { relation } = useTopologyLive();
	const dim = relation !== null && !group.nodeIds.some((id) => relation.nodes.has(id));
	return (
		<div
			className={`size-full rounded-[14px] border border-foreground/[0.07] bg-foreground/[0.025] transition-opacity duration-150 ${dim ? "opacity-55" : ""}`}
		>
			<FlowHandles />
			<p className="flex items-baseline gap-1.5 px-4 pt-2 text-[10.5px] font-medium text-muted-foreground">
				<span className="truncate">{group.project ?? t("topology.focus.standalone")}</span>
				<span className="font-mono tabular-nums opacity-60">{group.nodeIds.length}</span>
			</p>
		</div>
	);
}
