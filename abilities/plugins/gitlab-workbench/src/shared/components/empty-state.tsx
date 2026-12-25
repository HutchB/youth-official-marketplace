import { useTranslation } from "@vetta-org/plugin-sdk";
import type { ReactNode } from "react";
import { GitLabMark } from "./gitlab-mark";

/**
 * A centred message with an illustration, an optional body and a stack of actions.
 *
 * The illustration is a soft disc behind the icon rather than a bare glyph: an empty column with
 * nothing but text reads like a broken page, and the disc gives it a deliberate shape at any width.
 */
export function EmptyState({
    title,
    children,
    action,
    actions,
    tone = "neutral",
}: {
    title: string;
    children?: ReactNode;
    /** Single action, kept for the short cases. */
    action?: ReactNode;
    /** Several actions, rendered as a wrapped row. */
    actions?: ReactNode;
    tone?: "neutral" | "warning";
}) {
    const { t } = useTranslation();
    const ring = tone === "warning" ? "bg-amber-500/10 text-amber-600 dark:text-amber-400" : "bg-muted/60 text-muted-foreground/70";
    return (
        <div className="flex flex-col items-center justify-center gap-2.5 px-6 py-10 text-center" role="status">
            <span aria-hidden="true" className={`flex size-12 items-center justify-center rounded-2xl ${ring}`}>
                {tone === "warning" ? (
                    <span aria-hidden="true" className="icon-[solar--danger-triangle-linear] size-6" />
                ) : (
                    <GitLabMark className="size-6" />
                )}
            </span>
            <p className="m-0 text-sm font-medium text-foreground">{title}</p>
            {children ? <p className="m-0 max-w-sm text-xs leading-relaxed text-muted-foreground">{children}</p> : null}
            {actions ? <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">{actions}</div> : null}
            {action && !actions ? <div className="mt-1">{action}</div> : null}
            <span className="sr-only">{t("common.emptyState")}</span>
        </div>
    );
}
