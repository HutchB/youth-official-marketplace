import type { ReactElement } from "react";
import type { HostResultState, HostTaskState } from "../services/store";
import type { WorkbenchStore } from "../services/store";
import { Button } from "../../../shared/components/button";
import { FlowProgress } from "./flow-progress";

/** 宿主 AI 对话任务进度条：发给宿主对话后显示，完成后由对应面板渲染结果。 */
export function HostTaskBanner({ store, task }: { store: WorkbenchStore; task: HostTaskState | null }): ReactElement | null {
  if (!task) return null;
  if (task.status === "error") {
    return (
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-red-500/10 px-3.5 py-2.5 text-[12px] text-red-600 dark:text-red-400">
        <span className="min-w-0 flex-1">宿主 AI「{task.label}」失败：{task.error || "未返回结果"}。可在对应面板改用「插件内生成」直接完成。</span>
        <Button size="sm" variant="secondary" onClick={() => store.dismissHostTask()}>关闭</Button>
      </div>
    );
  }
  if (task.status === "done") return null;
  return (
    <div className="mb-3">
      <FlowProgress
        label={`宿主 AI 正在处理：${task.label}`}
        phase={task.status === "queued" ? "已加入宿主对话队列，等待当前回合结束后开始；完成后会自动渲染到插件面板" : "宿主 AI 已在对话中工作，完成后自动把结果渲染回插件面板"}
        progress={0.45}
        startedAt={task.startedAt}
        onCancel={() => store.dismissHostTask()}
        compact
      />
    </div>
  );
}

/** 渲染宿主对话返回的非结构化/结构化结果，保证「交给 AI」之后插件面板也能看到结果。 */
export function HostResultCard({ store, result }: { store: WorkbenchStore; result: HostResultState | null }): ReactElement | null {
  if (!result) return null;
  const items = result.items ?? [];
  return (
    <section className="rounded-xl bg-card p-4">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-[var(--vt-accent-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--vt-accent-ink)]">宿主 AI 结果</span>
        <b className="text-[14px] font-bold">{result.label}</b>
        <span className="text-[11px] text-muted-foreground">来自宿主对话，已自动渲染到插件面板</span>
        <span className="ml-auto flex items-center gap-1.5">
          <Button size="sm" variant="ghost" icon="copy" onClick={() => void store.copyText(result.text)}>复制全文</Button>
          <Button size="icon" variant="ghost" icon="close" title="关闭宿主 AI 结果" aria-label="关闭宿主 AI 结果" onClick={() => store.clearHostResult()} />
        </span>
      </div>
      {items.length ? (
        <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))]">
          {items.map((item, i) => (
            <div key={`${item.title}-${i}`} className="min-w-0 rounded-xl bg-[var(--vt-inset)] p-3">
              <div className="text-[12.5px] leading-snug font-bold break-words">
                <span className="mr-1.5 font-mono text-[11px] text-[var(--vt-accent-strong)]">{String(i + 1).padStart(2, "0")}</span>
                {item.title}
              </div>
              {item.body ? <p className="m-0 mt-1 text-[12px] leading-relaxed whitespace-pre-wrap break-words text-muted-foreground">{item.body}</p> : null}
            </div>
          ))}
        </div>
      ) : (
        <pre className="m-0 max-h-72 overflow-auto rounded-xl bg-[var(--vt-inset)] p-3 font-sans text-[12px] leading-relaxed whitespace-pre-wrap break-words">{result.text}</pre>
      )}
    </section>
  );
}
