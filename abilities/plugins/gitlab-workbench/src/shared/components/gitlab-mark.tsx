/**
 * GitLab 官方标识（狐狸）。
 *
 * 用内联 SVG 而不是 `icon-[solar--gitlab-bold]`：Solar 里没有这个品牌图形，那个类名在宿主里
 * 渲染成空白方块（实机截图确认）。品牌标记必须用官方图形，所以这里直接画，`currentColor`
 * 跟随文字颜色。
 */
export function GitLabMark({ className }: { className?: string }) {
    return (
        <svg viewBox="0 0 24 24" role="img" aria-label="GitLab" className={className} fill="currentColor" xmlns="http://www.w3.org/2000/svg">
            <path d="M12 21.42 22.32 9.6h-7.2L12 21.42z" opacity="0.35" />
            <path d="M12 21.42 5.88 9.6H1.68L12 21.42z" opacity="0.35" />
            <path d="M12 21.42 1.68 9.6 4.2 1.8a.6.6 0 0 1 1.14 0L8.1 9.6h7.8l2.76-7.8a.6.6 0 0 1 1.14 0l2.52 7.8L12 21.42z" />
        </svg>
    );
}
