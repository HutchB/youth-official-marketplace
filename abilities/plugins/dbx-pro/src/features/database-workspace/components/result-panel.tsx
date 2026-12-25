/**
 * 结果区 — 查询返回的表格、加载状态与错误视图。
 *
 * 加载状态仅在此处展示：加载环 + 已耗时 + 停止执行按钮。
 * 结果网格自带工具栏（顶）与分页栏（底），此处不再重复展示状态条。
 *
 * 版式对齐设计稿：面板头是常驻的 PaneHeader（h-9），下方才是网格 / 空态 / 错误态。
 */

import { useEffect, useRef, useState, type JSX } from "react";
import { ResultGrid } from "./result-grid";
import { SendToAiDialog } from "./send-to-ai-dialog";
import { useWorkbench } from "../hooks/use-workbench";
import { buildResultVizPrompt, buildResultAnalysisPrompt } from "../../../shared/ai/send-context";
import { formatTableRef, parseTableRef } from "../services/sql-table-ref";
import { WriteResultView } from "./write-result-view";

/** onCollapse：面板头的「收起结果面板」按钮；不传则不渲染该按钮。 */
export function ResultPanel({ onCollapse }: { onCollapse?: () => void }): JSX.Element {
	const { state, cancelExecution, goToResultPage, settings, updateSettings, refreshTotalCount, runTabSql } = useWorkbench();
	const activeTab = state.tabs.find((t) => t.id === state.activeTabId) ?? state.tabs[0];
	const result = activeTab?.result;
	const [elapsed, setElapsed] = useState(0);
	const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
	const [vizDialog, setVizDialog] = useState<{ open: boolean; prompt: string }>({ open: false, prompt: "" });
	const [analysisDialog, setAnalysisDialog] = useState<{ open: boolean; prompt: string }>({ open: false, prompt: "" });
	const [aiMenuOpen, setAiMenuOpen] = useState(false);

	/** 结果来源表：从 SQL 的 FROM 子句浅解析，解析不出则回落到连接名。 */
	const sourceLabel = formatTableRef(parseTableRef(activeTab?.sql)) || (activeTab?.connectionName ?? "");
	/** 只读连接：面板头显示「只读连接」标记（连接配置的 read_only）。 */
	const readOnlyConnection =
		state.connections.find((c) => c.name === activeTab?.connectionName)?.read_only === true;

	/** 完整结果行数：优先 rowCount（完整查询返回），次选 totalCount（数据库统计），最后退回当前页行数。
	 *  —— 不要传 result.rows.length（只是分页当前页，默认 50 行）。 */
	const fullRowCount = result?.rowCount
		?? (result?.totalCount ?? 0)
		?? result?.rows.length
		?? 0;

	const hasResult = result?.ok === true;
	/** 写 / DDL 结果：引擎返回 ok 但没有结果集（columns/rows 恒为空），必须单独渲染成功态。 */
	const writeResult =
		hasResult &&
		result.columns.length === 0 &&
		result.rows.length === 0 &&
		(result.writeExecuted === true || result.kind === "write" || result.kind === "ddl");
	/** 有可分析的结果集（写 / DDL 没有列，AI 分析入口对它置灰）。 */
	const hasResultSet = hasResult && !writeResult;

	/** "AI 可视化：看板/大屏" —— 构造 prompt 调宿主 AI。 */
	function openVizDialog(intent: "dashboard" | "screen"): void {
		if (!result?.ok || !activeTab?.connectionName) return;
		const prompt = buildResultVizPrompt(
			activeTab.connectionName,
			activeTab.sql ?? "",
			intent,
			result.columns,
			fullRowCount,
		);
		setVizDialog({ open: true, prompt });
		setAiMenuOpen(false);
	}

	/** "AI 分析结果" —— 通用数据分析 prompt。 */
	function openAnalysisDialog(): void {
		if (!result?.ok || !activeTab?.connectionName) return;
		const prompt = buildResultAnalysisPrompt(
			activeTab.connectionName,
			activeTab.sql ?? "",
			result.columns,
			fullRowCount,
			result.rows.length,
		);
		setAnalysisDialog({ open: true, prompt });
		setAiMenuOpen(false);
	}

	useEffect(() => {
		if (activeTab?.isRunning) {
			setElapsed(0);
			// 1s tick 足够展示耗时变化，避免 100ms 高频触发整块 ResultPanel re-render 导致卡顿
			timerRef.current = setInterval(() => setElapsed((e) => e + 1000), 1000);
		} else {
			if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
		}
		return () => { if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; } };
	}, [activeTab?.isRunning]);

	return (
		<div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-surface">
			{/* 面板头 —— 设计稿 PaneHeader：h-9 + 发丝下缘 + surface-raised。
			    常驻渲染：加载中 / 空态 / 错误态下同样保留，右栏 AI 入口无结果时置灰。 */}
			<div className="flex h-9 shrink-0 items-center gap-2 border-b border-border bg-surface-raised px-3">
				<span className="shrink-0 font-sans text-[13px] font-semibold tracking-tight whitespace-nowrap text-surface-foreground">
					结果
				</span>
				{sourceLabel ? (
					<span className="min-w-0 truncate font-mono text-[12px] whitespace-nowrap text-muted" title="结果来源">
						{sourceLabel}
					</span>
				) : null}
				{readOnlyConnection ? (
					<span
						className="shrink-0 rounded-chip border border-border bg-neutral-muted px-1.5 py-0.5 text-[12px] whitespace-nowrap text-muted"
						title="连接已标记为只读，不会执行写操作"
					>
						只读连接
					</span>
				) : null}
				<div className="relative ml-auto flex shrink-0 items-center gap-0.5">
					<button
						type="button"
						onClick={() => setAiMenuOpen((v) => !v)}
						disabled={!hasResultSet || !activeTab?.connectionName}
						className="flex h-6 items-center gap-1 rounded-control px-2 text-[12px] text-ai transition-colors hover:bg-ai-soft disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
						title={hasResultSet ? "AI 分析当前 SQL 结果集" : "执行查询后可做 AI 分析"}
					>
						<span className="icon-[lucide--sparkles] h-3 w-3" />
						AI 分析
						<span className={`icon-[lucide--chevron-down] h-3 w-3 transition-transform ${aiMenuOpen ? "rotate-180" : ""}`} />
					</button>
					{onCollapse ? (
						<button
							type="button"
							onClick={onCollapse}
							title="收起结果面板"
							aria-label="收起结果面板"
							className="dbx-icon-btn"
						>
							<span className="icon-[lucide--panel-bottom-close] h-3.5 w-3.5" />
						</button>
					) : null}
					{aiMenuOpen && (
						<>
							{/* 点击外部关闭 */}
							<div className="fixed inset-0 z-40" onClick={() => setAiMenuOpen(false)} />
							<div className="absolute top-full right-0 z-50 mt-1 w-64 rounded-card border border-border bg-popover p-1.5 shadow-popover">
								<button
									type="button"
									onClick={openAnalysisDialog}
									className="flex w-full items-start gap-2 rounded-control px-2 py-1.5 text-left transition-colors hover:bg-ai-soft"
								>
									<span className="icon-[lucide--sparkles] mt-0.5 h-3.5 w-3.5 shrink-0 text-ai" />
									<span className="min-w-0 flex-1">
										<span className="flex items-center gap-1.5">
											<span className="whitespace-nowrap text-[12px] font-medium text-surface-foreground">通用分析</span>
											<span className="rounded-chip border border-border bg-neutral-muted px-1 py-px font-mono text-[11px] tabular-nums whitespace-nowrap text-muted">
												{fullRowCount.toLocaleString()} 行
											</span>
										</span>
										<span className="mt-0.5 block text-[11px] leading-snug text-muted">总结趋势与异常，给出结论与下一步建议</span>
									</span>
								</button>
								<div className="my-1 h-px bg-border/60" />
								<button
									type="button"
									onClick={() => openVizDialog("dashboard")}
									className="flex w-full items-start gap-2 rounded-control px-2 py-1.5 text-left transition-colors hover:bg-ai-soft"
								>
									<span className="icon-[lucide--layout-dashboard] mt-0.5 h-3.5 w-3.5 shrink-0 text-ai" />
									<span className="min-w-0 flex-1">
										<span className="flex items-center gap-1.5">
											<span className="whitespace-nowrap text-[12px] font-medium text-surface-foreground">生成看板</span>
											<span className="rounded-chip border border-border bg-neutral-muted px-1 py-px text-[11px] whitespace-nowrap text-muted">浅色</span>
										</span>
										<span className="mt-0.5 block text-[11px] leading-snug text-muted">QuickBI 布局，适合汇报与日常监控</span>
									</span>
								</button>
								<button
									type="button"
									onClick={() => openVizDialog("screen")}
									className="flex w-full items-start gap-2 rounded-control px-2 py-1.5 text-left transition-colors hover:bg-link-soft"
								>
									<span className="icon-[lucide--monitor] mt-0.5 h-3.5 w-3.5 shrink-0 text-link" />
									<span className="min-w-0 flex-1">
										<span className="flex items-center gap-1.5">
											<span className="whitespace-nowrap text-[12px] font-medium text-surface-foreground">生成大屏</span>
											<span className="rounded-chip border border-border bg-neutral-muted px-1 py-px text-[11px] whitespace-nowrap text-muted">深色</span>
										</span>
										<span className="mt-0.5 block text-[11px] leading-snug text-muted">DataV 风格深色大屏，适合投屏展示</span>
									</span>
								</button>
								<div className="mt-1 border-t border-border/60 px-2 pt-1.5 pb-0.5 text-[11px] leading-snug text-faint">
									将把这条 SQL 与结果规模（行数 / 列数）发送给 AI 助手，不含数据行
								</div>
							</div>
						</>
					)}
				</div>
			</div>

			{/* 结果 / 加载 / 错误视图 */}
			<div className="flex min-h-0 flex-1 flex-col overflow-hidden">
				{/* 翻页时保留网格：只把分页栏置为「取数中」，不整屏回加载环 */}
				{activeTab?.isRunning && !result ? (
					<div className="flex h-full flex-col items-center justify-center gap-3 text-muted">
						<span className="icon-[lucide--loader] h-8 w-8 animate-spin text-warning" />
						<p className="text-[12px]">
							执行中 <span className="font-mono tabular-nums text-surface-foreground">{elapsed} ms</span>
						</p>
						{activeTab && (
							<button
								type="button"
								onClick={() => cancelExecution(activeTab.id)}
								className="h-7 rounded-control border border-danger/40 bg-danger-soft px-2.5 text-[12px] font-medium text-danger transition-colors hover:border-danger"
							>
								停止执行
							</button>
						)}
					</div>
				) : result ? (
					result.ok ? (
						writeResult ? (
							<WriteResultView
								kind={result.kind}
								command={result.command}
								affectedRows={result.affectedRows}
								elapsedMs={result.elapsedMs}
								connectionName={activeTab?.connectionName ?? undefined}
								note={result.note}
							/>
						) : (
							<ResultGrid
							columns={result.columns}
							rows={result.rows}
							totalRows={result.rowCount}
							connectionName={activeTab?.connectionName ?? undefined}
							sql={result.ranSql ?? activeTab?.sql}
							serverPaged={result.paged === true}
							serverPage={result.serverPage}
							serverPageSize={activeTab?.pageSize ?? settings.rowLimit}
							defaultPageSize={settings.rowLimit}
							serverTotalCount={result.totalCount}
							serverTotalStatus={result.totalCountStatus}
							pageLoading={activeTab?.isRunning === true}
							elapsedMs={result.elapsedMs}
							affectedRows={result.affectedRows}
							onRefresh={() => {
								const tabId = activeTab?.id;
								const base = result.ranSql ?? activeTab?.sql;
								if (tabId && base) void runTabSql(tabId, base, undefined, { mode: "server" });
							}}
							onLoadAll={async () => {
								const tabId = activeTab?.id;
								const tab = tabId ? state.tabs.find((t) => t.id === tabId) : null;
								if (!tabId || !tab?.result?.paged) return;
								try {
									let pageIndex = (tab.result.serverPage ?? 0) + 1;
									const pageSize = tab.pageSize ?? settings.rowLimit;
									let prevRows = tab.result.rows.length;
									while (prevRows >= pageSize) {
										// 用户可能点击停止按钮：cancelExecution 会把 isRunning 置为 false
										const still = state.tabs.find((t) => t.id === tabId);
										if (!still?.isRunning) break;
										await goToResultPage(tabId, pageIndex);
										// await 后再检查一次（cancelExecution 可能在这期间被调用）
										const still2 = state.tabs.find((t) => t.id === tabId);
										if (!still2?.isRunning) break;
										await new Promise((r) => setTimeout(r, 50));
										const freshTab = state.tabs.find((t) => t.id === tabId);
										prevRows = freshTab?.result?.rows.length ?? 0;
										pageIndex += 1;
									}
								} catch { /* 用户停止或引擎错误 */ }
							}}
							note={result.note}
							onCancelLoading={() => {
								if (activeTab) cancelExecution(activeTab.id);
							}}
							onPageChange={(pageIndex) => {
								if (activeTab) void goToResultPage(activeTab.id, pageIndex);
							}}
							onPageSizeChange={(pageSize) => {
								if (activeTab) void goToResultPage(activeTab.id, 0, pageSize);
							}}
							onSetDefaultPageSize={(pageSize) => {
								void updateSettings({ ...settings, rowLimit: pageSize });
								if (activeTab) void goToResultPage(activeTab.id, 0, pageSize);
							}}
							onRefreshTotalCount={() => {
								if (activeTab && result.ranSql) {
									void refreshTotalCount(activeTab.id, activeTab.connectionName ?? "", result.ranSql);
								}
							}}
							/>
						)
					) : (
						<div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
							<span className="icon-[lucide--alert-octagon] h-8 w-8 text-danger" />
							<p className="text-[12px] font-medium text-danger">执行失败</p>
							<pre className="max-h-[200px] max-w-full overflow-auto rounded-control border border-danger/40 bg-danger-soft px-3 py-2 font-mono text-[12px] leading-4 whitespace-pre-wrap text-danger">
								{result.error ?? "未知错误"}
							</pre>
						</div>
					)
				) : (
					<div className="flex h-full flex-col items-center justify-center gap-2 text-faint">
						<span className="icon-[lucide--table] h-8 w-8 opacity-60" />
						<p className="text-[12px]">执行查询后显示结果</p>
					</div>
				)}
			</div>

			{/* "AI 可视化" prompt 发送对话框 */}
			<SendToAiDialog
				open={vizDialog.open}
				prompt={vizDialog.prompt}
				onClose={() => setVizDialog((v) => ({ ...v, open: false }))}
			/>
			{/* "AI 分析结果" prompt 发送对话框 */}
			<SendToAiDialog
				open={analysisDialog.open}
				prompt={analysisDialog.prompt}
				onClose={() => setAnalysisDialog((v) => ({ ...v, open: false }))}
			/>
		</div>
	);
}
