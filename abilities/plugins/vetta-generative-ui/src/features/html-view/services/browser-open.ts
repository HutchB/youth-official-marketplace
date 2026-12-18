import type { PluginNotifyOptions } from "@vetta-org/plugin-sdk";

/** `ctx.ui.openHtmlDocument` 需要 Plugin API 2.27+；旧宿主上不存在，类型按可选探测。 */
export type OpenHtmlDocumentFn = (source: string, options?: { title?: string }) => Promise<void>;

export interface BrowserOpenAdapter {
    notify(options: PluginNotifyOptions): void;
    translate(key: string): string;
    /** 宿主 API；未提供（旧宿主）时降级为不可用提示。 */
    open?: OpenHtmlDocumentFn;
}

/**
 * 「浏览器打开」的装配层：宿主能力缺失时提示降级，打开失败时带原始错误 notify。
 * 返回的 Promise 不再 reject，调用方可以放心 `void`。
 */
export function openHtmlInBrowser(adapter: BrowserOpenAdapter, srcDoc: string, title?: string): Promise<void> {
    if (!adapter.open) {
        adapter.notify({ message: adapter.translate("html.browserUnavailable") });
        return Promise.resolve();
    }
    return adapter.open(srcDoc, title ? { title } : undefined).catch((error: unknown) => {
        adapter.notify({ message: adapter.translate("html.browserFailed"), error });
    });
}
