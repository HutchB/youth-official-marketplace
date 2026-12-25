/** Skeletons that match the real row heights, so the column does not jump when data lands. */

export function InboxSkeleton({ rows = 5 }: { rows?: number }) {
    return (
        <div className="flex flex-col gap-0.5" aria-hidden="true">
            {Array.from({ length: rows }, (_, index) => (
                <div key={index} className="flex items-start gap-2.5 rounded-lg px-3 py-2">
                    <span className="mt-1 h-2 w-10 shrink-0 animate-pulse rounded-full bg-muted" />
                    <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <span className="h-3 w-3/4 animate-pulse rounded bg-muted" />
                        <span className="h-2 w-1/2 animate-pulse rounded bg-muted/70" />
                    </span>
                </div>
            ))}
        </div>
    );
}

/** The detail column while nothing is selected yet. */
export function DetailSkeleton() {
    return (
        <div className="flex flex-col gap-3 p-4" aria-hidden="true">
            <span className="h-3 w-1/3 animate-pulse rounded bg-muted" />
            <span className="h-5 w-4/5 animate-pulse rounded bg-muted" />
            <div className="flex gap-1.5">
                <span className="h-6 w-20 animate-pulse rounded-md bg-muted" />
                <span className="h-6 w-24 animate-pulse rounded-md bg-muted" />
            </div>
            <span className="mt-2 h-24 w-full animate-pulse rounded-xl bg-muted/60" />
            <span className="h-16 w-full animate-pulse rounded-xl bg-muted/60" />
        </div>
    );
}
