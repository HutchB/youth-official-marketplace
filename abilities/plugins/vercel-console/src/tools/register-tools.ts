import type { Disposable } from "@vetta-org/plugin-sdk";
import { logger } from "@vetta-org/plugin-sdk/logger";
import type { ConsoleDeck } from "../console-deck";
import { checkShellCommand } from "../domain/shell-command-check";
import { createDeploymentsTool } from "./vercel-deployments";
import { createLogsTool } from "./vercel-logs";
import { createOperateTool } from "./vercel-operate";

function commandFrom(input: unknown): string | null {
	if (typeof input === "string") return input;
	if (!input || typeof input !== "object") return null;
	const fields = input as Record<string, unknown>;
	return [fields.command, fields.cmd, fields.script].find((value) => typeof value === "string") ?? null;
}

/** Sends deployments from the shell to `vercel_operate`. A failed check lets the command run. */
function registerShellGuard(deck: ConsoleDeck): Disposable {
	return deck.ctx.agent.registerHook({
		id: "vercel-shell-guard",
		eventName: "PreToolUse",
		scope_use: ["conversation", "project"],
		toolNames: ["bash", "shell"],
		timeoutMs: 2_000,
		handler({ event }) {
			const command = commandFrom(event.toolInput);
			const reason = command ? checkShellCommand(command) : null;
			return reason ? { action: "block", reason } : { action: "continue" };
		},
	});
}

/** Everything the plugin gives agents: two read tools, the one operating tool, and the shell guard. */
export function registerAgentAccess(deck: ConsoleDeck): Disposable[] {
	const access = [
		deck.ctx.agent.registerTool(createDeploymentsTool(deck)),
		deck.ctx.agent.registerTool(createLogsTool(deck)),
		deck.ctx.agent.registerTool(createOperateTool(deck)),
	];
	try {
		access.push(registerShellGuard(deck));
	} catch (error) {
		logger.warn("Shell guard unavailable; the tools still work", { error });
	}
	return access;
}
