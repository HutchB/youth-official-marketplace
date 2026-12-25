import type { PluginNotifyOptions, SendPromptResult } from "@vetta-org/plugin-sdk";
import type { HtmlOpenWithApi } from "../../domain/html-open-with";
import type { HtmlDocument } from "../../domain/ui-schema";
import type { InteractionStore } from "../../domain/interaction-store";

/** Host capabilities the rendered views need; injected so components stay testable. */
export interface GenerativeUiDeps {
    sendPrompt(text: string): Promise<SendPromptResult>;
    notify(options: PluginNotifyOptions): void;
    interactions: InteractionStore;
    /** 在右侧活动面板打开同一个沙箱视图；宿主不支持活动面板标签时省略。 */
    openSidePanel?: (document: HtmlDocument) => void;
    /** 「打开方式」能力；宿主没有 ui.openHtmlDocument 时省略，按钮整体隐藏。 */
    openWith?: HtmlOpenWithApi;
}
