import { useTranslation } from "@vetta-org/plugin-sdk";
import { useEffect, useState } from "react";
import { fetchIssue } from "../../../domain/issues";
import { fetchMergeRequest } from "../../../domain/merge-requests";
import { itemFromIssue, itemFromMr, type WorkItem } from "../../../domain/work-item";
import { PluginDialog } from "../../../shared/components/plugin-dialog";
import { ItemKindIcon } from "../../../shared/components/item-kind-icon";
import type { WorkbenchDeps } from "../../../shared/state/workbench-deps";
import { useStoreState } from "../../../shared/state/use-store-state";

/**
 * 预览浮层。
 *
 * 面板矩形内不能 portal 到 body，所以真正的浮层由 global slot 承载：调用方只写「要看哪一条」，
 * 这里把它取成一行并画出与 GitHub 插件同形的预览卡（标题 / 元信息 / 两个动作）。
 */
export function ProjectPreviewHost({ deps }: { deps: WorkbenchDeps }) {
    const { t } = useTranslation();
    const state = useStoreState(deps.store);
    const preview = state.preview;
    const [item, setItem] = useState<WorkItem | null>(null);
    const [error, setError] = useState<unknown>(null);

    useEffect(() => {
        if (!preview) {
            setItem(null);
            setError(null);
            return;
        }
        let live = true;
        setError(null);
        void fetchMergeRequest(deps.client, preview.host, preview.project, preview.iid)
            .then((row) => {
                if (live) setItem(itemFromMr(preview.host, preview.project, row));
            })
            .catch((reason: unknown) => {
                if (live) setError(reason);
            });
        void fetchIssue;
        return () => {
            live = false;
        };
    }, [deps.client, preview]);

    if (!preview) return null;

    return (
        <PluginDialog title={t("preview.title.mr")} onClose={() => deps.store.openPreview(null)} footer={
            <>
                <button
                    type="button"
                    onClick={() => {
                        deps.store.openProject(`${preview.host}:${preview.project}`);
                        deps.openWorkbench();
                        deps.store.openPreview(null);
                    }}
                    className="rounded-md bg-primary px-2.5 py-1 text-[12px] font-medium text-primary-foreground hover:bg-primary/90"
                >
                    {t("preview.openInWorkbench")}
                </button>
                <button type="button" onClick={() => deps.store.openPreview(null)} className="rounded-md px-2.5 py-1 text-[12px] text-muted-foreground hover:bg-accent">
                    {t("common.close")}
                </button>
            </>
        }>
            {error ? <p className="m-0 text-[12px] text-destructive">{error instanceof Error ? error.message : String(error)}</p> : null}
            {item ? (
                <div className="flex items-start gap-2.5">
                    <span className="pt-0.5">
                        <ItemKindIcon kind={item.kind} state={item.state} />
                    </span>
                    <div className="min-w-0 flex-1">
                        <p className="m-0 text-[13px] leading-snug font-medium">
                            {item.title} <span className="font-normal tabular-nums text-muted-foreground">!{item.number}</span>
                        </p>
                        <p className="m-0 mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                            <span className="truncate">{item.repo}</span>
                            {item.author ? <span>· @{item.author}</span> : null}
                        </p>
                    </div>
                </div>
            ) : (
                <p className="m-0 text-[12px] text-muted-foreground">{t("mr.loading")}</p>
            )}
        </PluginDialog>
    );
}
