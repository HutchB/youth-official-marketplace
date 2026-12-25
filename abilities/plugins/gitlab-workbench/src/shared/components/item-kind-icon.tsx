import { cn } from "@vetta-org/ui";
import type { ItemKind, ItemState } from "../../domain/work-item";

/** Kind + state as one icon, matching how the GitHub plugin marks rows. */
export function ItemKindIcon({ kind, state }: { kind: ItemKind; state: ItemState }) {
    if (kind === "mr") {
        return (
            <span
                aria-hidden="true"
                className={cn(
                    "icon-[solar--git-pull-request-linear] size-4",
                    state === "merged" ? "text-violet-500" : state === "closed" ? "text-red-500" : "text-emerald-600 dark:text-emerald-400",
                )}
            />
        );
    }
    return (
        <span
            aria-hidden="true"
            className={cn(
                "icon-[solar--clipboard-list-linear] size-4",
                state === "closed" ? "text-red-500" : "text-sky-600 dark:text-sky-400",
            )}
        />
    );
}

/** A pill for the pipeline state; `null` renders nothing. */
export function CiBadge({ status }: { status?: string }) {
    if (!status) return null;
    const tone =
        status === "success"
            ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
            : status === "failed"
              ? "bg-red-500/12 text-red-600 dark:text-red-400"
              : status === "running" || status === "pending"
                ? "bg-sky-500/12 text-sky-600 dark:text-sky-400"
                : "bg-muted text-muted-foreground";
    const icon =
        status === "success"
            ? "icon-[solar--check-circle-linear]"
            : status === "failed"
              ? "icon-[solar--close-circle-linear]"
              : status === "running"
                ? "icon-[solar--refresh-linear]"
                : "icon-[solar--clock-circle-linear]";
    return (
        <span className={cn("inline-flex items-center gap-0.5 rounded-full px-1.5 py-px text-[10px] leading-4", tone)}>
            <span aria-hidden="true" className={cn(icon, "size-3")} />
        </span>
    );
}

/** A label chip coloured by the label's own colour. */
export function LabelChip({ label }: { label: { name: string; color?: string } }) {
    return (
        <span className="inline-flex items-center gap-1 rounded-full bg-muted px-1.5 py-px text-[10px] leading-4 text-muted-foreground">
            <span aria-hidden="true" className="size-1.5 rounded-full" style={{ backgroundColor: label.color ?? "#8b8f9a" }} />
            {label.name}
        </span>
    );
}
