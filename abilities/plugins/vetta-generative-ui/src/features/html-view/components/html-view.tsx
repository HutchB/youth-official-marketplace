import { useTranslation } from "@vetta-org/plugin-sdk";
import { type CSSProperties, useMemo, useRef, useState } from "react";
import { buildHtmlDocument, themeMessage } from "../../../domain/html-document";
import type { HtmlDocument } from "../../../domain/ui-schema";
import type { GenerativeUiDeps } from "../../../shared/state/generative-ui-deps";
import { EnlargeButton } from "../../view-shell/components/enlarge-button";
import { EnlargedViewDialog } from "../../view-shell/components/enlarged-view-dialog";
import { useHostPalette } from "../hooks/use-host-palette";
import { useHtmlBridge } from "../hooks/use-html-bridge";
import { useSandboxLibs } from "../hooks/use-sandbox-libs";
import { useSandboxTheme } from "../hooks/use-sandbox-theme";
import { HTML_HEADER_BUTTON_CLASS } from "./header-button-class";
import { HtmlOpenWithMenu } from "./open-with-menu";
import { PaletteProbe } from "./palette-probe";
import { PromptConfirmBar } from "./prompt-confirm-bar";
import { HtmlSourceView } from "./source-view";
import { ViewModeToggle } from "./view-mode-toggle";

/**
 * `sandbox="allow-scripts"` without `allow-same-origin`: the view gets an opaque origin and
 * cannot reach the host DOM, storage, cookies or plugin APIs. Popups, top navigation and
 * forms stay blocked. The document's own CSP blocks fetch/XHR/WebSocket.
 */
export const HTML_SANDBOX = "allow-scripts";

/** No scrollbar: content fades out at the edge that still has more to scroll to. */
function fadeMask({ top, bottom }: { top: boolean; bottom: boolean }): CSSProperties {
    if (top && bottom) return {};
    const mask = `linear-gradient(to bottom, ${top ? "#000" : "transparent"} 0, #000 ${top ? "0" : "40px"}, #000 calc(100% - ${bottom ? "0px" : "48px"}), ${bottom ? "#000" : "transparent"} 100%)`;
    return { maskImage: mask, WebkitMaskImage: mask };
}

export function HtmlView({
    document: view,
    deps,
    surface = "inline",
}: {
    document: HtmlDocument;
    deps: GenerativeUiDeps;
    surface?: "inline" | "enlarged";
}) {
    const { t } = useTranslation();
    const probeRef = useRef<HTMLDivElement>(null);
    const frameRef = useRef<HTMLIFrameElement>(null);
    const palette = useHostPalette(probeRef);
    const { height, edges, overflowX, pendingPrompt, clearPrompt } = useHtmlBridge(frameRef);
    const libs = useSandboxLibs(view.libs, (error) => deps.notify({ message: t("error.libs"), error }));
    const [sending, setSending] = useState(false);
    const [showSource, setShowSource] = useState(false);
    const [enlarged, setEnlarged] = useState(false);
    const inline = surface === "inline";
    const title = view.title ?? t("html.untitled");

    // Built once per HTML from the first palette; later theme switches are pushed in, so the view keeps its state.
    const basePalette = useSandboxTheme(frameRef, palette);
    const srcDoc = useMemo(
        () => (basePalette && libs ? buildHtmlDocument(view.html, basePalette, libs) : null),
        [view.html, basePalette, libs],
    );

    const send = async () => {
        if (!pendingPrompt) return;
        setSending(true);
        try {
            const result = await deps.sendPrompt(pendingPrompt);
            if (result.status === "failed") throw new Error(result.error?.message ?? "sendPrompt failed");
            clearPrompt();
        } catch (error) {
            deps.notify({ message: t("error.send"), error });
        } finally {
            setSending(false);
        }
    };

    // 放大查看：iframe 拿到接近桌面的宽度（约 1180px），固定在弹层高度里自己滚。
    // 行内：宽度跟对话列走，高度跟内容走。
    const frameStyle: CSSProperties = inline
        ? { height: view.height ?? height, ...fadeMask(edges) }
        : { height: "100%", minHeight: 240 };

    return (
        <div
            className={
                inline
                    ? "relative my-2 w-full min-w-0 overflow-hidden rounded-2xl bg-muted/50"
                    : "flex h-full min-h-0 w-full flex-col overflow-hidden rounded-2xl bg-muted/50"
            }
        >
            <PaletteProbe probeRef={probeRef} />
            <div className="flex items-center gap-2 px-4 pt-3 pb-1">
                <span aria-hidden="true" className="icon-[solar--code-square-linear] size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">{title}</span>
                {inline ? <ViewModeToggle source={showSource} onChange={setShowSource} /> : null}
                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground" title={t("html.sandboxHint")}>
                    <span aria-hidden="true" className="icon-[solar--shield-check-linear] size-3.5" />
                    {t("html.sandbox")}
                </span>
                {inline && deps.openSidePanel ? (
                    <button
                        type="button"
                        title={t("html.openPanel")}
                        aria-label={t("html.openPanel")}
                        onClick={() => deps.openSidePanel?.(view)}
                        className={HTML_HEADER_BUTTON_CLASS}
                    >
                        <span aria-hidden="true" className="icon-[solar--sidebar-code-linear] size-4" />
                    </button>
                ) : null}
                {deps.openWith ? (
                    <HtmlOpenWithMenu
                        documentTitle={view.title}
                        srcDoc={srcDoc}
                        api={deps.openWith}
                        notify={deps.notify}
                    />
                ) : null}
                {inline ? <EnlargeButton onExpand={() => setEnlarged(true)} label={t("view.expand")} /> : null}
            </div>
            {inline && showSource ? (
                <div className="px-2 pt-1 pb-2">
                    <HtmlSourceView source={view.html} notify={deps.notify} />
                </div>
            ) : (
                <>
                    {srcDoc ? (
                        <iframe
                            ref={frameRef}
                            title={title}
                            sandbox={HTML_SANDBOX}
                            referrerPolicy="no-referrer"
                            srcDoc={srcDoc}
                            className={`block w-full border-0 bg-transparent px-2 py-2 ${inline ? "" : "h-full min-h-0 flex-1"}`}
                            style={frameStyle}
                            onLoad={() => palette && frameRef.current?.contentWindow?.postMessage(themeMessage(palette), "*")}
                        />
                    ) : (
                        <div className="h-[120px]" />
                    )}
                    {inline && overflowX ? (
                        // 页面比对话列宽：直接说清楚怎么看到完整版，而不是让用户对着被挤扁的布局自己猜。
                        <div className="flex items-center gap-1.5 px-4 pt-1 pb-2 text-[11px] text-muted-foreground">
                            <span aria-hidden="true" className="icon-[solar--arrows-horizontal-linear] size-3.5 shrink-0" />
                            <span className="min-w-0 break-words">{t("html.wideHint")}</span>
                        </div>
                    ) : null}
                </>
            )}
            {pendingPrompt ? <PromptConfirmBar text={pendingPrompt} sending={sending} onConfirm={send} onCancel={clearPrompt} /> : null}
            {inline && enlarged ? (
                <EnlargedViewDialog title={title} onClose={() => setEnlarged(false)}>
                    <HtmlView document={view} deps={deps} surface="enlarged" />
                </EnlargedViewDialog>
            ) : null}
        </div>
    );
}