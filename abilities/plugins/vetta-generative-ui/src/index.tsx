import { definePlugin, type PluginToolCallSlotProps } from "@vetta-org/plugin-sdk";
import { createHtmlOpenWithApi, type HostHtmlDocumentUi } from "./domain/html-open-with";
import { InteractionStore } from "./domain/interaction-store";
import { HtmlPanelView } from "./features/html-view/components/html-panel-view";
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
        // 新能力先做特性检测：旧宿主只有 openHtmlDocument({ title })，没有打开方式列表/指定应用。
        const hostUi = ctx.ui as unknown as HostHtmlDocumentUi;
        const openHtmlDocument = hostUi.openHtmlDocument;
        const listHtmlDocumentOpenWithApps = hostUi.listHtmlDocumentOpenWithApps;
        const openWith = createHtmlOpenWithApi({
            ...(typeof openHtmlDocument === "function"
                ? { openHtmlDocument: openHtmlDocument.bind(ctx.ui) }
                : {}),
            ...(typeof listHtmlDocumentOpenWithApps === "function"
                ? { listHtmlDocumentOpenWithApps: listHtmlDocumentOpenWithApps.bind(ctx.ui) }
                : {}),
        });
        // 活动面板标签卡由权限门控；没有用户授权时整块入口隐藏，不让点击后才抛权限错误。
        const sidePanelSupported =
            typeof ctx.ui.registerActivityTab === "function" &&
            typeof ctx.ui.openActivityTab === "function" &&
            ctx.permissions.has("ui.slot.activity-tab");
        const deps: GenerativeUiDeps = {
            sendPrompt: (text) => ctx.conversation.sendPrompt(text),
            notify: (options) => ctx.ui.notify(options),
            interactions: new InteractionStore(ctx.storage),
            ...(openWith ? { openWith } : {}),
            ...(sidePanelSupported
                ? {
                      openSidePanel: (document) => {
                          openPanelView(document);
                          ctx.ui.openActivityTab(HTML_PANEL_TAB_ID, { width: "max" });
                      },
                  }
                : {}),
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
            ...(sidePanelSupported
                ? [
                      // 右侧面板：组件零 props，从 panel-view-store 读取要展示的视图。
                      ctx.ui.registerActivityTab({
                          id: HTML_PANEL_TAB_ID,
                          label: "%panel.tab%",
                          component: () => <HtmlPanelView deps={deps} />,
                          scope_use: ["conversation", "project"],
                          // 只由「在右侧面板打开」驱动上栏；旧版宿主缺省 true 会永久占栏，必须显式 false。
                          initiallyVisible: false,
                      }),
                  ]
                : []),
        ];
        return () => {
            for (const disposable of disposables) disposable.dispose();
        };
    },
});
