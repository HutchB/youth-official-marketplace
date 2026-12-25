import type { Disposable, PluginContext } from "@vetta-org/plugin-sdk";
import type { SourceKey } from "../domain/types";
import { PLATFORM_META } from "../domain/remake-text";
import type { AppDeps } from "../features/workbench/services/deps";
import type { WorkbenchStore } from "../features/workbench/services/store";
import { createCollectTool } from "./collect-tool";
import { createTopicsTool } from "./topics-tool";
import { createTemplatesTool } from "./templates-tool";
import { createRemakeTool } from "./remake-tool";
import { createMediaTool } from "./media-tool";
import { createHistoryTool } from "./history-tool";
import { createPipelineTool } from "./pipeline-tool";
import { ACTIVITY_TAB_ID } from "../plugin-ids";

/** 统一注册本插件的 Agent 工具；返回的 Disposable 由插件停用时释放。 */
export function registerTools(ctx: PluginContext, deps: AppDeps, store: WorkbenchStore): Disposable[] {
  if (!ctx.permissions.has("agent.tools.register")) return [];
  const openWorkbench = () => {
    try {
      ctx.ui.openActivityTab(ACTIVITY_TAB_ID, { width: "max" });
    } catch {
      /* 用户在无活动面板权限的环境中调用工具时忽略，状态仍会保存在 store 中。 */
    }
  };
  return [
    ctx.agent.registerTool(createPipelineTool(deps, store, openWorkbench)),
    ctx.agent.registerTool(createCollectTool(store, openWorkbench)),
    ctx.agent.registerTool(createTopicsTool(store, openWorkbench)),
    ctx.agent.registerTool(createTemplatesTool(store)),
    ctx.agent.registerTool(createRemakeTool(store, openWorkbench)),
    ctx.agent.registerTool(createMediaTool(deps, store, openWorkbench)),
    ctx.agent.registerTool(createHistoryTool(store)),
  ];
}

export function readablePlatform(source: SourceKey): string {
  return PLATFORM_META[source]?.label ?? source;
}
