/**
 * 连接编辑流程主体 — 模态弹窗与宿主侧边栏整页共用的三步流程。
 *
 * 三步流程：
 * 1. list   管理已有连接
 * 2. select 选择数据库类型（搜索 + 分类导航 + 宫格 / 列表视图）
 * 3. config 填写连接配置
 *
 * 本组件只渲染头部 / 内容 / 底部三段，不渲染遮罩与定位外壳：
 * - ConnectionEditorSheet 用遮罩 + 居中弹窗包裹，并传入 onClose 显示关闭按钮；
 * - ConnectionManagerView 直接整页挂载，侧边栏视图无「关闭」语义，不传 onClose。
 */

import { useState, useRef, useEffect, useCallback, type JSX } from "react";
import { getUi } from "../../../runtime-contract.ts";
import { ConnectionFields } from "./connection-fields";
import { ConnectionList } from "./connection-list";
import { useConnectionEditor } from "../hooks/use-connection-editor";
import { DB_TYPE_MANIFEST, type DbConnection, type DbType } from "../../../domain/connection-config";
import { isReadyDbType, tierReasonText } from "../../../domain/driver-tiers";
import { DatabaseTypeIcon } from "../../../shared/components/database-type-icon";
import { API_CATALOG_ENTRY } from "../services/connection-type-catalog";
import { useElementWidth } from "../../../shared/hooks/use-element-width";
import { PLUGIN_VERSION } from "../../../domain/plugin-version";

export interface ConnectionEditorFlowProps {
	/** 连接增 / 删 / 改后通知外层重载工作台（回传受影响连接名）。 */
	onChange?: (name?: string) => void;
	/** 传入时头部显示关闭按钮（模态场景）；侧边栏整页不传。 */
	onClose?: () => void;
	/** 侧边栏整页场景：列表步显示返回总览按钮（模态不显示）。 */
	onExit?: () => void;
	/**
	 * 整页模式的状态位：由 ConnectionManagerView 探测引擎后传入。
	 * 标题与引擎状态共用一行，避免再叠一层「数据库工作台」标题条。
	 */
	engine?: { label: string; version: string | null; tone: string };
	/**
	 * 打开流程的初始页面：list 管理已有数据源（默认），new 直接进入数据库类型选择。
	 * 顶栏「新建数据源」直接进 new，避免用户点了新建还要再点一次。
	 */
	initialStep?: "list" | "new";
	/** 作为独立工作台的一级模块渲染：去掉与外壳重复的 eyebrow 与大标题。 */
	embedded?: boolean;
}

type DialogStep = "list" | "select" | "config";
type ViewMode = "grid" | "list";

interface Category {
	key: string;
	label: string;
	types: typeof DB_TYPE_MANIFEST;
}

const RELATIONAL_TYPES = ["mysql", "postgres", "mariadb", "sqlite", "sqlserver", "oracle", "db2"];
const NOSQL_TYPES = ["mongodb", "redis", "elasticsearch", "cassandra", "neo4j"];
const ANALYTICS_TYPES = ["clickhouse", "snowflake", "bigquery", "doris", "starrocks"];

