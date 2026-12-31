import { announcePptToolboxRefresh } from "../shared/events/ppt-toolbox-refresh";
import { getPptToolboxRuntime } from "../runtime";
import { confirmWaitStageFor, waitForPptConfirmStage } from "../domain/confirm-wait";
import { PPT_TOOL_SCOPE_USE, failPptTool, resolveProjectForTool, requirePptToolCwd } from "./tool-context";

export interface PptWaitConfirmationInput {
	/** Project name, folder, relative path or absolute path. Defaults to the most recently updated project. */
	project?: string;
	/** How long to keep waiting before returning a timeout result (30-3600 seconds, default 900). */
	timeoutSeconds?: number;
}

function clampTimeoutSeconds(value: number | undefined): number {
	if (typeof value !== "number" || !Number.isFinite(value)) return 900;
	return Math.min(Math.max(Math.round(value), 30), 3600);
}

function instructionsForStage(stage: "stage1" | "stage2" | "final", projectRoot: string): string {
	if (stage === "final") {
		return `Final confirmation received. Read confirm_ui/result.json exactly once and verify stage is "final" and status is "confirmed"; run confirm_ui/server.py <project_path> --shutdown to release the confirmation page, then continue the ppt-master workflow to generate the Design Spec, spec_lock and slides. Never use terminal --wait / --wait-only.`;
	}
	const nextStage = stage === "stage1" ? 2 : 3;
	return `Stage ${stage === "stage1" ? 1 : 2} confirmed. Read confirm_ui/result.json, write confirm_ui/recommendations.stage${nextStage}.json without changing the confirmed earlier stage, call ppt_browser_service, include the exact page URL in your reply, then call ppt_wait_confirmation again for the next confirmation. Project root: ${projectRoot}. Never use terminal --wait / --wait-only.`;
}

export function createPptWaitConfirmationTool() {
	return {
		id: "ppt_wait_confirmation",
		name: "ppt_wait_confirmation",
		label: "Wait for PPT browser confirmation",
		description:
			"Opt-in design review only: keep the Youth conversation waiting while the user reviews and submits the current stage in the PPT confirmation page. Call this only when the user explicitly asked to review or confirm the design before generation, and right after `ppt_browser_service` has returned the page URL and you have written that URL in your reply. Do not call it in the default autonomous flow — default generation never launches the confirmation page or waits for a confirmation. The plugin polls confirm_ui/result.json inside the tool handler — no terminal command is involved — and returns when the awaited stage is confirmed or the timeout expires. Never wait in the terminal with --wait or --wait-only.",
		scope_use: PPT_TOOL_SCOPE_USE,
		parameters: {
			type: "object",
			properties: {
				project: {
					type: "string",
					description: "Project name, folder, relative path or absolute path. Defaults to the most recently updated project.",
				},
				timeoutSeconds: {
					type: "number",
					description: "Maximum seconds to wait before returning timeout (30-3600, default 900).",
				},
			},
			additionalProperties: false,
		},
		handler: async ({
			session,
			trigger,
		}: {
			session: { cwd?: string | null };
			trigger: { input: PptWaitConfirmationInput };
		}) => {
			const runtime = getPptToolboxRuntime();
			if (!runtime) failPptTool("PPT Toolkit runtime is not ready.");
			const cwd = requirePptToolCwd(session);
			const project = await resolveProjectForTool(cwd, trigger.input?.project);
			const projectInfo = { name: project.name, relPath: project.relPath, stage: project.stage };

			const stage = confirmWaitStageFor(project.confirm);
			if (!stage) {
				if (project.confirm.phase === "confirmed") {
					announcePptToolboxRefresh("confirm");
					return {
						ok: true as const,
						status: "confirmed" as const,
						stage: "final" as const,
						alreadyConfirmed: true,
						project: projectInfo,
						instructions: instructionsForStage("final", project.root),
					};
				}
				failPptTool(
					`No confirmation stage is awaiting submission for "${project.name}". Launch the confirmation page with --daemon and call ppt_browser_service first.`,
				);
			}

			const timeoutSeconds = clampTimeoutSeconds(trigger.input?.timeoutSeconds);
			const outcome = await waitForPptConfirmStage(runtime.fs, project.root, stage, {
				timeoutMs: timeoutSeconds * 1000,
			});

			if (outcome.status === "timeout") {
				return {
					ok: false as const,
					status: "timeout" as const,
					stage,
					project: projectInfo,
					message: `No confirmation was submitted within ${timeoutSeconds} seconds.`,
					instructions:
						"The confirmation page is still open. Ask the user to finish the confirmation there, or to reply once they are ready, then call ppt_wait_confirmation again. Do not switch to terminal --wait / --wait-only.",
				};
			}

			announcePptToolboxRefresh("confirm");
			const finalStage = stage === "final" || outcome.final === true;
			return {
				ok: true as const,
				status: "confirmed" as const,
				stage: finalStage ? ("final" as const) : stage,
				project: projectInfo,
				instructions: instructionsForStage(finalStage ? "final" : stage, project.root),
			};
		},
	};
}
