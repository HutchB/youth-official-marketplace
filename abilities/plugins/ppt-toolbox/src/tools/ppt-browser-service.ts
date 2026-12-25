import { confirmWaitStageFor } from "../domain/confirm-wait";
import { announcePptToolboxRefresh } from "../shared/events/ppt-toolbox-refresh";
import { getPptToolboxRuntime } from "../runtime";
import { PPT_TOOL_SCOPE_USE, failPptTool, resolveProjectForTool, requirePptToolCwd } from "./tool-context";

export interface PptBrowserServiceInput {
	/** Project name, folder, relative path or absolute path. Defaults to the most recently updated project. */
	project?: string;
	/** Which browser service to report; "auto" prefers the confirmation UI while confirming, otherwise the live preview. */
	service?: "auto" | "confirm" | "preview";
}

export function createPptBrowserServiceTool() {
	return {
		id: "ppt_browser_service",
		name: "ppt_browser_service",
		label: "Report PPT browser service",
		description:
			"Report the browser confirmation / live-preview service launched for a PPT Master project. Call this immediately after starting the confirm_ui or svg_editor service with --daemon (and again if the port changes). The result carries `url` and a `userMessage` you MUST include in your reply to the user, in the user's language, so they can open the page, confirm or modify the design before slides are generated. Do not run blocking terminal waits (--wait / --wait-only): after reporting the URL, call ppt_wait_confirmation so the conversation stays waiting for the user to submit each confirmation stage.",
		scope_use: PPT_TOOL_SCOPE_USE,
		parameters: {
			type: "object",
			properties: {
				project: {
					type: "string",
					description: "Project name, folder, relative path or absolute path. Defaults to the most recently updated project.",
				},
				service: {
					type: "string",
					enum: ["auto", "confirm", "preview"],
					description: "Which service to report. Defaults to auto.",
				},
			},
			additionalProperties: false,
		},
		handler: async ({
			session,
			trigger,
		}: {
			session: { cwd?: string | null };
			trigger: { input: PptBrowserServiceInput };
		}) => {
			const runtime = getPptToolboxRuntime();
			if (!runtime) failPptTool("PPT Toolkit runtime is not ready.");
			const cwd = requirePptToolCwd(session);
			const project = await resolveProjectForTool(cwd, trigger.input?.project);
			const wanted = trigger.input?.service ?? "auto";
			const confirm = project.services.confirm;
			const preview = project.services.preview;
			let service: { kind: "confirm" | "preview"; url: string; port?: number; pid?: number } | undefined;
			if (wanted === "confirm") {
				service = confirm ? { ...confirm, kind: "confirm" } : undefined;
			} else if (wanted === "preview") {
				service = preview ? { ...preview, kind: "preview" } : undefined;
			} else if (project.confirm.phase.startsWith("awaiting") && confirm) {
				service = { ...confirm, kind: "confirm" };
			} else {
				const pair = preview ? { ...preview, kind: "preview" as const } : confirm ? { ...confirm, kind: "confirm" as const } : undefined;
				service = pair;
			}

			if (!service) {
				const wantedLabel = wanted === "auto" ? "confirmation or live-preview" : wanted === "confirm" ? "confirmation" : "live-preview";
				failPptTool(
					`No ${wantedLabel} browser service is running for "${project.name}". Start the confirm_ui or svg_editor service first, then call ppt_browser_service again.`,
				);
			}

			announcePptToolboxRefresh("service");

			const awaitingStage = service.kind === "confirm" ? confirmWaitStageFor(project.confirm) : undefined;
			const stageText = project.confirm.activeStage ? ` (stage ${project.confirm.activeStage})` : "";
			const userMessage =
				service.kind === "confirm"
					? `PPT 确认页面：${service.url}${stageText}。请在该页面中确认或修改设计方案，确认后我会继续生成幻灯片。`
					: `PPT 实时预览：${service.url}。你可以边看边提出修改，确认后我会继续生成并导出 PPTX。`;

			return {
				ok: true as const,
				project: { name: project.name, relPath: project.relPath, stage: project.stage },
				service: service.kind,
				url: service.url,
				port: service.port,
				pid: service.pid,
				confirmPhase: project.confirm.phase,
				awaitingStage,
				userMessage,
				instructions:
					"Include the exact URL above in your reply to the user, in the user's language, and tell them what they can confirm or modify there. Do not omit the URL. Never run blocking terminal waits such as --wait or --wait-only (the Youth terminal host interrupts long-blocking commands). Launch services non-blocking with --daemon. When this is the confirmation service, call ppt_wait_confirmation right after writing the URL so the conversation waits for the user's submission and continues automatically.",
			};
		},
	};
}
