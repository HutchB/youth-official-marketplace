import { definePlugin } from "@vetta-org/plugin-sdk";
import "./style.css";
import { LibraryView } from "./LibraryView";
import { PromptPanel } from "./PromptPanel";
import { LIBRARY_VIEW_ID, setRuntime } from "./runtime";
import { usePromptAction } from "./usePromptAction";

export default definePlugin({
	activate(ctx) {
		const store = setRuntime(ctx);
		void store.load();

		ctx.ui.registerComposerAction({ id: "insert", order: 20, useAction: usePromptAction });
		ctx.ui.registerActivityTab({
			id: "prompts",
			label: "%plugin.name%",
			icon: <span className="icon-[solar--bookmark-linear] size-4" />,
			component: PromptPanel,
			scope_use: ["conversation", "project"],
		});
		ctx.ui.registerWorkspaceView({
			id: LIBRARY_VIEW_ID,
			label: "%plugin.name%",
			// The host draws images here in one color, which would fill in the star of the plugin's own icon.
			icon: "icon-[solar--bookmark-linear]",
			description: "%view.tagline%",
			component: LibraryView,
		});
		return store.watch();
	},
});
