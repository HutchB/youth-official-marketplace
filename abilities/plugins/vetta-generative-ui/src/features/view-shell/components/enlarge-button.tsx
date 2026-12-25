/**
 * 「放大查看」按钮。
 *
 * 常驻可见（不做 hover 才出现）：触摸屏没有 hover，藏起来就等于没有这个功能；
 * 用低透明度 + 悬停加深，既能被发现又不抢画面。
 */
export function EnlargeButton({ onExpand, label }: { onExpand: () => void; label: string }) {
    return (
        <button
            type="button"
            onClick={onExpand}
            title={label}
            aria-label={label}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-background/80 text-muted-foreground opacity-70 backdrop-blur transition-[opacity,color,background-color] hover:bg-accent hover:text-foreground hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
            <span aria-hidden="true" className="icon-[solar--maximize-square-2-linear] size-4" />
        </button>
    );
}
