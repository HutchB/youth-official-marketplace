/**
 * property-inspector.tsx — 右栏属性面板。
 *
 * 双模式：
 *   · 无节点选中 → 页面级设置（主题/画布尺寸/统计）
 *   · 有节点选中 → 按 kind 渲染节点属性表单
 *
 * 节点属性 schema 在 node-schema.ts 定义，PropertyInspector 读 kind 查字段。
 */

import { type JSX } from "react";
import type { BigscreenPage } from "../../shared/hooks/use-bigscreen-pages";
import type { NodePos, Link } from "./node-graph";
import { NODE_SCHEMA, type NodeField } from "./node-schema";
import { DimensionsField, FiltersField, MeasuresField } from "./semantic-fields";
import { DbxSelect } from "../../../../shared/components/dropdown-select";
import { DbxInput, DbxTextarea } from "../../../../shared/components/dbx-field";
import { Icon } from "../../shared/components/ui/icon";
import type { EngineConnectionSummary } from "../../../../shared/services/engine-client";
import type { NodeResult } from "../hooks/use-canvas-execution";
import { connectionDisplayLabel, resolveConnectionName } from "../lib/connection-ref";
import { useConnectionTables } from "../hooks/use-connection-tables";

/** 「选表」类字段：值应该是某个连接下的真实表名。 */
const TABLE_FIELD_KEYS = new Set(["table", "tableName"]);

export interface SelectedNodeInfo {
	id: string;
	node: NodePos;
}

export function PropertyInspector({
	page,
	theme,
	onThemeChange,
	selectedNode,
	onNodeUpdate,
	collapsed = false,
	onToggleCollapsed,
	nodes,
	links = [],
	connections = [],
	nodeResults = {},
}: {
	page: BigscreenPage;
	theme: "dark" | "default";
	onThemeChange: (t: "dark" | "default") => void;
	selectedNode?: SelectedNodeInfo | null;
	onNodeUpdate?: (id: string, patch: Partial<NodePos>) => void;
	collapsed?: boolean;
	onToggleCollapsed?: () => void;
	nodes?: Record<string, NodePos>;
	links?: Link[];
	connections?: EngineConnectionSummary[];
	nodeResults?: Record<string, NodeResult>;
}): JSX.Element {
	const isScreen = page.style === "bigScreen";

	if (collapsed) {
		return (
			<div className="flex h-full w-10 shrink-0 flex-col items-center gap-1 border-l border-border bg-surface-raised py-2">
				<button type="button" onClick={onToggleCollapsed}
					className="grid size-7 place-items-center rounded-control text-faint hover:bg-accent-soft hover:text-accent" title="展开属性面板">
					<Icon name="icon-[lucide--panel-right-open]" className="size-3.5" />
				</button>
				<div className="mt-auto h-px w-6 bg-border" />
				<span className="font-mono text-[9px] text-faint">{selectedNode ? selectedNode.id.slice(0, 3) : "·"}</span>
			</div>
		);
	}

	return (
		<div className="flex h-full w-72 shrink-0 flex-col bg-surface-raised">
			<div className="flex h-9 shrink-0 items-center gap-2 border-b border-border px-3 text-[12px] font-medium">
				<span className="text-muted">属性</span>
				<span className="text-surface-foreground">·</span>
				<span className="text-accent">
					{selectedNode ? `节点 · ${selectedNode.node.kind ?? selectedNode.id.slice(0, 8)}` : "页面"}
				</span>
				<button type="button" onClick={onToggleCollapsed}
					className="ml-auto grid size-6 place-items-center rounded-control text-faint hover:bg-accent-soft hover:text-accent" title="收起属性面板">
					<Icon name="icon-[lucide--panel-right-close]" className="size-3.5" />
				</button>
			</div>

			<div className="dbx-scroll min-h-0 flex-1 overflow-y-auto p-3 pb-6 space-y-4">
				{selectedNode && onNodeUpdate ? (
					<NodePropertyForm
						id={selectedNode.id}
						node={selectedNode.node}
						onUpdate={onNodeUpdate}
						nodes={nodes}
						links={links}
						connections={connections}
						nodeResults={nodeResults}
					/>
				) : (
					<>
						{/* 基本信息 */}
						<section>
							<h3 className="mb-2 font-mono text-[10px] uppercase tracking-wider text-faint">基本信息</h3>
							<div className="space-y-1.5">
								<Row label="名称">
									<span className="truncate text-[12px] text-surface-foreground">{page.name}</span>
								</Row>
								<Row label="类型">
									<span className="text-[12px] text-surface-foreground">{isScreen ? "大屏" : "看板"}</span>
								</Row>
								<Row label="ID">
									<span className="font-mono truncate text-[11px] text-faint">{page.id}</span>
								</Row>
							</div>
						</section>

						{/* 主题设置 */}
						<section>
							<h3 className="mb-2 font-mono text-[10px] uppercase tracking-wider text-faint">主题</h3>
							<div className="grid grid-cols-2 gap-1.5">
								<ThemeSwatch active={theme === "default"} label="明亮" onClick={() => onThemeChange("default")} colors={["#f8fafc", "#e2e8f0", "#3b82f6"]} />
								<ThemeSwatch active={theme === "dark"} label="深色" onClick={() => onThemeChange("dark")} colors={["#0b1424", "#1e293b", "#3b82f6"]} />
							</div>
						</section>

						{/* 画布尺寸 */}
						<section>
							<h3 className="mb-2 font-mono text-[10px] uppercase tracking-wider text-faint">画布尺寸</h3>
							<div className="grid grid-cols-2 gap-1.5">
								<SizeBtn active={isScreen} label="1920 × 1080 (16:9)" hint="大屏" />
								<SizeBtn active={!isScreen} label="自适应" hint="看板" />
							</div>
						</section>

						{/* 统计 */}
						<section>
							<h3 className="mb-2 font-mono text-[10px] uppercase tracking-wider text-faint">统计</h3>
							<div className="grid grid-cols-2 gap-1.5">
								<Stat label="保存次数" value={page.updateCount} />
								<Stat label="访问量" value={page.visits} />
							</div>
						</section>

						{/* 选中节点提示 */}
						<div className="rounded-card border border-dashed border-border p-3 text-center text-[11px] text-muted">
							<span className="font-mono text-faint">◈</span>
							<p className="mt-1">未选中任何节点</p>
							<p className="mt-0.5 text-faint">画布中点击组件以编辑其属性</p>
						</div>
					</>
				)}
			</div>

			{/* 底部收尾条：让面板视觉完整，滚到底时有承接感 */}
			<div className="flex h-7 shrink-0 items-center gap-2 border-t border-border bg-surface px-3 text-[10px] text-faint">
				<span className="font-mono">⌘K</span>
				<span>聚焦画布</span>
				<span className="mx-1 h-3 w-px bg-border" />
				<span className="font-mono">⌘R</span>
				<span>运行</span>
				<span className="mx-auto font-mono text-[9px]">
					{selectedNode ? `${selectedNode.id.slice(0, 10)} · ${Math.round(selectedNode.node.w)}×${Math.round(selectedNode.node.h)}` : "·"}
				</span>
			</div>
		</div>
	);
}

