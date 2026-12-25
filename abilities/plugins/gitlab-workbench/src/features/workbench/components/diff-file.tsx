import { useTranslation } from "@vetta-org/plugin-sdk";
import { cn } from "@vetta-org/ui";
import { useMemo, useState, type ReactElement } from "react";
import type { FileDiff } from "../../../domain/merge-requests";
import { diffStat, parseUnifiedDiff } from "../../../domain/unified-diff";
import { highlightToHtml, languageOf } from "../services/syntax-highlight";

/**
 * 一个文件的变更块：默认收起，只露文件名与 `+新增 / −删除`；点击标题展开成带行号、
 * 逐行高亮的 unified diff。
 *
 * 与 GitHub 插件的文件列表同一目标：先让人扫一眼改了哪些文件，再按需点开看代码。
 * 语法高亮走行内样式（见 services/syntax-highlight），不会把主题类漏进宿主页面。
 */
export function DiffFile({ file, onOpen }: { file: FileDiff; onOpen?: (path: string) => void }): ReactElement {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const hunks = useMemo(() => parseUnifiedDiff(file.diff), [file.diff]);
    const stat = useMemo(() => diffStat(hunks), [hunks]);
    const path = file.new_path || file.old_path;
    const language = useMemo(() => languageOf(path), [path]);

    return (
        <div data-diff-file="" className="group overflow-hidden rounded-lg border border-border/40 bg-card/40">
            <div className="flex w-full items-center gap-1.5 px-2 py-1 font-mono text-[11px] text-muted-foreground hover:bg-accent/40">
                <button
                    type="button"
                    onClick={() => setOpen((value) => !value)}
                    aria-expanded={open}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <span aria-hidden="true" className={cn("icon-[solar--alt-arrow-down-linear] size-3 shrink-0 transition-transform", open ? "" : "-rotate-90")} />
                    <span className="min-w-0 flex-1 truncate" title={path}>
                        {path}
                    </span>
                </button>
                <span className="shrink-0 text-emerald-600 tabular-nums dark:text-emerald-400">+{stat.added}</span>
                <span className="shrink-0 text-red-600 tabular-nums dark:text-red-400">−{stat.removed}</span>
                {/* 每个文件单独给一个外部打开入口：与展开按钮分开，避免嵌套按钮吞掉点击。 */}
                {onOpen ? (
                    <button
                        type="button"
                        aria-label={`在 GitLab 中打开 ${path}`}
                        title={`在 GitLab 中打开 ${path}`}
                        onClick={() => onOpen(path)}
                        className="ml-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded text-muted-foreground opacity-60 hover:bg-accent hover:text-foreground hover:opacity-100"
                    >
                        <span aria-hidden="true" className="icon-[solar--square-arrow-right-up-linear] size-3" />
                    </button>
                ) : null}
            </div>
            {open ? (
                <div className="max-h-[34rem] overflow-auto border-t border-border/40 font-mono text-[11px] leading-relaxed">
                    {hunks.length ? (
                        hunks.map((hunk, hunkIndex) => (
                            <div key={hunkIndex}>
                                <div className="sticky top-0 z-[1] bg-muted/90 px-2 py-0.5 text-[10px] text-muted-foreground backdrop-blur-sm">{hunk.header}</div>
                                {hunk.lines.map((line, lineIndex) => (
                                    <div
                                        key={lineIndex}
                                        data-kind={line.kind}
                                        className={cn(
                                            "flex border-l-2",
                                            line.kind === "add"
                                                ? "border-emerald-500 bg-emerald-500/15"
                                                : line.kind === "remove"
                                                  ? "border-red-500 bg-red-500/15"
                                                  : "border-transparent",
                                        )}
                                    >
                                        <span className="w-9 shrink-0 select-none px-1 text-right text-muted-foreground/40 tabular-nums">{line.oldNumber ?? ""}</span>
                                        <span className="w-9 shrink-0 select-none px-1 text-right text-muted-foreground/40 tabular-nums">{line.newNumber ?? ""}</span>
                                        <span
                                            aria-hidden="true"
                                            className={cn(
                                                "w-3 shrink-0 select-none text-center font-semibold",
                                                line.kind === "add" ? "text-emerald-600 dark:text-emerald-400" : line.kind === "remove" ? "text-red-600 dark:text-red-400" : "text-muted-foreground/30",
                                            )}
                                        >
                                            {line.kind === "add" ? "+" : line.kind === "remove" ? "-" : " "}
                                        </span>
                                        <span
                                            className={cn(
                                                "min-w-0 flex-1 whitespace-pre pr-2",
                                                line.kind === "add" ? "text-emerald-950 dark:text-emerald-50" : line.kind === "remove" ? "text-red-950 dark:text-red-50" : "text-foreground/85",
                                            )}
                                            // hljs 已对源码做转义，这里只把 token 类名换成行内颜色。
                                            dangerouslySetInnerHTML={{ __html: highlightToHtml(line.text, language) }}
                                        />
                                    </div>
                                ))}
                            </div>
                        ))
                    ) : (
                        <p className="m-0 px-2 py-1 text-[11px] text-muted-foreground">{t("diff.empty")}</p>
                    )}
                </div>
            ) : null}
        </div>
    );
}
