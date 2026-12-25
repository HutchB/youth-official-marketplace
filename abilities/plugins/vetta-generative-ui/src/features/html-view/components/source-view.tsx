import type { PluginNotifyOptions } from "@vetta-org/plugin-sdk";
import { useTranslation } from "@vetta-org/plugin-sdk";
import { useEffect, useMemo, useRef, useState } from "react";
import { type HtmlTokenKind, tokenizeHtmlLines } from "../../../domain/highlight-html";

const TOKEN_CLASS: Record<HtmlTokenKind, string> = {
    comment: "text-muted-foreground",
    doctype: "text-muted-foreground",
    tag: "text-emerald-700 dark:text-emerald-300",
    attr: "text-sky-700 dark:text-sky-300",
    string: "text-blue-800 dark:text-blue-300",
    punct: "text-foreground/70",
    text: "text-foreground",
    "css-selector": "text-purple-700 dark:text-purple-300",
    "css-property": "text-sky-700 dark:text-sky-300",
    "css-value": "text-foreground/90",
    "css-number": "text-blue-800 dark:text-blue-300",
};

/** Header action buttons match the host code block (28px hit area, quiet hover fill). */
const CODE_BUTTON_CLASS =
    "inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted-foreground/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * 源码视图：展示模型生成的原始 HTML（不含沙箱注入的基础样式、主题变量与桥接脚本），
 * 带语法高亮、行号、自动换行与复制。区段限高内部滚动，与宿主代码块一致。
 */
export function HtmlSourceView({
    source,
    notify,
}: {
    source: string;
    notify: (options: PluginNotifyOptions) => void;
}) {
    const { t } = useTranslation();
    const [wrapped, setWrapped] = useState(true);
    const [copied, setCopied] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    const displaySource = useMemo(() => source.replace(/\r\n?/gu, "\n").replace(/\n$/u, ""), [source]);
    const lines = useMemo(() => tokenizeHtmlLines(displaySource), [displaySource]);

    useEffect(() => {
        return () => clearTimeout(timer.current);
    }, []);
    useEffect(() => {
        setCopied(false);
    }, [source]);

    const copy = () => {
        const clipboard = navigator.clipboard;
        if (!clipboard?.writeText) {
            notify({ message: t("html.copyFailed"), error: new Error("Clipboard API unavailable") });
            return;
        }
        void clipboard.writeText(source).then(
            () => {
                setCopied(true);
                clearTimeout(timer.current);
                timer.current = setTimeout(() => setCopied(false), 1500);
            },
            (error: unknown) => notify({ message: t("html.copyFailed"), error }),
        );
    };

    return (
        <div className="overflow-hidden rounded-xl border border-border/60 bg-background">
            <div className="flex items-center justify-between gap-3 border-b border-border px-3 py-1 text-[12px] text-muted-foreground">
                <span className="flex min-w-0 items-center gap-1.5 font-mono text-[11px]">
                    <span className="truncate">HTML</span>
                    <span className="font-sans text-muted-foreground/60">
                        · {t("html.lineCount", { count: lines.length })}
                    </span>
                </span>
                <span className="flex shrink-0 items-center gap-0.5">
                    <button
                        type="button"
                        title={t("html.wrapLines")}
                        aria-label={t("html.wrapLines")}
                        aria-pressed={wrapped}
                        onClick={() => setWrapped((previous) => !previous)}
                        className={`${CODE_BUTTON_CLASS} ${wrapped ? "bg-muted-foreground/10 text-foreground" : ""}`}
                    >
                        <svg
                            width="15"
                            height="15"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                        >
                            <path d="M4 6h16" />
                            <path d="M4 12h12a3 3 0 1 1 0 6h-2" />
                            <path d="m16 16-2 2 2 2" />
                            <path d="M4 18h4" />
                        </svg>
                    </button>
                    <button
                        type="button"
                        title={copied ? t("html.copied") : t("html.copySource")}
                        aria-label={copied ? t("html.copied") : t("html.copySource")}
                        onClick={copy}
                        className={CODE_BUTTON_CLASS}
                    >
                        <span
                            aria-hidden="true"
                            className={`${copied ? "icon-[solar--check-circle-linear]" : "icon-[solar--copy-linear]"} size-4`}
                        />
                    </button>
                </span>
            </div>
            <div className="max-h-96 overflow-auto py-2 font-mono text-[12px] leading-[1.65]">
                {lines.map((tokens, lineIndex) => (
                    <div key={lineIndex} className={wrapped ? "flex" : "flex min-w-max"}>
                        <span
                            aria-hidden="true"
                            className="w-9 shrink-0 select-none pr-3 text-right text-[11px] tabular-nums text-muted-foreground/40"
                        >
                            {lineIndex + 1}
                        </span>
                        <span
                            className={
                                wrapped
                                    ? "min-w-0 flex-1 whitespace-pre-wrap [overflow-wrap:anywhere]"
                                    : "whitespace-pre"
                            }
                        >
                            {tokens.length === 0
                                ? " "
                                : tokens.map((token, tokenIndex) => (
                                      <span key={tokenIndex} className={TOKEN_CLASS[token.kind]}>
                                          {token.value}
                                      </span>
                                  ))}
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
}