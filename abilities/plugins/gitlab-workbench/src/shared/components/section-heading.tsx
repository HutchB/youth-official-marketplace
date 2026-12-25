import type { ReactNode } from "react";

/** A small uppercase-ish section label with an optional count and right-side action. */
export function SectionHeading({ title, count, action }: { title: string; count?: number; action?: ReactNode }) {
    return (
        <div className="flex items-center gap-2 px-2 pt-4 pb-1.5">
            <h3 className="m-0 text-xs font-medium text-muted-foreground">{title}</h3>
            {count !== undefined && count > 0 ? <span className="text-[11px] tabular-nums text-muted-foreground/70">{count}</span> : null}
            {action ? <div className="ml-auto">{action}</div> : null}
        </div>
    );
}
