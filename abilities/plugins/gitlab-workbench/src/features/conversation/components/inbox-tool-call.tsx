import { useTranslation } from "@vetta-org/plugin-sdk";
import type { PluginToolCallSlotProps } from "@vetta-org/plugin-sdk";
import { useMemo } from "react";
import type { RemoteTarget } from "../../../domain/instance";
import { StatusPill, type PillTone } from "../../../shared/components/status-pill";
import type { WorkbenchDeps } from "../../../shared/state/workbench-deps";

interface ToolItem {
    ref: string;
    host: string;
    title: string;
    waitingFor: string;
    action: string;
    project: string;
    url: string;
    reminders: number;
}

interface ToolPayload {
    ok?: boolean;
    total?: number;
    items?: ToolItem[];
    failures?: Array<{ host: string; message: string }>;
    error?: string;
}

const GROUP_TONE: Record<string, PillTone> = {
    review: "running",
    failed: "failed",
    assigned: "neutral",
    mentions: "neutral",
    other: "neutral",
};

/** `group/project!12` → project path and iid, so a click can open the right project. */
function targetOf(item: ToolItem): RemoteTarget | null {
    const project = item.project || /^(.*?)[!#]\d+$/.exec(item.ref)?.[1] || "";
    if (!project || !item.host) return null;
    return { host: item.host, path: project };
}

/**
 * What the `gitlab_inbox` tool call looks like in the conversation.
 *
 * The tool's JSON on its own tells the user nothing; here the same answer is a list they can scan
 * and click. Pending, failed and empty each say what is going on instead of showing a spinner
 * forever.
 */
export function InboxToolCall({ toolCall, deps }: PluginToolCallSlotProps & { deps: WorkbenchDeps }) {
    const { t } = useTranslation();
    const payload = useMemo<ToolPayload | null>(() => {
        if (!toolCall.result) return null;
        try {
            return JSON.parse(toolCall.result) as ToolPayload;
        } catch {
            return null;
        }
    }, [toolCall.result]);

    if (toolCall.status === "pending") {
        return (
            <div className="my-2 flex items-center gap-2 rounded-xl bg-muted/40 px-3 py-2 text-[12px] text-muted-foreground">
                <span aria-hidden="true" className="icon-[solar--refresh-linear] size-4 animate-spin" />
                {t("conversation.reading")}
            </div>
        );
    }
    if (toolCall.status === "cancelled") {
        return <div className="my-2 text-[12px] text-muted-foreground">{t("conversation.cancelled")}</div>;
    }
    if (toolCall.status === "error" || toolCall.isError || payload?.ok === false) {
        return (
            <div className="my-2 rounded-xl bg-destructive/10 px-3 py-2 text-[12px] text-destructive">
                {t("conversation.failed", { message: payload?.error ?? toolCall.result ?? "" })}
            </div>
        );
    }

    const items = payload?.items ?? [];
    const failures = payload?.failures ?? [];

    return (
        <section aria-label={t("conversation.title")} className="my-2 overflow-hidden rounded-2xl bg-muted/40">
            <header className="flex items-center gap-2 px-3 pt-2.5 pb-1">
                <span aria-hidden="true" className="icon-[solar--inbox-linear] size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-foreground">{t("conversation.title")}</span>
                <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                    {t("conversation.count", { count: payload?.total ?? items.length })}
                </span>
                <button
                    type="button"
                    onClick={() => deps.openWorkbench()}
                    className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                    {t("conversation.open")}
                </button>
            </header>

            {items.length ? (
                <ul className="m-0 flex list-none flex-col gap-0.5 px-1.5 pt-1 pb-2">
                    {items.map((item) => {
                        const resolved = targetOf(item);
                        return (
                            <li key={`${item.ref}-${item.title}`}>
                                <button
                                    type="button"
                                    onClick={() => resolved && deps.openProject(resolved)}
                                    className="flex w-full items-start gap-2 rounded-lg px-1.5 py-1.5 text-left hover:bg-accent/60"
                                >
                                    <StatusPill tone={GROUP_TONE[item.waitingFor] ?? "neutral"} label={t(`inbox.group.${item.waitingFor}`)} />
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-[12px] text-foreground">{item.title}</span>
                                        <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
                                            {item.ref}
                                            {item.reminders > 1 ? ` · ×${item.reminders}` : ""}
                                        </span>
                                    </span>
                                    <span
                                        role="link"
                                        tabIndex={-1}
                                        onClick={(event) => {
                                            event.stopPropagation();
                                            deps.openExternal(item.url);
                                        }}
                                        aria-label={t("common.openInGitlab")}
                                        className="mt-0.5 shrink-0 rounded p-0.5 text-muted-foreground hover:text-foreground"
                                    >
                                        <span aria-hidden="true" className="icon-[solar--square-arrow-right-up-linear] size-3.5" />
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <p className="m-0 px-3 pt-1 pb-3 text-[12px] text-muted-foreground">{t("conversation.empty")}</p>
            )}

            {failures.length ? (
                <p className="m-0 border-t border-border/40 px-3 py-1.5 text-[11px] text-amber-600 dark:text-amber-400">
                    {t("conversation.failures", { list: failures.map((failure) => failure.host).join(", ") })}
                </p>
            ) : null}
        </section>
    );
}
