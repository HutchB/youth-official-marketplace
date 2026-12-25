import type { Disposable, PluginAgentApi } from "@vetta-org/plugin-sdk";
import { createPptPageDraftsTool } from "./ppt-page-drafts";
import { createPptProjectStatusTool } from "./ppt-project-status";
import { createPptBrowserServiceTool } from "./ppt-browser-service";
import { createPptShowWorkspaceTool } from "./ppt-show-workspace";
import { createPptWaitConfirmationTool } from "./ppt-wait-confirmation";

export function registerPptTools(agent: PluginAgentApi): Disposable[] {
	return [
		agent.registerTool(createPptProjectStatusTool() as never),
		agent.registerTool(createPptPageDraftsTool() as never),
		agent.registerTool(createPptBrowserServiceTool() as never),
		agent.registerTool(createPptShowWorkspaceTool() as never),
		agent.registerTool(createPptWaitConfirmationTool() as never),
	];
}
