import type { MesHomeTodo } from "../../../domain/mes-types.js";
import type { Translate } from "../../../shared/plugin-deps.js";
import { OverviewPanel } from "./overview-panel.js";

const TODO_ICON: Record<string, string> = {
	PURCHASE_AUDIT: "icon-[solar--cart-large-2-linear]",
	DOC_AUDIT: "icon-[solar--clipboard-list-linear]",
	FEEDBACK_AUDIT: "icon-[solar--pen-new-square-linear]",
	REPAIR_TODO: "icon-[solar--settings-linear]",
};

/** 今日待办：来自 MES 首页待办清单，点击跳转对应处理页。 */
export function TodosPanel({
	todos,
	t,
	onOpen,
}: {
	todos: readonly MesHomeTodo[];
	t: Translate;
	onOpen: (path?: string) => Promise<void>;
}) {
	return (
		<OverviewPanel title={t("dashboard.todos")} caption={t("dashboard.todosSub")}>
			{todos.length === 0 ? (
				<div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 pb-8 pt-4 text-center">
					<span className="icon-[solar--checklist-linear] text-xl text-muted-foreground opacity-50" />
					<p className="text-[12px] text-muted-foreground">{t("dashboard.todosEmpty")}</p>
				</div>
			) : (
				<div className="grid grid-cols-1 gap-0.5 px-2 pb-2 pt-1.5 md:grid-cols-2">
					{todos.map((todo, index) => (
						<button
							key={`${todo.type ?? "todo"}-${index}`}
							type="button"
							onClick={() => void onOpen(todo.path)}
							className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-muted"
						>
							<span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
								<span className={`${TODO_ICON[todo.type ?? ""] ?? "icon-[solar--clipboard-check-linear]"} text-sm`} />
							</span>
							<span className="shrink-0 text-[12px] font-semibold text-foreground">{todo.title}</span>
							{todo.extra ? (
								<span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">{todo.extra}</span>
							) : (
								<span className="flex-1" />
							)}
							{typeof todo.count === "number" && todo.count > 0 ? (
								<span className="shrink-0 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-accent-foreground">
									{todo.count}
								</span>
							) : null}
						</button>
					))}
				</div>
			)}
		</OverviewPanel>
	);
}