function NodePropertyForm({
	id, node, onUpdate, nodes, links, connections, nodeResults,
}: { id: string; node: NodePos; onUpdate: (id: string, patch: Partial<NodePos>) => void; nodes?: Record<string, NodePos>; links?: Link[]; connections?: EngineConnectionSummary[]; nodeResults?: Record<string, NodeResult> }) {
	const kind = node.kind ?? "";
	const schema = NODE_SCHEMA[kind] ?? NODE_SCHEMA._default;
	const isSource = kind.startsWith("source-");

	// ── 取数链路：从 links 反推上游数据源 ──
	const upstreamNodes = (links ?? [])
		.filter((l) => l.to === id)
		.map((l) => nodes?.[l.from])
		.filter((n): n is NodePos => !!n);

	// ── 消费者：links 中 from === id 的下游节点 ──
	const downstreamLinks = (links ?? []).filter((l) => l.from === id);
	const consumerNodes = downstreamLinks.map((l) => nodes?.[l.to]).filter((n): n is NodePos => !!n);

	// ── 当前节点的执行结果 + 上游数据源的 columns（图表节点从上游取数） ──
	const result = nodeResults?.[id];
	const upstreamLinks = (links ?? []).filter((l) => l.to === id);
	const columnsFromUpstream = upstreamLinks.flatMap((l) => {
		const r = nodeResults?.[l.from];
		return r ? r.columns : [];
	});
	const columns = result?.columns?.length ? result.columns : columnsFromUpstream;
	// ── 选表下拉：把连接引用解析成连接名，再拉该连接的真实表列表 ──
	// 写入侧存的是连接 id（见 Field 的数据源下拉），执行侧按 name 跑，这里复用同一解析器。
	const connectionRef =
		kind === "source-connector"
			? (node.values?.connectionId ?? node.values?.datasourceId)
			: (node.values?.datasourceId ?? node.values?.connectionId);
	const connectionName = resolveConnectionName(connectionRef, connections);
	const connectionLabel = connectionDisplayLabel(connectionRef, connections);
	// 非数据源节点不请求表列表，避免无意义的 IO
	const tablesState = useConnectionTables(isSource ? connectionName : null);
	const tableOptions: FieldTableOptions = {
		connectionName,
		connectionLabel,
		tables: tablesState.tables,
		loading: tablesState.loading,
		error: tablesState.error,
	};

	return (
		<>
			<section>
				<h3 className="mb-2 font-mono text-[10px] uppercase tracking-wider text-faint">节点信息</h3>
				<div className="space-y-1.5">
					<Row label="Kind">
						<span className="font-mono text-[11px] text-surface-foreground">{kind || "(未指定)"}</span>
					</Row>
					<Row label="ID">
						<span className="font-mono text-[11px] text-faint">{id}</span>
					</Row>
					<Row label="尺寸">
						<span className="font-mono text-[11px] text-muted">{Math.round(node.w)} × {Math.round(node.h)}</span>
					</Row>
					<Row label="位置">
						<span className="font-mono text-[11px] text-muted">({Math.round(node.x)}, {Math.round(node.y)})</span>
					</Row>
				</div>
			</section>

			{/* 数据源节点增强面板 — 对齐设计稿 data.tsx */}
			{isSource && upstreamNodes.length > 0 ? (
				<section>
					<h3 className="mb-2 font-mono text-[10px] uppercase tracking-wider text-faint">取数链路</h3>
					<div className="flex flex-wrap items-center gap-1.5">
						{upstreamNodes.map((n, i) => (
							<div key={i} className="flex items-center gap-1.5">
								<span className="rounded-chip border border-border bg-surface px-2 py-0.5 text-[10px] text-surface-foreground">
									{n.kind ?? "node"}
								</span>
								<Icon name="icon-[lucide--arrow-right]" className="size-3 text-faint" />
							</div>
						))}
						<span className="rounded-chip bg-accent-soft px-2 py-0.5 text-[10px] text-accent">
							→ {kind}
						</span>
					</div>
				</section>
			) : null}

			{/* 数据源节点消费者面板 */}
			{isSource && consumerNodes.length > 0 ? (
				<section>
					<h3 className="mb-2 font-mono text-[10px] uppercase tracking-wider text-faint">谁在用 ({consumerNodes.length})</h3>
					<div className="space-y-0.5">
						{consumerNodes.map((n, i) => (
							<div key={i} className="flex h-6 items-center gap-1.5 rounded-control border border-transparent px-1 text-[11px] hover:border-border hover:bg-surface">
								<Icon name="icon-[lucide--corner-down-left]" className="size-3 shrink-0 text-faint" />
								<span className="min-w-0 flex-1 truncate font-mono text-[11px] text-surface-foreground">{n.kind ?? "node"}</span>
								<span className="shrink-0 text-[9px] text-faint">→ 下游</span>
							</div>
						))}
					</div>
				</section>
			) : null}

			{/* 数据源节点数据预览 — 以表格形式展示 result 数据 */}
			{isSource && result && !result.error && result.rows.length > 0 ? (
				<section>
					<h3 className="mb-2 font-mono text-[10px] uppercase tracking-wider text-faint">数据预览 ({result.rowCount} 行)</h3>
					<div className="overflow-hidden rounded-card border border-border">
						<div className="dbx-scroll max-h-[220px] overflow-auto">
							<table className="w-full border-collapse text-[10px]">
								<thead className="sticky top-0 z-10 bg-surface">
									<tr>
										{result.columns.map((c) => (
											<th key={c} className="whitespace-nowrap border-b border-border px-2 py-1 text-left font-medium text-muted">{c}</th>
										))}
									</tr>
								</thead>
								<tbody>
									{result.rows.slice(0, 50).map((row, i) => (
										<tr key={i} className="border-b border-border/60 last:border-b-0">
											{result.columns.map((c) => (
												<td key={c} className="max-w-[120px] truncate px-2 py-0.5 font-mono text-[10px] text-surface-foreground">{String(row[c] ?? "")}</td>
											))}
										</tr>
									))}
								</tbody>
							</table>
						</div>
					</div>
					{result.rows.length > 50 ? <p className="mt-1 text-[9px] text-faint">仅显示前 50 行</p> : null}
				</section>
			) : null}


			<section>
				<h3 className="mb-2 font-mono text-[10px] uppercase tracking-wider text-faint">属性 · {schema.label}</h3>
				<div className="space-y-2">
					{schema.fields.map((f) => (
						<Field
							key={f.key}
							field={f}
							node={node}
							onUpdate={(patch) => onUpdate(id, patch)}
							connections={connections}
							tableOptions={tableOptions}
							columns={columns}
						/>
					))}
				</div>
			</section>

			{/* 执行结果 */}
			{result && (
				<section>
					<h3 className="mb-2 font-mono text-[10px] uppercase tracking-wider text-faint">执行结果</h3>
					<div className="space-y-1.5">
						{result.error ? (
							<div className="rounded-card border border-danger/30 bg-danger/5 p-2 text-[11px] text-danger">
								{result.error}
							</div>
						) : (
							<>
								<Row label="行数">
									<span className="font-mono text-[11px] text-surface-foreground">{result.rowCount}</span>
								</Row>
								<Row label="耗时">
									<span className="font-mono text-[11px] text-surface-foreground">{result.durationMs}ms</span>
								</Row>
								<Row label="列">
									<span className="font-mono text-[10px] text-muted truncate">{result.columns.join(", ") || "(无)"}</span>
								</Row>
							</>
						)}
					</div>
				</section>
			)}

			<section>
				<h3 className="mb-2 font-mono text-[10px] uppercase tracking-wider text-faint">外观</h3>
				<div className="space-y-1.5">
					<Row label="Tone">
						<div className="flex gap-1">
							{["#3b82f6", "#f59e0b", "#10b981", "#ef4444", "#8b5cf6", "#06b6d4"].map((c) => (
								<button
									type="button"
									key={c}
									onClick={() => onUpdate(id, { tone: c })}
									className={`size-5 rounded-[3px] border-2 ${node.tone === c ? "border-surface-foreground" : "border-border"}`}
									style={{ background: c }}
								/>
							))}
						</div>
					</Row>
					<Row label="宽">
						<DbxInput compact type="number" value={Math.round(node.w)} onChange={(e) => onUpdate(id, { w: Number(e.target.value) })} />
					</Row>
					<Row label="高">
						<DbxInput compact type="number" value={Math.round(node.h)} onChange={(e) => onUpdate(id, { h: Number(e.target.value) })} />
					</Row>
				</div>
			</section>
		</>
	);
}

