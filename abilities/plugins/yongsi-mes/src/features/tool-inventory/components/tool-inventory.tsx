import { useMemo, useState } from "react";
import {
	domainOfTool,
	MES_DOMAIN_ORDER,
	TOOL_OPERATION_ORDER,
	toolOperations,
	type MesDomain,
	type ToolOperation,
} from "../../../domain/tool-catalog.js";
import { IconTile } from "../../../shared/components/icon-tile.js";
import { DOMAIN_STYLE } from "../../../shared/styles/domain-style.js";
import { OPERATION_STYLE } from "../../../shared/styles/operation-style.js";
import { TONES } from "../../../shared/styles/palette.js";
import { useMesSnapshot } from "../../../shared/hooks/use-runtime-snapshot.js";
import type { MesUiDeps } from "../../../shared/plugin-deps.js";
import { OperationBadge } from "./operation-badge.js";
import { ToolRow } from "./tool-row.js";

/** 工具清单：按业务域分组、可搜索、可按域与操作（查 / 增 / 改 / 删）筛选；改与删单独标记风险。 */
export function ToolInventory({ deps }: { deps: MesUiDeps }) {
	const { runtime, t } = deps;
	const snapshot = useMesSnapshot(runtime);
	const [query, setQuery] = useState("");
	const [domain, setDomain] = useState<MesDomain | "all">("all");
	const [operation, setOperation] = useState<ToolOperation | "all">("all");
	const needle = query.trim().toLowerCase();

	const tools = snapshot.state.tools;

	const operationCounts = useMemo(() => {
		const counts = new Map<ToolOperation, number>();
		for (const tool of tools) {
			for (const op of toolOperations(tool)) counts.set(op, (counts.get(op) ?? 0) + 1);
		}
		return counts;
	}, [tools]);

	const groups = useMemo(() => {
		const byDomain = new Map<MesDomain, typeof tools>();
		for (const tool of tools) {
			const key = domainOfTool(tool.name);
			if (domain !== "all" && key !== domain) continue;
			if (operation !== "all" && !toolOperations(tool).includes(operation)) continue;
			if (needle && !`${tool.name} ${tool.description ?? ""}`.toLowerCase().includes(needle)) continue;
			const list = byDomain.get(key) ?? [];
			list.push(tool);
			byDomain.set(key, list);
		}
		return MES_DOMAIN_ORDER.filter((key) => byDomain.has(key)).map((key) => ({
			domain: key,
			tools: byDomain.get(key) ?? [],
		}));
	}, [tools, needle, domain, operation]);

	const domainsWithTools = useMemo(() => {
		const present = new Set(tools.map((tool) => domainOfTool(tool.name)));
		return MES_DOMAIN_ORDER.filter((key) => present.has(key));
	}, [tools]);

	if (snapshot.state.status !== "connected") {
		return (
			<section className="overflow-hidden rounded-xl border border-border bg-card">
				<p className="px-4 py-8 text-center text-[12px] text-muted-foreground">{t("tools.notLoaded")}</p>
			</section>
		);
	}

	const chipClass = (active: boolean): string =>
		`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[12px] transition-colors ${
			active
				? "border-border bg-accent font-semibold text-accent-foreground"
				: "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
		}`;

	const opButtonClass = (active: boolean): string =>
		`inline-flex h-7 items-center gap-1 rounded-[7px] px-2 text-[11px] transition-colors ${
			active ? "bg-muted font-semibold text-foreground" : "text-muted-foreground hover:text-foreground"
		}`;

	return (
		<div className="flex flex-col gap-3">
			<p className="text-[12px] leading-5 text-muted-foreground">
				{t("tools.subtitle")} · {t("tools.count", { count: tools.length })}
			</p>

			<section className="overflow-hidden rounded-xl border border-border bg-card">
				<div className="flex flex-col gap-2.5 p-4">
					<div className="flex flex-wrap items-center gap-2">
						<span className="mr-1 text-[11px] font-semibold text-muted-foreground">{t("tools.filterDomain")}</span>
						<div className="mes-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto pb-0.5">
							<button type="button" onClick={() => setDomain("all")} className={chipClass(domain === "all")}>
								{t("tools.filterAll")}
							</button>
							{domainsWithTools.map((key) => (
								<button
									key={key}
									type="button"
									onClick={() => setDomain(domain === key ? "all" : key)}
									className={chipClass(domain === key)}
								>
									<span
										className="h-1.5 w-1.5 shrink-0 rounded-full"
										style={{ background: TONES[DOMAIN_STYLE[key].tone].color }}
									/>
									{t(`domains.${key}`)}
								</button>
							))}
						</div>
					</div>
					<div className="flex flex-wrap items-center justify-between gap-2">
						<div className="flex flex-wrap items-center gap-2">
							<span className="mr-1 text-[11px] font-semibold text-muted-foreground">{t("tools.filterOperation")}</span>
							<div className="inline-flex items-center gap-1 rounded-[10px] border border-border bg-background p-[3px]">
								<button type="button" onClick={() => setOperation("all")} className={opButtonClass(operation === "all")}>
									{t("tools.filterAll")}
								</button>
								{TOOL_OPERATION_ORDER.map((op) => (
									<button
										key={op}
										type="button"
										onClick={() => setOperation(operation === op ? "all" : op)}
										className={opButtonClass(operation === op)}
										title={t(OPERATION_STYLE[op].descKey)}
									>
										<span
											className="h-1.5 w-1.5 shrink-0 rounded-full"
											style={{ background: TONES[OPERATION_STYLE[op].tone].color }}
										/>
										{t(OPERATION_STYLE[op].labelKey)}
										<span className="tabular-nums opacity-60">{operationCounts.get(op) ?? 0}</span>
									</button>
								))}
							</div>
						</div>
						<div className="relative">
							<span className="icon-[solar--magnifer-line-duotone] pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
							<input
								className="mes-input h-8 w-56 rounded-lg border border-input bg-background pl-8 pr-2.5 text-[12px] text-foreground placeholder:text-muted-foreground"
								value={query}
								onChange={(event) => setQuery(event.target.value)}
								placeholder={t("tools.search")}
							/>
						</div>
					</div>
				</div>

				<div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border-t border-border px-4 py-2.5 text-[11px] text-muted-foreground">
					{TOOL_OPERATION_ORDER.map((op) => (
						<span key={op} className="inline-flex items-center gap-1.5">
							<OperationBadge operation={op} t={t} />
							{t(OPERATION_STYLE[op].descKey)}
						</span>
					))}
					<span>{t("tools.legendNote")}</span>
				</div>

				{groups.length === 0 ? (
					<div className="flex flex-col items-center justify-center gap-2 border-t border-border px-4 py-10 text-center">
						<span className="icon-[solar--magnifer-line-duotone] text-xl text-muted-foreground opacity-50" />
						<p className="text-[12px] text-muted-foreground">{t("tools.empty")}</p>
					</div>
				) : (
					<div>
						{groups.map((group) => {
							const style = DOMAIN_STYLE[group.domain];
							return (
								<div key={group.domain} className="border-t border-border">
									<div className="flex items-center gap-2 px-4 pb-1.5 pt-3">
										<IconTile icon={style.icon} tone={style.tone} size="sm" />
										<span className="text-[12px] font-semibold text-foreground">{t(`domains.${group.domain}`)}</span>
										<span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
											{group.tools.length}
										</span>
									</div>
									<div className="flex flex-col">
										{group.tools.map((tool) => (
											<ToolRow key={tool.name} tool={tool} t={t} />
										))}
									</div>
								</div>
							);
						})}
					</div>
				)}
			</section>
		</div>
	);
}
