export function KeyValueBlock({ items }: { items: Array<{ label: string; value: string | number }> }) {
    return (
        <dl className="min-w-0 rounded-xl bg-muted/50 py-1.5">
            {items.map((item, index) => (
                <div key={`${item.label}-${index}`} className="flex min-w-0 items-baseline justify-between gap-4 px-4 py-2 text-sm">
                    <dt className="min-w-0 max-w-[45%] shrink-0 break-words text-muted-foreground">{item.label}</dt>
                    <dd className="min-w-0 text-right font-medium break-words text-foreground">{item.value}</dd>
                </div>
            ))}
        </dl>
    );
}