/** 「选表」字段的可用选项，由 NodePropertyForm 解析连接后传入。 */
interface FieldTableOptions {
	connectionName: string;
	connectionLabel: string;
	tables: string[];
	loading: boolean;
	error: string | null;
}

/** 表列表不可用时，说明为什么退回自由文本输入。 */
function tableFallbackReason(options: FieldTableOptions): string {
	if (!options.connectionName) return "选择数据源后可下拉选表";
	if (options.loading) return `正在读取「${options.connectionLabel}」的表…`;
	if (options.error) return `读取「${options.connectionLabel}」表列表失败（${options.error}），可手动输入`;
	return `「${options.connectionLabel}」下未发现表，可手动输入`;
}

/**
 * 「选表」字段：能列出表就给下拉，否则保留自由文本输入。
 * 已手填过表名时把当前值补进选项，避免下拉把用户已有的值吃掉。
 */
function TableField({
	value, onChange, field, options,
}: {
	value: string;
	onChange: (v: unknown) => void;
	field: { key: string; label: string };
	options: FieldTableOptions;
}) {
	if (options.tables.length > 0) {
		const tableOptions = [
			{ value: "", label: "— 选择表 —" },
			...(value && !options.tables.includes(value)
				? [{ value, label: `${value}（当前值）` }]
				: []),
			...options.tables.map((t) => ({ value: t, label: t })),
		];
		return (
			<DbxSelect
				dataFieldKey={field.key}
				value={value}
				options={tableOptions}
				onChange={(next) => onChange(next)}
				ariaLabel={`选择${field.label}`}
				title={field.label}
				triggerClassName="dbx-select__trigger--sm"
			/>
		);
	}
	return (
		<div className="flex flex-col gap-1">
			<DbxInput
				compact
				data-field-key={field.key}
				type="text"
				value={value}
				onChange={(e) => onChange(e.target.value)}
				placeholder={field.key}
			/>
			<span className="text-[10px] text-faint">{tableFallbackReason(options)}</span>
		</div>
	);
}

