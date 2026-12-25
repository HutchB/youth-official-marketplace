import { useState } from "react";
import { definePlugin, type Disposable, type PluginContext } from "@vetta-org/plugin-sdk";
import { logger } from "@vetta-org/plugin-sdk/logger";
import { ViralWorkbench } from "./features/workbench/components/viral-workbench";
import { PanelBoundary } from "./features/workbench/components/panel-boundary";
import { LogoMark } from "./shared/components/icons";
import { ACTIVITY_TAB_ID, PLUGIN_ID } from "./plugin-ids";
import { createAppDeps } from "./features/workbench/services/plugin-deps";
import { WorkbenchStore } from "./features/workbench/services/store";
import { registerTools } from "./tools/register-tools";
// Tailwind pipeline only — business CSS here would leak into the host page.
import "./style.css";

const log = logger.child("viral-topic-distill");

const REQUIRED = ["ui.slot.activity-tab", "storage.read", "storage.write"] as const;
const OPTIONAL = ["network.fetch", "ai.complete", "media.generate", "agent.tools.register", "agent.tools.control", "shell.openExternal", "agent.session.write", "agent.session.read", "fs.read", "fs.write"] as const;

function PluginTabIcon({ url }: { url?: string }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) return <LogoMark className="size-4" />;
  return <img src={url} alt="" className="size-4 shrink-0 object-contain" draggable={false} onError={() => setFailed(true)} />;
}

function tabIcon(ctx: PluginContext) {
  return <PluginTabIcon url={ctx.plugin.iconUrl} />;
}

export default definePlugin({
  activate(ctx) {
    const t = (key: string, params?: Record<string, string | number>) => ctx.i18n.t(key, params);
    const missing = REQUIRED.filter((permission) => !ctx.permissions.has(permission));
    const notGranted = OPTIONAL.filter((permission) => !ctx.permissions.has(permission));
    if (notGranted.length) log.info("Optional permissions not granted; some capabilities stay off", { notGranted });
    if (missing.length) {
      log.warn("Required permissions missing", { missing });
      ctx.ui.notify({ variant: "warning", durationMs: 0, message: t("permissions.missing", { list: missing.join(", ") }) });
    }

    const deps = createAppDeps(ctx);
    const store = new WorkbenchStore(deps);
    const disposables: Disposable[] = [];
    const stopConversationEvents = deps.onConversationEvent?.((event) => store.handleConversationEvent(event));
    if (stopConversationEvents) disposables.push({ dispose: stopConversationEvents });
    const step = (label: string, run: () => void) => {
      try {
        run();
      } catch (error) {
        log.warn(`${label} registration failed`, { error });
      }
    };

    // 活动栏 tab：同一套工作台界面，紧凑布局嵌入活动面板。
    step("activity tab", () => {
      disposables.push(
        ctx.ui.registerActivityTab({
          id: ACTIVITY_TAB_ID,
          label: "%tab.label%",
          icon: tabIcon(ctx),
          order: 26,
          scope_use: ["conversation", "project"],
          // 活动栏 tab 按市场规范只入池不上栏；用户从「+」、侧栏工作台或工作台按钮打开。
          initiallyVisible: false,
          retention: "warm",
          component: () => (
            <PanelBoundary>
              <ViralWorkbench store={store} compact />
            </PanelBoundary>
          ),
        }),
      );
    });

    if (ctx.permissions.has("media.generate")) {
      try {
        disposables.push(ctx.media.onProvidersChanged(() => void store.refreshModels()));
      } catch (error) {
        log.warn("media provider subscription failed", { error });
      }
    }

    if (ctx.permissions.has("agent.tools.register")) {
      step("agent tools", () => {
        for (const tool of registerTools(ctx, deps, store)) disposables.push(tool);
      });
    }

    return () => {
      for (const disposable of disposables) disposable.dispose();
    };
  },
});
