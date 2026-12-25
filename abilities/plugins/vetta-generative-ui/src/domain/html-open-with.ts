/** One application entry from the host's `.html` "Open with" enumeration. */
export interface HtmlOpenWithApp {
    readonly id: string;
    readonly name: string;
    readonly icon?: string;
}

/** Result of enumerating `.html` file associations; non-Windows hosts only offer the default app. */
export interface HtmlOpenWithAppsState {
    readonly supported: boolean;
    readonly apps: readonly HtmlOpenWithApp[];
}

export type HtmlOpenWithTarget = "default" | "choose" | { readonly appId: string };

export interface HtmlOpenDocumentOptions {
    readonly title?: string;
    readonly openWith?: HtmlOpenWithTarget;
}

/**
 * The host-side HTML document APIs this build may or may not provide. Older hosts
 * only have `openHtmlDocument(source, { title })`; plugin API 2.33+ adds the app
 * list and target selection.
 */
export interface HostHtmlDocumentUi {
    openHtmlDocument?: (source: string, options?: HtmlOpenDocumentOptions) => Promise<void>;
    listHtmlDocumentOpenWithApps?: () => Promise<HtmlOpenWithAppsState>;
}

/** Adapter consumed by the HTML view; absent when the host has no open API at all. */
export interface HtmlOpenWithApi {
    listApps(): Promise<HtmlOpenWithAppsState>;
    open(documentHtml: string, options: HtmlOpenDocumentOptions): Promise<void>;
}

/**
 * Feature-detect the host APIs instead of requiring a newer `pluginApiVersion`,
 * so an older Youth keeps showing the view and simply has no open-with button
 * (or only the default-app item when `listHtmlDocumentOpenWithApps` is missing).
 */
export function createHtmlOpenWithApi(ui: HostHtmlDocumentUi): HtmlOpenWithApi | undefined {
    const openHtmlDocument = ui.openHtmlDocument;
    if (typeof openHtmlDocument !== "function") return undefined;
    const listApps = ui.listHtmlDocumentOpenWithApps;
    return {
        listApps:
            typeof listApps === "function"
                ? () => listApps.call(ui)
                : async () => ({ supported: false, apps: [] }),
        open: (documentHtml, options) => openHtmlDocument.call(ui, documentHtml, options),
    };
}