function Field({
	field, node, onUpdate, connections, tableOptions, columns,
}: { field: NodeField; node: NodePos; onUpdate: (patch: Partial<NodePos>) => void; connections?: EngineConnectionSummary[]; tableOptions?: FieldTableOptions; columns?: string[] }) {
	const values = node.values ?? {};
	const current = values[field.key];
	const setVal = (v: unknown) => onUpdate({ values: { ...values, [field.key]: v } });

	// 数据源下拉：所有数据源/连接类节点的下拉字段都用真实 connections 填充
	const DATASOURCE_KEYS = new Set(["datasourceId", "connectionId"]);
	const isDatasourceField = DATASOURCE_KEYS.has(field.key);
	const datasourceOptions = connections ?? [];

	// 图表字段下拉：从上游/当前结果 columns 生成（xField, yField, category, value ...）
	const CHART_FIELD_KEYS = new Set(["xField", "yField", "category", "value", "titleField", "groupField", "angleField", "sizeField", "colorField"]);
	const isChartField = CHART_FIELD_KEYS.has(field.key);
	const chartColumns = columns ?? [];

	return (
		<Row label={field.label}>
			{field.hint ? <p className="mb-1 text-[10px] leading-snug text-faint">{field.hint}</p> : null}
			{/* 图表字段：有上游/当前 columns 时渲染下拉 */}
			{field.type === "dimensions" ? (
				<DimensionsField raw={current} columns={chartColumns} onChange={setVal} />
			) : field.type === "measures" ? (
				<MeasuresField raw={current} columns={chartColumns} onChange={setVal} />
			) : field.type === "filters" ? (
				<FiltersField raw={current} columns={chartColumns} onChange={setVal} />
			) : isChartField && chartColumns.length > 0 ? (
				<DbxSelect
					value={String(current ?? "")}
					options={[
						{ value: "", label: "— 选择字段 —" },
						...chartColumns.map((column) => ({ value: column, label: column })),
					]}
					onChange={(next) => setVal(next)}
					ariaLabel={field.label}
					triggerClassName="dbx-select__trigger--sm"
				/>
			) : field.type === "select" && (isDatasourceField || field.options) ? (
				<DbxSelect
					value={String(current ?? "")}
					options={[
						{ value: "", label: isDatasourceField ? "— 选择数据源 —" : "— 请选择 —" },
						...(isDatasourceField
							? datasourceOptions.map((c) => ({ value: c.id, label: `${c.name} (${c.type})` }))
							: (field.options ?? []).map((o, i) => ({ value: o, label: field.optionLabels?.[i] ?? o }))),
					]}
					onChange={(next) => setVal(next)}
					ariaLabel={field.label}
					triggerClassName="dbx-select__trigger--sm"
				/>
			) : tableOptions && TABLE_FIELD_KEYS.has(field.key) ? (
				<TableField value={String(current ?? "")} onChange={setVal} field={field} options={tableOptions} />
			) : field.type === "textarea" ? (
				<DbxTextarea
					compact
					rows={2}
					value={String(current ?? "")}
					onChange={(e) => setVal(e.target.value)}
					placeholder={`// ${field.key}`}
				/>
			) : field.type === "number" ? (
				<DbxInput
					compact
					type="number"
					value={current === undefined || current === "" ? "" : Number(current)}
					onChange={(e) => setVal(e.target.value === "" ? "" : Number(e.target.value))}
				/>
			) : (
				<DbxInput
					compact
					type="text"
					value={String(current ?? "")}
					onChange={(e) => setVal(e.target.value)}
					placeholder={field.key}
				/>
			)}
		</Row>
	);
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div className="flex items-start gap-2">
			<span className="w-14 shrink-0 pt-1 text-[11px] text-muted">{label}</span>
			<div className="min-w-0 flex-1">{children}</div>
		</div>
	);
}

