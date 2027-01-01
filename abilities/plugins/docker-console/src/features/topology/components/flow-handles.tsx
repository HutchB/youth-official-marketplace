import { Handle, Position } from "@xyflow/react";
import type { ReactElement } from "react";

/** React Flow only draws links between nodes that have handles. Nobody connects anything here, so they stay invisible. */
export function FlowHandles(): ReactElement {
	return (
		<>
			<Handle type="source" position={Position.Right} isConnectable={false} className="invisible" />
			<Handle type="target" position={Position.Left} isConnectable={false} className="invisible" />
		</>
	);
}
