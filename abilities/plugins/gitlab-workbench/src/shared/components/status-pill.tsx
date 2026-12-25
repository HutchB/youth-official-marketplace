/** Status dot + label for a pipeline, a job or a merge request state. */
const TONE_CLASS = {
    ok: "bg-emerald-500",
    failed: "bg-red-500",
    running: "bg-sky-500",
    neutral: "bg-muted-foreground/50",
} as const;

export type PillTone = keyof typeof TONE_CLASS;

/** A small colored dot with a word next to it; the dot is decorative, the word carries meaning. */
export function StatusPill({ tone, label }: { tone: PillTone; label: string }) {
    return (
        <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground">
            <span aria-hidden="true" className={`size-1.5 rounded-full ${TONE_CLASS[tone]}`} />
            <span className="truncate">{label}</span>
        </span>
    );
}
