import "./style.css";
import type { Disposable, PluginContext } from "@vetta-org/plugin-sdk";
import { definePlugin } from "@vetta-org/plugin-sdk";
import type { JSX } from "react";
import { APP } from "./app.config.ts";
import { registerEditorTools } from "./features/agent/editor-tools.ts";
import { EditorTab } from "./features/editor/components/editor-tab.tsx";

export const TAB_ID = APP.tabId;

/**
 * One activation owns the tab and tool registrations. The host activates the new
 * version before releasing the old one, so a module-scope handle would let the old
 * cleanup dispose the registrations the new activation just made.
 */
interface Activation {
  owned: Disposable[];
  released: boolean;
}

let current: Activation | null = null;

function release(activation: Activation): void {
  if (activation.released) return;
  activation.released = true;
  for (const disposable of activation.owned) disposable.dispose();
  if (current === activation) current = null;
}

export default definePlugin({
  activate(ctx: PluginContext) {
    if (current) release(current);

    const tab = ctx.ui.registerActivityTab({
      id: TAB_ID,
      label: APP.tabLabel,
      order: APP.tabOrder,
      // fail-closed in the host: an empty or missing list hides the tab everywhere.
      scope_use: ["conversation", "project"],
      // Off the bar until somebody asks for it. The editor is reached from the
      // conversation (the skill plus `excalidraw_open`), and each mount compiles the
      // editor bundle — a tab parked in every conversation is pure cost. Registering
      // still puts it in the panel's "+" pool, and `openActivityTab` attaches it.
      initiallyVisible: false,
      retention: "pinned",
      component: function ExcalidrawActivityTab(): JSX.Element {
        return <EditorTab ctx={ctx} />;
      },
    });

    // Tools are what make the plugin usable from the conversation; they fail closed
    // too, and a host build without the two tool permissions registers nothing.
    const tools = registerEditorTools(ctx);

    const activation: Activation = { owned: [tab, ...tools], released: false };
    current = activation;
    return () => release(activation);
  },
  deactivate() {},
});
