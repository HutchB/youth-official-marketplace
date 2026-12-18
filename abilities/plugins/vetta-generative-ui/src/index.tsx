import { definePlugin, type PluginToolCallSlotProps } from "@vetta-org/plugin-sdk";
import { InteractionStore } from "./domain/interaction-store";
import { HtmlPanelView } from "./features/html-view/components/html-panel-view";
import { openHtmlInBrowser, type OpenHtmlDocumentFn } from "./features/html-view/services/browser-open";
import { HTML_PANEL_TAB_ID, openPanelView } from "./features/html-view/services/panel-view-store";
import { RenderHtmlSlot } from "./features/tool-call-slots/components/render-html-slot";
import { RenderUiSlot } from "./features/tool-call-slots/components/render-ui-slot";
import type { GenerativeUiDeps } from "./shared/state/generative-ui-deps";
import { registerPromptProvider } from "./prompt/register-prompt-provider";
import { registerTools } from "./tools/register-tools";
import { RENDER_HTML_TOOL, RENDER_UI_TOOL } from "./tools/tool-scopes";
// Tailwind pipeline only; the build scopes it to the plugin root.
import "./style.css";

export default definePlugin({
    activate(ctx) {
        // `ctx.ui.openHtmlDocument` 需要 Plugin API 2.27+；旧宿主上不存在，浏览器入口整体隐藏。
        const openHtmlDocument = (ctx.ui as { openHtmlDocument?: OpenHtmlDocumentFn }).openHtmlDocument;
        const deps: GenerativeUiDeps = {
            sendPrompt: (text) => ctx.conversation.sendPrompt(text),
            notify: (options) => ctx.ui.notify(options),
            interactions: new InteractionStore(ctx.storage),
            openSidePanel: (document) => {
                openPanelView(document);
                ctx.ui.openActivityTab(HTML_PANEL_TAB_ID, { width: "max" });
            },
            openInBrowser: (srcDoc, title) =>
                openHtmlInBrowser(
                    {
                        notify: (options) => ctx.ui.notify(options),
                        translate: (key) => ctx.i18n.t(key),
                        open: openHtmlDocument,
                    },
                    srcDoc,
                    title,
                ),
            browserOpenSupported: typeof openHtmlDocument === "function",
        };
        const disposables = [
            registerPromptProvider(ctx),
            ...registerTools(ctx),
            ctx.ui.registerToolCallSlot({
                id: "render-ui-view",
                toolName: RENDER_UI_TOOL,
                component: (props: PluginToolCallSlotProps) => <RenderUiSlot {...props} deps={deps} />,
            }),
            ctx.ui.registerToolCallSlot({
                id: "render-html-view",
                toolName: RENDER_HTML_TOOL,
                component: (props: PluginToolCallSlotProps) => <RenderHtmlSlot {...props} deps={deps} />,
            }),
            // 右侧面板：组件零 props，从 panel-view-store 读取要展示的视图。
            ctx.ui.registerActivityTab({
                id: HTML_PANEL_TAB_ID,
                label: "%panel.tab%",
                component: () => <HtmlPanelView deps={deps} />,
                scope_use: ["conversation", "project"],
                // 只由「在右侧面板打开」驱动上栏；旧版宿主缺省 true 会永久占栏，必须显式 false。
                initiallyVisible: false,
            }),
        ];
        return () => {
            for (const disposable of disposables) disposable.dispose();
        };
    },
});
