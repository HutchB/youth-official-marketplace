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
			"Report the browser live-preview / opt-in design-review service launched for a PPT Master project. Call this immediately after starting the svg_editor live preview with --daemon (and again if the port changes). The result carries `url` and a `userMessage` you MUST include in your reply to the user, in the user's language. In the default flow, report the live-preview URL so the user can watch slides appear and ask for changes in chat — keep generating and do not wait for a reply. The confirmation page (`confirm_ui`) is opt-in only when the user explicitly asked to review the design before generation: report its URL and then call `ppt_wait_confirmation`. Never run blocking terminal waits (--wait / --wait-only).",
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
					? `PPT 设计确认页面：${service.url}${stageText}。请在该页面中确认或修改设计方案，确认后我会继续生成幻灯片。`
					: `PPT 实时预览：${service.url}。你可以边看边在对话里提出修改，我会继续生成并导出 PPTX。`;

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
					"Include the exact URL above in your reply to the user, in the user's language. For a live preview, tell the user they can watch slides and request changes in chat, then keep generating without waiting for a reply. For the opt-in confirmation page (only when the user explicitly asked to review the design before generation), tell them what they can confirm or modify there and call ppt_wait_confirmation right after writing the URL so the conversation waits for their submission. Do not omit the URL. Never run blocking terminal waits such as --wait or --wait-only (the Youth terminal host interrupts long-blocking commands). Launch services non-blocking with --daemon.",
			};
		},
	};
}
