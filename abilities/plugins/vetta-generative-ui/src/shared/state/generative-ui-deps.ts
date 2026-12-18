import type { PluginNotifyOptions, SendPromptResult } from "@vetta-org/plugin-sdk";
import type { InteractionStore } from "../../domain/interaction-store";
import type { HtmlDocument } from "../../domain/ui-schema";

/** Host capabilities the rendered views need; injected so components stay testable. */
export interface GenerativeUiDeps {
    sendPrompt(text: string): Promise<SendPromptResult>;
    notify(options: PluginNotifyOptions): void;
    interactions: InteractionStore;
    /** 在右侧活动面板展示这份视图（面板由本插件注册，宿主负责显隐与宽度）。 */
    openSidePanel(document: HtmlDocument): void;
    /** 把构建完成的独立 HTML 交给宿主写到临时文件并用系统浏览器打开；失败时 notify。 */
    openInBrowser(srcDoc: string, title?: string): Promise<void>;
    /** 宿主是否支持浏览器打开（需要 Plugin API 2.27+）；不支持时入口整体隐藏。 */
    browserOpenSupported: boolean;
}
