import { definePlugin } from "@vetta-org/plugin-sdk";
import { createAbilityWorkbenchEntry } from "./ability-entry";
import { PptToolboxView } from "./features/ppt-toolbox/components/ppt-toolbox-view";
import {
	clearPptToolboxRuntime,
	PPT_TOOLBOX_VIEW_ID,
	setPptToolboxRuntime,
	type PptToolboxRuntime,
} from "./runtime";
import { registerPptTools } from "./tools/register-tools";
import "./style.css";

/**
 * PPT Toolkit: PPT Master pipeline tools plus a first-class workspace view that
 * shows each project's stage, browser service URL, confirmed design, slides and
 * exported PPTX files.
 */
export default definePlugin({
	activate(ctx) {
		const runtime: PptToolboxRuntime = {
			fs: ctx.fs,
			locale: ctx.i18n.locale,
			t: (key, values) => ctx.i18n.t(key, values),
			notify: (options) => ctx.ui.notify(options),
			openWorkspaceView: () => ctx.ui.openWorkspaceView(PPT_TOOLBOX_VIEW_ID),
			previewFile: (path) => ctx.ui.previewFile({ path }),
			sendPrompt: async (text, cwd) => {
				if (!ctx.permissions.has("agent.session.write")) {
					return { ok: false, error: "The host did not grant agent.session.write; copy the revision prompt instead." };
				}
				try {
					const first = await ctx.conversation.sendPrompt(text);
					if (first.status === "sent" || first.status === "queued") return { ok: true };
				} catch {
					/* try creating a session below */
				}
				if (cwd) {
					try {
						await ctx.conversation.createSession(cwd);
						const second = await ctx.conversation.sendPrompt(text);
						if (second.status === "sent" || second.status === "queued") return { ok: true };
						return { ok: false, error: second.error?.message ?? "Could not send the prompt." };
					} catch (cause) {
						return { ok: false, error: cause instanceof Error ? cause.message : String(cause) };
					}
				}
				return { ok: false, error: "No active conversation. Open a conversation in this workspace and retry." };
			},
		};
		setPptToolboxRuntime(runtime);

		const disposables = registerPptTools(ctx.agent);
		disposables.push(
			ctx.ui.registerWorkspaceView({
				id: PPT_TOOLBOX_VIEW_ID,
				label: "%view.label%",
				description: "%view.description%",
				iconTint: false,
				component: PptToolboxView,
			}),
		);

		if (ctx.permissions.has("ui.slot.ability-detail")) {
			disposables.push(
				ctx.ui.registerAbilityDetailSlot({
					id: "ppt-toolbox-workbench-entry",
					abilityId: "ppt-toolbox",
					component: createAbilityWorkbenchEntry(() => ctx.ui.openWorkspaceView(PPT_TOOLBOX_VIEW_ID)),
				}),
			);
		}

		return () => {
			disposables.forEach((disposable) => {
				disposable?.dispose?.();
			});
			clearPptToolboxRuntime(runtime);
		};
	},
});
