import { useTranslation } from "@vetta-org/plugin-sdk";
import { useMemo, useRef, useState } from "react";
import { buildHtmlDocument, themeMessage } from "../../../domain/html-document";
import type { GenerativeUiDeps } from "../../../shared/state/generative-ui-deps";
import { useHostPalette } from "../hooks/use-host-palette";
import { useHtmlBridge } from "../hooks/use-html-bridge";
import { useSandboxLibs } from "../hooks/use-sandbox-libs";
import { useSandboxTheme } from "../hooks/use-sandbox-theme";
import { usePanelView } from "../services/panel-view-store";
import { HTML_SANDBOX } from "./html-view";
import { HtmlOpenWithMenu } from "./open-with-menu";
import { PaletteProbe } from "./palette-probe";
import { PromptConfirmBar } from "./prompt-confirm-bar";

/**
 * 右侧活动面板里展示「在右侧面板打开」的沙箱视图：同一个沙箱模型（opaque origin +
 * CSP），铺满面板高度，主题切换照常推进。还没有打开过视图时显示空态。
 */
export function HtmlPanelView({ deps }: { deps: GenerativeUiDeps }) {
    const { t } = useTranslation();
    const view = usePanelView();
    const probeRef = useRef<HTMLDivElement>(null);
    const frameRef = useRef<HTMLIFrameElement>(null);
    const palette = useHostPalette(probeRef);
    const { pendingPrompt, clearPrompt } = useHtmlBridge(frameRef);
    const libs = useSandboxLibs(view?.libs, (error) => deps.notify({ message: t("error.libs"), error }));
    const [sending, setSending] = useState(false);
    const basePalette = useSandboxTheme(frameRef, palette);
    const srcDoc = useMemo(
        () => (view && basePalette && libs ? buildHtmlDocument(view.html, basePalette, libs) : null),
        [view, basePalette, libs],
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

    if (!view) {
        return (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-6 text-center">
                <span aria-hidden="true" className="icon-[solar--code-square-linear] size-8 text-muted-foreground/60" />
                <p className="text-[13px] font-medium text-foreground/80">{t("panel.empty")}</p>
                <p className="max-w-64 text-[12px] leading-5 text-muted-foreground">{t("panel.emptyHint")}</p>
            </div>
        );
    }

    const title = view.title ?? t("html.untitled");

    return (
        <div className="flex h-full min-h-0 w-full flex-col">
            <PaletteProbe probeRef={probeRef} />
            <div className="flex items-center gap-2 px-4 pt-3 pb-2">
                <span aria-hidden="true" className="icon-[solar--code-square-linear] size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">{title}</span>
                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground" title={t("html.sandboxHint")}>
                    <span aria-hidden="true" className="icon-[solar--shield-check-linear] size-3.5" />
                    {t("html.sandbox")}
                </span>
                {deps.openWith ? (
                    <HtmlOpenWithMenu
                        documentTitle={view.title}
                        srcDoc={srcDoc}
                        api={deps.openWith}
                        notify={deps.notify}
                    />
                ) : null}
            </div>
            <div className="relative min-h-0 w-full flex-1">
                {/* iframe 在多数引擎里不吃 flex 拉伸：绝对定位铺满父高度。 */}
                {srcDoc ? (
                    <iframe
                        ref={frameRef}
                        title={title}
                        sandbox={HTML_SANDBOX}
                        referrerPolicy="no-referrer"
                        srcDoc={srcDoc}
                        className="absolute inset-0 h-full w-full border-0 bg-background"
                        onLoad={() => palette && frameRef.current?.contentWindow?.postMessage(themeMessage(palette), "*")}
                    />
                ) : (
                    <div className="h-full w-full" aria-hidden="true" />
                )}
            </div>
            {pendingPrompt ? <PromptConfirmBar text={pendingPrompt} sending={sending} onConfirm={send} onCancel={clearPrompt} /> : null}
        </div>
    );
}