export function ConnectionEditorFlow({ onChange, onClose, onExit, engine, initialStep = "list", embedded = false }: ConnectionEditorFlowProps): JSX.Element {
	/** 整页（宿主侧边栏）与模态弹窗共用流程主体，只有整页才渲染工作台级标题。 */
	const isPage = !onClose;
	const flowRef = useRef<HTMLDivElement>(null);
	const flowWidth = useElementWidth(flowRef);
	// 0 = 首帧未测量，按宽屏处理，避免闪一下窄布局
	const compact = flowWidth > 0 && flowWidth < 640;
	const typeColumns = compact ? 1 : flowWidth > 0 && flowWidth < 900 ? 2 : 3;
	const editor = useConnectionEditor({ onChange });
	const [step, setStep] = useState<DialogStep>(initialStep === "new" ? "select" : "list");
	const startedNewRef = useRef(false);
	useEffect(() => {
		if (initialStep !== "new" || startedNewRef.current) return;
		startedNewRef.current = true;
		editor.startNew();
	}, [initialStep]);
	const [chosenDbType, setChosenDbType] = useState<DbType | null>(null);
	const [searchQuery, setSearchQuery] = useState("");
	const [viewMode, setViewMode] = useState<ViewMode>("grid");
	const [selectedCategory, setSelectedCategory] = useState<string>("relational");
	/** 批量诊断运行中；false 时 result 里保留上次结果供展示。 */
	const [diagnoseRunning, setDiagnoseRunning] = useState(false);
	const [diagnoseResult, setDiagnoseResult] = useState<{ ok: number; fail: number; total: number } | null>(null);
	const contentRef = useRef<HTMLDivElement>(null);
	const categoryRefs = useRef<Record<string, HTMLDivElement | null>>({});
	// 点击左侧分类走的是平滑滚动：滚动期间的 scroll 事件不参与反算，
	// 否则滚不到顶部的末尾分类会被 scroll-spy 立刻改回上一项（左右不同步的主因）。
	const suppressSpyRef = useRef(false);
	const spySettleTimerRef = useRef<number | null>(null);

	// 从列表页进入新建流程
	function handleCreateNew(): void {
		editor.startNew();
		setStep("select");
	}

	// 从列表页进入编辑流程
	function handleEdit(conn: DbConnection): void {
		editor.startEdit({ ...conn });
		setChosenDbType(conn.db_type);
		setStep("config");
	}

	// 复制为新数据源：生成新 id + 名字加「副本」+ 清空密码，走新建流程
	function handleDuplicate(conn: DbConnection): void {
		const copied: DbConnection = {
			...conn,
			id: `${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`,
			name: `${conn.name} 副本`,
			password: "",
		};
		editor.startNew();
		editor.setEditing(copied);
		setChosenDbType(conn.db_type);
		setStep("config");
	}

	// 从类型选择进入配置
	function handleSelectDbType(dbType: DbType): void {
		setChosenDbType(dbType);
		editor.setDbType(dbType);
		setStep("config");
	}

	// 返回列表（放弃当前草稿，hook 内部回滚未落盘的新建连接）
	function handleBackToList(): void {
		editor.back();
		setStep("list");
	}

	// 返回类型选择
	function handleBackToSelect(): void {
		setStep("select");
	}

	// 保存成功后 hook 已把草稿清空并退回列表态，流程页同步回列表
	async function handleSave(): Promise<void> {
		const ok = await editor.save();
		if (ok) setStep("list");
	}

	// 批量诊断：对所有已保存连接逐个跑连通性测试，汇总展示
	async function handleDiagnoseAll(): Promise<void> {
		if (diagnoseRunning) return;
		if (editor.connections.length === 0) {
			getUi()?.notify?.({ message: "还没有已保存的数据源，无法诊断。", variant: "info" });
			return;
		}
		setDiagnoseRunning(true);
		setDiagnoseResult(null);
		try {
			const summary = await editor.diagnoseAll();
			setDiagnoseResult({ ok: summary.ok, fail: summary.fail, total: summary.total });
		} catch (err) {
			getUi()?.notify?.({ message: `诊断失败: ${err instanceof Error ? err.message : String(err)}`, variant: "error" });
		} finally {
			setDiagnoseRunning(false);
		}
	}

	// 切换分类（滚动到对应位置）
	const handleCategoryClick = useCallback((categoryKey: string) => {
		setSelectedCategory(categoryKey);
		// 锁住反向同步：平滑滚动结束前不让 scroll-spy 覆盖刚点选的分类
		suppressSpyRef.current = true;
		if (spySettleTimerRef.current !== null) window.clearTimeout(spySettleTimerRef.current);
		spySettleTimerRef.current = window.setTimeout(() => {
			suppressSpyRef.current = false;
			spySettleTimerRef.current = null;
		}, 480);
		const element = categoryRefs.current[categoryKey];
		if (element && contentRef.current) {
			// 滚动到对应分类
			const containerRect = contentRef.current.getBoundingClientRect();
			const elementRect = element.getBoundingClientRect();
			const scrollTop = elementRect.top - containerRect.top + contentRef.current.scrollTop - 8;
			contentRef.current.scrollTo({ top: scrollTop, behavior: "smooth" });
		}
	}, []);

	// 监听滚动，更新当前分类
	useEffect(() => {
		if (step !== "select") return;

		const handleScroll = () => {
			const content = contentRef.current;
			if (!content) return;
			// 程序化滚动（点击左侧分类）期间跳过反算，避免刚选中的分类被改回去
			if (suppressSpyRef.current) return;
			const containerTop = content.getBoundingClientRect().top;

			// 找到当前可见的分类
			let currentCategory = "";
			for (const [key, element] of Object.entries(categoryRefs.current)) {
				if (element) {
					const elementTop = element.getBoundingClientRect().top;
					const relativeTop = elementTop - containerTop;
					if (relativeTop <= 50) {
						currentCategory = key;
					}
				}
			}
			// 滚到底部时最后一段可能永远够不到阈值线，此时按「最后一段」判定
			if (content.scrollTop + content.clientHeight >= content.scrollHeight - 4) {
				const keys = Object.keys(categoryRefs.current).filter((k) => categoryRefs.current[k]);
				const lastKey = keys[keys.length - 1];
				if (lastKey) currentCategory = lastKey;
			}
			setSelectedCategory(currentCategory || "relational");
		};

		const contentElement = contentRef.current;
		if (contentElement) {
			contentElement.addEventListener("scroll", handleScroll);
			// 初始触发一次
			handleScroll();
			return () => {
				contentElement.removeEventListener("scroll", handleScroll);
				if (spySettleTimerRef.current !== null) window.clearTimeout(spySettleTimerRef.current);
			};
		}
	}, [step]);

	// 过滤数据库类型（含 API 接入）
	const allTypeEntries = [API_CATALOG_ENTRY, ...DB_TYPE_MANIFEST];
	const filteredTypes = searchQuery.trim()
		? allTypeEntries.filter((t) =>
			t.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
			t.dbType.toLowerCase().includes(searchQuery.toLowerCase()),
		)
		: allTypeEntries;

	// 按类别分组 — 「接口」始终排第一，然后是关系型 / NoSQL / 分析型 / 其他
	const categories: Category[] = [
		{ key: "api", label: "接口", types: filteredTypes.filter((t) => t.dbType === API_CATALOG_ENTRY.dbType) },
		{ key: "relational", label: "关系型", types: filteredTypes.filter((t) => RELATIONAL_TYPES.includes(t.dbType)) },
		{ key: "nosql", label: "NoSQL", types: filteredTypes.filter((t) => NOSQL_TYPES.includes(t.dbType)) },
		{ key: "analytics", label: "分析型", types: filteredTypes.filter((t) => ANALYTICS_TYPES.includes(t.dbType)) },
		{
			key: "other",
			label: "其他",
			types: filteredTypes.filter((t) =>
				t.dbType !== API_CATALOG_ENTRY.dbType &&
				![...RELATIONAL_TYPES, ...NOSQL_TYPES, ...ANALYTICS_TYPES].includes(t.dbType),
			),
		},
	].filter((c) => c.types.length > 0);

	// 当前选中类型（用于「已选」chip 与卡片选中态）；未选择时不显示
	const chosenEntry = chosenDbType ? allTypeEntries.find((t) => t.dbType === chosenDbType) : undefined;
	// 可直接查询的类型数：直接读 driver-tiers 的真实判定，不写死数字
	const readyTypeCount = DB_TYPE_MANIFEST.filter((t) => isReadyDbType(t.dbType)).length;
	const editingTypeLabel = editor.editing
		? (DB_TYPE_MANIFEST.find((t) => t.dbType === editor.editing?.db_type)?.label ?? editor.editing.db_type)
		: "";

	return (
		<div ref={flowRef} className={`dbx-connection-flow${compact ? " is-compact" : ""}`}>
			{/* 头部：整页模式只保留一行（eyebrow + 标题 + 引擎状态），模态保留原 Sheet 头 */}
			{isPage ? (
				<div className={embedded ? "shrink-0 border-b border-border bg-surface px-5 py-3" : "shrink-0 border-b border-border bg-surface-raised px-5 pt-3 pb-2.5"}>
					{!embedded && (
						<div className="flex min-w-0 items-center gap-2">
							{step === "list" && onExit ? (
								<button type="button" className="dbx-iconbtn" onClick={onExit} title="返回总览">
									<span className="icon-[lucide--arrow-left] h-3.5 w-3.5" />
								</button>
							) : null}
							<span className="icon-[lucide--database] size-3.5 shrink-0 text-accent" />
							<span className="truncate text-[11px] font-semibold tracking-[0.16em] text-accent uppercase">数据库工作台</span>
							<span className="ml-auto flex min-w-0 shrink-0 items-center gap-1.5">
								<span className={`size-1.5 shrink-0 rounded-full ${engine?.tone ?? "bg-warning"}`} />
								<span className="truncate text-[11px] text-muted">{engine?.label ?? "正在检测引擎"}</span>
								<span className="hidden truncate font-mono text-[11px] tabular-nums text-faint sm:inline">
									v{PLUGIN_VERSION}{engine?.version ? ` · ${engine.version}` : ""}
								</span>
							</span>
						</div>
					)}
					<div className={embedded ? "flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2" : "mt-1 flex min-w-0 items-end gap-3"}>
						<div className="min-w-0 flex-1">
							<h1 className={embedded ? "m-0 truncate text-[16px] font-semibold tracking-tight text-surface-foreground" : "m-0 truncate text-[16px] font-bold tracking-tight text-surface-foreground"}>
								{step === "list"
									? "数据源"
									: step === "select"
										? "选择数据源类型"
										: editor.editing?.name
											? "编辑数据源"
											: "新建数据源"}
							</h1>
							<p className="mt-0.5 mb-0 truncate text-[12px] leading-relaxed text-muted">
								{step === "list"
									? "连接一次，之后在对话里直接查询、分析与出图。凭据只保存在本机。"
									: step === "select"
										? `共 ${allTypeEntries.length} 种 · ${readyTypeCount} 种可直接查询`
										: "数据源信息只保存在本机，密码交给系统凭据库"}
							</p>
						</div>
						<div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
							{step === "list" ? (
								<>
									<button
										type="button"
										className="dbx-btn ghost text-[12px]"
										title="诊断所有数据源连通性"
										onClick={() => void handleDiagnoseAll()}
										disabled={diagnoseRunning || editor.connections.length === 0}
									>
										<span className={`size-3.5 ${diagnoseRunning ? "icon-[lucide--loader] animate-spin" : "icon-[lucide--stethoscope]"}`} />
										{diagnoseRunning ? "诊断中…" : "诊断"}
									</button>
									<button type="button" className="dbx-btn primary" onClick={handleCreateNew}>
										<span className="icon-[lucide--plus] size-3.5" />
										新建数据源
									</button>
								</>
							) : (
								<button
									type="button"
									className="dbx-btn ghost"
									onClick={step === "select" ? handleBackToList : handleBackToSelect}
								>
									<span className="icon-[lucide--chevron-left] size-3.5" />
									{step === "select" ? "返回" : "更改类型"}
								</button>
							)}
						</div>
					</div>
					{step !== "list" ? (
						<div className="mt-2 flex min-w-0 items-center gap-3 overflow-x-auto">
							<Stepper current={step === "select" ? 1 : 2} />
						</div>
					) : null}
					{diagnoseResult ? (
						<div className="mt-2 inline-flex shrink-0 items-center gap-1 rounded-chip border border-border px-2 py-1 text-[11px]">
							<span className="text-success">通过 {diagnoseResult.ok}</span>
							<span className="text-muted">/</span>
							<span className={diagnoseResult.fail > 0 ? "text-danger" : "text-muted"}>失败 {diagnoseResult.fail}</span>
							<span className="text-muted">/</span>
							<span className="text-muted">共 {diagnoseResult.total}</span>
						</div>
					) : null}
				</div>
			) : (
				<>
					<div className="dbx-connection-header">
						<div className="flex min-w-0 flex-1 items-center gap-2">
							<span className="icon-[lucide--database] h-4 w-4 shrink-0 text-muted" />
							<h2 className="dbx-connection-title">
								{step === "list" && "管理数据源"}
								{step === "select" && "选择数据源类型"}
								{step === "config" && (editor.editing?.name ? "编辑数据源" : "新建数据源")}
							</h2>
						</div>
						{step === "select" && (
							<span className="ml-auto shrink-0 font-mono text-[12px] tabular-nums whitespace-nowrap text-muted">
								{allTypeEntries.length} 种
							</span>
						)}
						{step === "config" && (
							<span className="dbx-connection-header__hint ml-auto shrink-0 text-[12px] whitespace-nowrap text-muted">
								数据源信息只保存在本机，密码交给系统凭据库
							</span>
						)}
						{onClose && (
							<button type="button" className="dbx-iconbtn" onClick={onClose} title="关闭">
								<span className="icon-[lucide--x] h-4 w-4" />
							</button>
						)}
					</div>
					<div className="flex h-11 shrink-0 items-center gap-3 border-b border-border px-4">
						<Stepper current={step === "list" ? 0 : step === "select" ? 1 : 2} />
						{step === "select" && (
							<span className="ml-auto text-[12px] tabular-nums whitespace-nowrap text-faint">
								共 {allTypeEntries.length} 种 · {readyTypeCount} 种可直接查询
							</span>
						)}
						{step === "config" && editor.editing && (
							<div className="ml-auto flex shrink-0 items-center gap-2">
								<div className="dbx-conn-typechip">
									<span className="dbx-conn-typechip__badge is-brand"><DatabaseTypeIcon dbType={editor.editing.db_type} size="small" /></span>
									{editingTypeLabel}
								</div>
								<button type="button" className="dbx-btn ghost" onClick={handleBackToSelect}>
									<span className="icon-[lucide--chevron-left] size-3.5" />
									更改
								</button>
							</div>
						)}
					</div>
				</>
			)}

			{/* 内容区 */}
			<div className={`dbx-connection-body${step === "list" || step === "select" ? " is-flush" : ""}`}>
				{step === "list" && (
					<>
					<ConnectionList
						connections={editor.connections}
						testingId={editor.testingId}
						testResults={editor.testResults}
						onEdit={(conn) => handleEdit(conn)}
						onTest={(c) => void editor.test(c)}
						onDelete={(c) => void editor.remove(c)}
						onDuplicate={(c) => handleDuplicate(c)}
						onCreate={handleCreateNew}
						showSummary={isPage}
					/>
					<div className={isPage ? "hidden" : "dbx-connection-footer"}>
						<button type="button" className="dbx-btn primary" onClick={handleCreateNew}>
							<span className="icon-[lucide--plus] h-3.5 w-3.5" />
							新建数据源
						</button>
						<span className="ml-1 text-[12px] whitespace-nowrap text-muted">双击一行可直接编辑 · 数据源配置只保存在本机</span>
						{diagnoseResult && (
							<span className="ml-2 flex shrink-0 items-center gap-1 rounded-chip border border-border px-2 py-1 text-[12px]">
								<span className="text-success">通过 {diagnoseResult.ok}</span>
								<span className="text-muted">/</span>
								<span className={diagnoseResult.fail > 0 ? "text-danger" : "text-muted"}>失败 {diagnoseResult.fail}</span>
								<span className="text-muted">/</span>
								<span className="text-muted">共 {diagnoseResult.total}</span>
							</span>
						)}
						<div className="ml-auto flex items-center gap-1">
							<button
								type="button"
								className="dbx-btn ghost text-[12px]"
								title="诊断所有数据源连通性"
								onClick={() => void handleDiagnoseAll()}
								disabled={diagnoseRunning || editor.connections.length === 0}
							>
								<span className={`size-3.5 ${diagnoseRunning ? "icon-[lucide--loader] animate-spin" : "icon-[lucide--stethoscope]"}`} />
								{diagnoseRunning ? "诊断中…" : "数据源诊断"}
							</button>
						</div>
					</div>
					</>
				)}

				{step === "select" && (
					<>
						{/* 第 2 行：搜索 / 已选 / 视图切换（设计稿 h-11）；窄面板可换行，不会撑破弹窗 */}
						<div className="flex min-h-11 shrink-0 flex-wrap items-center gap-2 border-b border-border px-4 py-1.5">
							<div className="dbx-conn-search">
								<span className="icon-[lucide--search] size-3.5 shrink-0 text-muted" />
								<input
									type="text"
									placeholder="搜索数据源类型..."
									value={searchQuery}
									onChange={(e) => setSearchQuery(e.target.value)}
								/>
							</div>
							{chosenEntry && (
								<>
									<span className="text-[12px] whitespace-nowrap text-muted">已选</span>
									<span className="dbx-conn-chip">{chosenEntry.label}</span>
								</>
							)}
							<div className="dbx-conn-toggle ml-auto">
								<button
									type="button"
									className={`dbx-view-toggle-btn ${viewMode === "grid" ? "active" : ""}`}
									onClick={() => setViewMode("grid")}
									title="卡片视图"
								>
									<span className="icon-[lucide--layout-grid] size-3.5" />
								</button>
								<button
									type="button"
									className={`dbx-view-toggle-btn ${viewMode === "list" ? "active" : ""}`}
									onClick={() => setViewMode("list")}
									title="列表视图"
								>
									<span className="icon-[lucide--list] size-3.5" />
								</button>
							</div>
						</div>

						{/* 窄面板：左侧分类导航隐藏，改用独立的横向分类切换行 */}
						{compact ? (
							<div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-border px-4 py-2">
								{categories.map((cat) => (
									<button
										key={cat.key}
										type="button"
										onClick={() => handleCategoryClick(cat.key)}
										className={`shrink-0 rounded-chip px-2 py-1 text-[12px] whitespace-nowrap transition ${
											selectedCategory === cat.key
												? "border border-border bg-neutral-muted text-surface-foreground"
												: "text-muted hover:text-surface-foreground"
										}`}
									>
										{cat.label} <span className="font-mono text-[11px] tabular-nums text-faint">{cat.types.length}</span>
									</button>
								))}
							</div>
						) : null}

						{/* 分类导航（176px）+ 类型卡片（三列） */}
						<div className="flex min-h-0 flex-1">
							<nav className={compact ? "hidden" : "dbx-conn-nav"}>
								<div className="dbx-conn-nav__head">分类</div>
								{categories.map((cat) => (
									<button
										key={cat.key}
										type="button"
										className={`dbx-category-nav-item ${selectedCategory === cat.key ? "active" : ""}`}
										onClick={() => handleCategoryClick(cat.key)}
									>
										<span className="truncate">{cat.label}</span>
										<span className="ml-auto font-mono text-[12px] tabular-nums text-faint">
											{cat.types.length}
										</span>
									</button>
								))}
								<div className="dbx-conn-nav__note">
									范围外的类型可以保存连接，但不能直接在插件里查询。
								</div>
							</nav>

							<div ref={contentRef} className="dbx-db-type-grid dbx-scroll">
								{categories.map((cat) => (
									<div
										key={cat.key}
										ref={(el) => { categoryRefs.current[cat.key] = el; }}
										className={
											viewMode === "grid"
												? "col-span-3 grid content-start gap-3"
												: "col-span-3 flex flex-col gap-1"
										}
										style={
											viewMode === "grid"
												? { gridTemplateColumns: `repeat(${typeColumns}, minmax(0, 1fr))` }
												: undefined
										}
									>
										<h3 className="dbx-db-type-grid__head">
											{cat.label}
											<span className="ml-2 font-normal text-faint">{cat.types.length} 种</span>
										</h3>
										{viewMode === "grid"
											? cat.types.map((t) => (
													<button
														key={t.dbType}
														type="button"
														className={`dbx-db-type-card ${chosenDbType === t.dbType ? "is-selected" : ""}`}
														onClick={() => handleSelectDbType(t.dbType as DbType)}
													>
														{chosenDbType === t.dbType && (
															<span className="dbx-db-type-card__check icon-[lucide--check]" />
														)}
														<span className="dbx-db-type-card__head">
															<span className="dbx-db-type-card__badge is-brand">
																<DatabaseTypeIcon dbType={t.dbType} size="medium" />
															</span>
															<span className="dbx-db-type-card__body">
																<span className="dbx-db-type-card__name">{t.label}</span>
																<span className="dbx-db-type-card__meta">
																	{t.defaultPort > 0 ? `${t.defaultPort} ·` : "文件 ·"}
																	<span className={tierToneClass(t.dbType)}>
																		{" "}
																		{tierText(t.dbType)}
																	</span>
																</span>
															</span>
														</span>
														<span className="dbx-db-type-card__desc">
															{tierReasonText(t.dbType)}
														</span>
													</button>
											))
											: cat.types.map((t) => (
													<button
														key={t.dbType}
														type="button"
														className={`dbx-db-type-list-item ${chosenDbType === t.dbType ? "is-selected" : ""}`}
														onClick={() => handleSelectDbType(t.dbType as DbType)}
													>
														<span className="dbx-conn-typechip__badge is-brand">
															<DatabaseTypeIcon dbType={t.dbType} size="small" />
														</span>
														<span className="flex-1 truncate text-left text-[13px] font-semibold text-surface-foreground">
															{t.label}
														</span>
														<span className="font-mono text-[12px] tabular-nums text-faint">
															{t.defaultPort > 0 ? t.defaultPort : "文件"}
														</span>
													</button>
											))}
									</div>
								))}
								{filteredTypes.length === 0 && (
									<div className="col-span-3 flex flex-col items-center justify-center py-8 text-muted">
										<span className="icon-[lucide--search-x] mb-2 size-6 opacity-50" />
										<span className="text-[12px]">无匹配结果</span>
									</div>
								)}
							</div>
						</div>
					</>
				)}

				{/* 选择步底部：上一步 / 取消 / 下一步（设计稿 h-14） */}
				{step === "select" && (
					<div className="dbx-connection-footer">
						<button type="button" className="dbx-btn ghost" onClick={handleBackToList}>
							<span className="icon-[lucide--chevron-left] size-3.5" />
							上一步
						</button>
						<div className="ml-auto flex shrink-0 items-center gap-2">
							<button type="button" className="dbx-btn" onClick={handleBackToList}>
								取消
							</button>
							<button
								type="button"
								className="dbx-btn primary"
								disabled={!chosenDbType}
								onClick={() => { if (chosenDbType) handleSelectDbType(chosenDbType); }}
							>
								下一步 · 数据源配置
								<span className="icon-[lucide--chevron-right] size-3" />
							</button>
						</div>
					</div>
				)}

				{step === "config" && editor.editing && (
					<ConnectionFields
						conn={editor.editing}
						onChange={(c) => editor.setEditing(c)}
						onTypeChange={(dbType) => {
							editor.setDbType(dbType);
							setChosenDbType(dbType as DbType);
						}}
						groupedManifest={editor.groupedManifest}
						availableSchemas={editor.availableSchemas}
						loadingSchemas={editor.loadingSchemas}
						onLoadSchemas={editor.loadSchemas}
					/>
				)}
			</div>

			{/* 底部操作栏 */}
			{step === "config" && editor.editing && (
				<div className="dbx-connection-footer">
					<button
						type="button"
						className="dbx-btn"
						disabled={editor.testingId !== null}
						onClick={() => { if (editor.editing) void editor.test(editor.editing); }}
					>
						<span className="icon-[lucide--plug] size-3.5" />
						{editor.testingId !== null ? "测试中…" : "测试连接"}
					</button>
					{editor.testResult && (
						<div className={`dbx-conn-test${editor.testResult.startsWith("❌") ? " is-error" : ""}`}>
							<span
								className={
									editor.testResult.startsWith("❌")
										? "icon-[lucide--circle-x] size-3.5 shrink-0"
										: "icon-[lucide--circle-check] size-3.5 shrink-0"
								}
							/>
							<span className="dbx-conn-test__text">
								{editor.testResult.replace(/^[✅❌]\s*/, "")}
							</span>
						</div>
					)}
					<div className="ml-auto flex shrink-0 items-center gap-2">
						<button type="button" className="dbx-btn ghost" onClick={handleBackToList}>
							取消
						</button>
						<button type="button" className="dbx-btn primary" onClick={() => void handleSave()}>
							<span className="icon-[lucide--plug-zap] size-3.5" />
							保存数据源
						</button>
					</div>
				</div>
			)}
		</div>
	);
}

