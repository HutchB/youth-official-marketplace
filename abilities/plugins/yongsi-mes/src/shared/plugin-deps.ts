import type { PluginNotifyOptions, PluginUiApi } from "@vetta-org/plugin-sdk";
import type { MesRuntime } from "../domain/mes-runtime.js";

export type Translate = (key: string, params?: Record<string, string | number>) => string;

/** 工作台各组件共用的运行态与宿主出口；在 `activate()` 里组装后随组件树下发。 */
export interface MesUiDeps {
	readonly runtime: MesRuntime;
	readonly t: Translate;
	readonly notify: (options: PluginNotifyOptions) => void;
	readonly ui: Pick<PluginUiApi, "setWorkspaceViewHeader" | "openWorkspaceView" | "openExternal">;
	/** 宿主解析好的插件图标 URL（`plugin.json#icon`）；未声明时为 undefined。 */
	readonly iconUrl?: string;
}
