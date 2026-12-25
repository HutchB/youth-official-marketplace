import { useTranslation } from "@vetta-org/plugin-sdk";

/**
 * 「预览 / 源码」二选一，视觉沿用宿主 Markdown 代码块的同款分段控件：
 * 两个模式名始终同时可见，当前模式用底色标出。
 */
export function ViewModeToggle({ source, onChange }: { source: boolean; onChange: (source: boolean) => void }) {
    const { t } = useTranslation();
    const labels = { preview: t("html.preview"), source: t("html.source") };
    return (
        <span
            role="group"
            aria-label={t("html.viewMode")}
            className="flex shrink-0 items-center gap-px rounded-md bg-muted-foreground/10 p-px"
        >
            {[false, true].map((nextSource) => {
                const active = source === nextSource;
                return (
                    <button
                        key={String(nextSource)}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChange(nextSource)}
                        className={`inline-flex h-[22px] cursor-pointer items-center rounded-[5px] px-1.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            active
                                ? "bg-background text-foreground shadow-sm"
                                : "text-muted-foreground hover:text-foreground"
                        }`}
                    >
                        {nextSource ? labels.source : labels.preview}
                    </button>
                );
            })}
        </span>
    );
}