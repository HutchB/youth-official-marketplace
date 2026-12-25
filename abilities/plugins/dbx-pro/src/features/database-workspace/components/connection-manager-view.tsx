/**
 * 连接管理整页视图 — 侧边栏独立工作台与活动面板都可打开的全页连接管理。
 */

import type { JSX } from "react";
import { useDetectedTheme } from "../../../shared/hooks/use-detected-theme";
import { useEngineHealth } from "../../../shared/hooks/use-engine-health";
import { ConnectionEditorFlow } from "./connection-editor-flow";

export interface ConnectionManagerViewProps {
	/** 整页模式下返回独立工作台。 */
	onExit?: () => void;
	/** 连接增删改后通知工作台刷新连接树并清掉受影响连接的缓存。 */
	onChange?: (name?: string) => void;
	/** 作为独立工作台的一级模块渲染：隐藏重复的「数据库工作台」eyebrow 与大标题。 */
	embedded?: boolean;
}

export function ConnectionManagerView({ onExit, onChange, embedded = false }: ConnectionManagerViewProps): JSX.Element {
	const theme = useDetectedTheme();
	const engine = useEngineHealth();

	const statusLabel =
		engine.state === "ready"
			? "引擎已连接"
			: engine.state === "starting"
				? "引擎启动中"
				: engine.state === "error"
					? "引擎不可用"
					: "正在检测引擎";
	const statusTone =
		engine.state === "ready"
			? "bg-success"
			: engine.state === "error"
				? "bg-danger"
				: engine.state === "starting"
					? "bg-warning"
					: "bg-warning";

	return (
		<div
			data-vetta-plugin-root="dbx-pro"
			data-dbx-theme={theme}
			className="dbx-root flex h-full min-h-0 flex-col bg-surface text-surface-foreground"
		>
			<ConnectionEditorFlow
				engine={{ label: statusLabel, version: engine.version, tone: statusTone }}
				onExit={embedded ? undefined : onExit}
				onChange={onChange}
				embedded={embedded}
			/>
		</div>
	);
}
