import type { ReactElement } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

/**
 * 模型回复的渲染。
 *
 * 宿主的 `@vetta-org/theme-ui/plugin-ui` 没有对外开放 Markdown 组件（那份清单是有意收窄的），
 * 所以这里用本地渲染器：GFM 表格与代码块都支持，样式走 Tailwind 的 `prose` 之外的最小规则，
 * 避免把宿主的排版语言复制一份。
 */
export function MarkdownText({ source, streaming, className }: { source: string; streaming: boolean; className?: string }): ReactElement {
    return (
        <div className={`side-chat-markdown ${className ?? ""}`} data-testid="markdown-text" data-streaming={streaming ? "true" : "false"}>
            <Markdown
                remarkPlugins={[remarkGfm]}
                components={{
                    p: ({ children }) => <p className="m-0 mb-1.5 last:mb-0 leading-relaxed">{children}</p>,
                    ul: ({ children }) => <ul className="m-0 mb-1.5 list-disc pl-4 last:mb-0">{children}</ul>,
                    ol: ({ children }) => <ol className="m-0 mb-1.5 list-decimal pl-4 last:mb-0">{children}</ol>,
                    li: ({ children }) => <li className="mb-0.5">{children}</li>,
                    code: ({ children }) => <code className="rounded bg-muted/70 px-1 py-0.5 font-mono text-[0.92em]">{children}</code>,
                    pre: ({ children }) => <pre className="m-0 mb-1.5 overflow-x-auto rounded-lg bg-muted/60 p-2 font-mono text-[11px] last:mb-0">{children}</pre>,
                    a: ({ children, href }) => (
                        <a href={href} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-2">
                            {children}
                        </a>
                    ),
                    table: ({ children }) => (
                        <div className="mb-1.5 overflow-x-auto">
                            <table className="border-collapse text-[11px]">{children}</table>
                        </div>
                    ),
                    th: ({ children }) => <th className="border-b border-border/50 px-1.5 py-1 text-left font-medium">{children}</th>,
                    td: ({ children }) => <td className="border-b border-border/25 px-1.5 py-1">{children}</td>,
                }}
            >
                {source}
            </Markdown>
        </div>
    );
}
