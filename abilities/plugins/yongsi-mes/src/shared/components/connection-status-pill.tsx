import type { MesConnectionStatus } from "../../domain/mes-types.js";
import type { Translate } from "../plugin-deps.js";

const STATUS_COLOR: Record<MesConnectionStatus, string> = {
	connected: "#10b981",
	connecting: "#f59e0b",
	error: "#f43f5e",
	unconfigured: "#94a3b8",
};

const STATUS_LABEL: Record<MesConnectionStatus, string> = {
	connected: "common.connected",
	connecting: "common.loading",
	error: "connection.failed",
	unconfigured: "common.notConfigured",
};

/** 连接状态胶囊：固定状态色按面板样式规范用内联样式，不依赖宿主可能没有的色类。 */
export function ConnectionStatusPill({ status, t }: { status: MesConnectionStatus; t: Translate }) {
	const color = STATUS_COLOR[status];
	return (
		<span
			className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium"
			style={{ color }}
		>
			<span
				className={`h-1.5 w-1.5 rounded-full ${status === "connecting" ? "animate-pulse" : ""}`}
				style={{ background: color }}
			/>
			{t(STATUS_LABEL[status])}
		</span>
	);
}