/** 连接编辑三步：与设计稿 Stepper 同构。 */
const CONNECTION_STEPS = ["数据源列表", "数据源类型", "数据源配置"];

function Stepper({ current }: { current: number }): JSX.Element {
	return (
		<ol className="m-0 flex list-none items-center gap-2.5 p-0">
			{CONNECTION_STEPS.map((label, i) => {
				const done = i < current;
				const active = i === current;
				return (
					<li key={label} className="flex items-center gap-2.5">
						{i > 0 ? <span className="h-px w-5 bg-border-strong" /> : null}
						<span className="flex items-center gap-1.5 whitespace-nowrap">
							<span
								className={`grid size-5 place-items-center rounded-full font-mono text-[12px] tabular-nums ${
									done
										? "bg-primary text-primary-foreground"
										: active
											? "bg-accent text-accent-foreground"
											: "bg-neutral-muted text-muted"
								}`}
							>
								{done ? <span className="icon-[lucide--check] size-3" /> : i + 1}
							</span>
							<span
								className={`text-[12px] ${active ? "font-semibold text-surface-foreground" : "text-muted"}`}
							>
								{label}
							</span>
						</span>
					</li>
				);
			})}
		</ol>
	);
}

/** 档位文案：引擎覆盖即「可直接查询」（domain/driver-tiers 对已支持类型统一返回 ready）。 */
function tierText(dbType: string): string {
	if (dbType === API_CATALOG_ENTRY.dbType) return "可直接查询";
	return isReadyDbType(dbType) ? "可直接查询" : "试验性";
}

function tierToneClass(dbType: string): string {
	if (dbType === API_CATALOG_ENTRY.dbType) return "text-success";
	return isReadyDbType(dbType) ? "text-success" : "text-warning";
}