function ThemeSwatch({ active, label, colors, onClick }: { active: boolean; label: string; colors: string[]; onClick: () => void }) {
	return (
		<button
			type="button"
			onClick={onClick}
			className={`flex flex-col gap-1 rounded-control border p-1.5 transition ${active ? "border-accent ring-1 ring-accent/30" : "border-border hover:border-border-strong"}`}
		>
			<div className="flex gap-0.5">
				{colors.map((c, i) => <div key={i} className="h-4 flex-1 rounded-control" style={{ background: c }} />)}
			</div>
			<span className="text-[10px] text-muted">{label}</span>
		</button>
	);
}

function SizeBtn({ active, label, hint }: { active: boolean; label: string; hint: string }) {
	return (
		<div className={`rounded-control border p-1.5 text-[10px] ${active ? "border-accent bg-accent/5 text-accent" : "border-border text-muted"}`}>
			<div>{label}</div>
			<div className="font-mono text-[9px] text-faint">{hint}</div>
		</div>
	);
}

function Stat({ label, value }: { label: string; value: number }) {
	return (
		<div className="rounded-control border border-border bg-surface p-2">
			<div className="font-mono text-[14px] tabular-nums text-surface-foreground">{value}</div>
			<div className="text-[10px] text-faint">{label}</div>
		</div>
	);
}
