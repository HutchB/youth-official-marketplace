import type { CardDescriptor, PluginAbilityDetailSlotProps } from "@vetta-org/plugin-sdk";
import type { MesUiDeps } from "../../shared/plugin-deps.js";
import { MesWorkbenchView } from "./components/mes-workbench.js";
import { MesResultCard } from "../message-card/components/mes-result-card.js";
import { AbilitySetupPanel } from "../ability-setup/components/ability-setup-panel.js";

export interface MesWorkbenchComponents {
	/** 工作区视图组件（零 props，deps 经闭包持有本次 activation 的运行态）。 */
	Workbench: () => React.ReactNode;
	/** 插件详情页顶部的快速配置与引导。 */
	AbilitySetup: (props: PluginAbilityDetailSlotProps) => React.ReactNode;
	/** `yongsi-mes:result` 消息卡片的渲染组件。 */
	ResultCard: (props: { descriptor: CardDescriptor; pending: boolean }) => React.ReactNode;
}

/**
 * 在 `activate()` 里调用：组件在 React 共享单例就位后创建，
 * deps 经闭包持有本次 activation 的运行态，热重载时新旧实例互不串线。
 */
export function createMesWorkbench(deps: MesUiDeps): MesWorkbenchComponents {
	const Workbench = () => <MesWorkbenchView deps={deps} />;
	const AbilitySetup = (props: PluginAbilityDetailSlotProps) => <AbilitySetupPanel deps={deps} enabled={props.enabled} />;
	const ResultCard = (props: { descriptor: CardDescriptor; pending: boolean }) => (
		<MesResultCard descriptor={props.descriptor} pending={props.pending} deps={deps} />
	);
	return { Workbench, AbilitySetup, ResultCard };
}
