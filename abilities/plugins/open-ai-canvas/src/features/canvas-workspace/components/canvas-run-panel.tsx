import { useTranslation } from "@vetta-org/plugin-sdk";
import { Button, cn } from "@vetta-org/ui";
import type { JSX } from "react";
import { BRAND_ICON_DATA_URL } from "../../../brand-icon.ts";
import type { CanvasController, CanvasState } from "../../../runtime.ts";
import { CopyButton } from "../../../shared/components/copy-button.tsx";
import { MetricPill, SectionHeading, SettingRow } from "../../../shared/components/setting-section.tsx";
import { StatusPill } from "../../../shared/components/status-pill.tsx";
import { PHASE_DOT, PHASE_TONE } from "../../../shared/formatters/canvas-format.ts";

interface OverviewStep {
	key: string;
	title: string;
	description: string;
	done: boolean;
	action?: { label: string; onClick: () => void; variant?: "primary" | "secondary" | "outline" | "ghost"; disabled?: boolean };
}

function SummaryCard({
	icon,
	label,
	value,
	hint,
}: {
	icon: string;
	label: string;
	value: string;
	hint?: string;
}): JSX.Element {
	return (
		<div className="canvas-stat-card flex items-start gap-3 rounded-xl border border-border/70 bg-card px-4 py-3.5 shadow-sm">
			<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
				<span aria-hidden="true" className={cn("h-[18px] w-[18px]", icon)} />
			</span>
			<div className="min-w-0">
				<div className="text-[11.5px] leading-tight text-muted-foreground">{label}</div>
				<div className="mt-1 truncate text-[15px] leading-tight font-semibold text-foreground">{value}</div>
				{hint ? <div className="mt-1 truncate text-[11px] leading-tight text-muted-foreground">{hint}</div> : null}
			</div>
		</div>
	);
}

/**
 * 工作台总览。
 *
 * 首要任务是让用户一眼看懂「现在能不能用、下一步点哪里」：
 * 1. 顶部是主操作卡（启动/打开画布、状态与地址）；
 * 2. 中部是四个可读指标（服务、模型、工具、版本）；
 * 3. 下方左侧是开始使用清单，右侧是会话/智能体/更新等运维读数；
 * 平台、commit、日志等排障信息统一收进「运行诊断」页，不在首屏制造噪声。
 */
export function CanvasRunPanel({
	state,
	busy,
	controller,
	onGoTools,
	onGoModels,
}: {
	state: CanvasState;
	busy: boolean;
	controller: CanvasController;
	onGoTools: () => void;
	onGoModels: () => void;
}): JSX.Element {
	const { t } = useTranslation();
	const { bridge, progress, update, workflow } = state;
	const running = state.phase === "running";
	const tools = state.tools ?? [];
	const toolGroupCount = new Set(tools.map((tool) => tool.group)).size;
	const projection = bridge.projection;
	const origin = state.origin ?? state.baseUrl;

	const blocked = projection ? projection.blocked : 0;
	/**
	 * 「需要登录」只在后端真的回了 401 时才当告警。
	 *
	 * shim 记的 session.present 只代表「它自己有没有捕获过会话」：浏览器里明明登录着，
	 * 换了端口或重启过 shim 就是 false。上一版据此无条件摆出登录提示，于是每次进页面
	 * 都被要求重新登录一次。会话状态照样在「会话」行里如实显示。
	 */
	const loginConfirmed = state.featuresError === "loginRequired";
	const attention = (loginConfirmed ? 1 : 0) + blocked;
	const modelsConnected = (bridge.models ?? 0) > 0 || (projection?.usable ?? 0) > 0;
	const agentControlOn = state.agentControlTab !== false || state.agentControlExternal !== false;
	const percent = Math.min(100, Math.max(0, Math.round(progress?.percent ?? 0)));
	const updateChecking = update?.checking === true;
	const updateBusy = busy || update?.checking === true || update?.upgrading === true;

	const steps: OverviewStep[] = [
		{
			key: "start",
			title: t("overview.step.start.title"),
			description: t("overview.step.start.description"),
			done: running,
			...(running
				? {}
				: {
						action: {
							label: busy ? t("tab.starting") : t("action.start"),
							variant: "primary" as const,
							disabled: busy,
							onClick: () => void controller.ensureRunning(),
						},
					}),
		},
		{
			key: "open",
			title: t("overview.step.open.title"),
			description: t("overview.step.open.description"),
			done: running && !loginConfirmed,
			...(running
				? {
						action: {
							label: t("action.openCanvas"),
							variant: "secondary" as const,
							disabled: busy,
							onClick: () => void controller.openInBrowser(),
						},
					}
				: {}),
		},
		{
			key: "models",
			title: t("overview.step.models.title"),
			description: t("overview.step.models.description"),
			done: modelsConnected,
			action: {
				label: t("overview.step.go"),
				variant: "ghost" as const,
				disabled: !running,
				onClick: onGoModels,
			},
		},
		{
			key: "agent",
			title: t("overview.step.agent.title"),
			description: t("overview.step.agent.description"),
			done: tools.length > 0,
			action: {
				label: t("overview.step.go"),
				variant: "ghost" as const,
				onClick: onGoTools,
			},
		},
	];

	return (
		<div className="flex flex-col gap-6">
			{attention > 0 ? (
				<section className="canvas-attention-card rounded-xl border border-amber-500/30 bg-amber-500/8 px-4 py-3.5">
					<div className="flex flex-wrap items-start gap-3">
						<span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
							<span aria-hidden="true" className="icon-[solar--danger-triangle-linear] h-4 w-4" />
						</span>
						<div className="min-w-0 flex-1 basis-60">
							<div className="text-[13px] font-semibold text-foreground">{t("run.attentionTitle")}</div>
							<p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
								{loginConfirmed
									? t("login.description")
									: t("bridge.projected", {
											usable: projection?.usable ?? 0,
											requested: projection?.requested ?? 0,
											blocked,
											missing: projection?.missing ?? 0,
										})}
							</p>
						</div>
						<Button
							size="sm"
							variant="primary"
							disabled={busy || (loginConfirmed ? false : !running)}
							onClick={() => {
								if (loginConfirmed) void controller.openInBrowser();
								else onGoModels();
							}}
						>
							{loginConfirmed ? t("login.action") : t("run.openCapabilities")}
						</Button>
					</div>
				</section>
			) : null}

			{/* 首要操作卡：状态、主按钮与访问地址集中在一屏可见区域。 */}
			<section className="canvas-hero-card overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
				<div className="flex flex-col gap-5 p-5 sm:p-6">
					<div className="flex flex-wrap items-start gap-4">
						<img
							src={BRAND_ICON_DATA_URL}
							alt=""
							aria-hidden="true"
							className="h-12 w-12 shrink-0 rounded-xl shadow-sm"
						/>
						<div className="min-w-0 flex-1 basis-64">
							<div className="flex flex-wrap items-center gap-2">
								<h2 className="m-0 text-[18px] leading-tight font-semibold text-foreground">
									{t("overview.heroTitle")}
								</h2>
								<StatusPill tone={PHASE_TONE[state.phase]} dot={PHASE_DOT[state.phase]}>
									{t(`status.${state.phase}`)}
								</StatusPill>
								{state.payloadVersion ? (
									<span className="rounded-md bg-secondary px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
										v{state.payloadVersion}
									</span>
								) : null}
							</div>
							<p className="m-0 mt-1.5 max-w-[42rem] text-[12.5px] leading-relaxed text-muted-foreground">
								{t("overview.heroDescription")}
							</p>
							{state.detail ? (
								<p className="m-0 mt-1.5 text-[12px] leading-relaxed text-muted-foreground">{state.detail}</p>
							) : null}
						</div>
						<div className="flex shrink-0 flex-wrap items-center gap-2">
							{running ? (
								<>
									<Button
										size="lg"
										variant="primary"
										disabled={busy}
										onClick={() => void controller.openInBrowser()}
									>
										<span aria-hidden="true" className="icon-[solar--play-circle-linear] h-4 w-4" />
										{t("action.openCanvas")}
									</Button>
									<Button
										size="lg"
										variant="secondary"
										disabled={busy}
										onClick={() => void controller.restart()}
									>
										{t("action.restart")}
									</Button>
									<Button
										size="lg"
										variant="outline"
										disabled={busy}
										onClick={() => void controller.stop()}
									>
										<span aria-hidden="true" className="icon-[solar--stop-circle-linear] h-4 w-4" />
										{t("action.stop")}
									</Button>
								</>
							) : (
								<Button
									size="lg"
									variant="primary"
									disabled={busy}
									onClick={() => void controller.ensureRunning()}
								>
									<span aria-hidden="true" className="icon-[solar--play-circle-linear] h-4 w-4" />
									{busy ? t("tab.starting") : t("action.start")}
								</Button>
							)}
						</div>
					</div>

					{progress ? (
						<div className="rounded-xl bg-muted/50 px-4 py-3">
							<div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
								<span className="font-medium text-foreground">
									{progress.fileName ?? progress.stage ?? t("tab.preparing")}
								</span>
								<span className="font-mono tabular-nums text-muted-foreground">{percent}%</span>
							</div>
							<div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
								<div
									className="h-full rounded-full bg-primary transition-[width] duration-300"
									style={{ width: `${percent}%` }}
								/>
							</div>
							{progress.totalBytes > 0 ? (
								<p className="m-0 mt-1.5 text-[11px] tabular-nums text-muted-foreground">
									{Math.round(progress.receivedBytes / 1048576)} / {Math.round(progress.totalBytes / 1048576)} MB
								</p>
							) : null}
						</div>
					) : null}

					{origin ? (
						<div className="flex flex-wrap items-center gap-2 border-t border-border/50 pt-3 text-[12px] text-muted-foreground">
							<span className="shrink-0">{t("run.row.origin")}</span>
							<code className="min-w-0 flex-1 truncate rounded-md bg-muted/50 px-2 py-1 font-mono text-[11.5px] text-foreground/80">
								{origin}
							</code>
							<CopyButton
								text={origin}
								label={t("bar.copyAddress")}
								copiedLabel={t("bar.copied")}
								failedLabel={t("bar.copyFailed")}
								className="h-7 px-2 text-[11.5px]"
							/>
						</div>
					) : null}
				</div>
			</section>

			<section aria-label={t("overview.summaryTitle")} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
				<SummaryCard
					icon="icon-[solar--server-square-linear]"
					label={t("overview.metrics.service")}
					value={t(`status.${state.phase}`)}
					hint={t("overview.metrics.serviceHint")}
				/>
				<SummaryCard
					icon="icon-[solar--routing-2-linear]"
					label={t("overview.metrics.models")}
					value={String(bridge.models ?? 0)}
					hint={bridge.executorOnline ? t("bridge.online") : t("bridge.offline")}
				/>
				<SummaryCard
					icon="icon-[solar--widget-5-linear]"
					label={t("overview.metrics.tools")}
					value={String(tools.length)}
					hint={tools.length > 0 ? t("overview.metrics.toolsHint", { groups: toolGroupCount }) : t("tools.loading")}
				/>
				<SummaryCard
					icon="icon-[solar--tag-horizontal-linear]"
					label={t("overview.metrics.version")}
					value={state.payloadVersion ? `v${state.payloadVersion}` : "—"}
					hint={state.canvasVersion ?? undefined}
				/>
			</section>

			<div className="grid gap-5 lg:grid-cols-5">
				<section className="lg:col-span-3">
					<SectionHeading title={t("overview.quickStart")} hint={t("overview.quickStartHint")} />
					<div className="canvas-glass-card overflow-hidden rounded-xl">
						{steps.map((step, index) => (
							<div
								key={step.key}
								className={cn(
									"flex flex-wrap items-start gap-3 px-4 py-3.5",
									index > 0 && "border-t border-border/50",
								)}
							>
								<span
									className={cn(
										"mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold",
										step.done
											? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
											: "bg-secondary text-muted-foreground",
									)}
								>
									{step.done ? (
										<span aria-hidden="true" className="icon-[solar--check-circle-bold] h-4 w-4" />
									) : (
										index + 1
									)}
								</span>
								<div className="min-w-0 flex-1 basis-52">
									<div className="flex flex-wrap items-center gap-2">
										<h3 className="m-0 text-[13px] leading-[1.45] font-medium text-foreground">
											{step.title}
										</h3>
										{step.done ? (
											<span className="text-[11px] text-emerald-600 dark:text-emerald-400">
												{t("overview.step.done")}
											</span>
										) : null}
									</div>
									<p className="m-0 mt-1 text-[12px] leading-relaxed text-muted-foreground">
										{step.description}
									</p>
								</div>
								{step.action ? (
									<Button
										size="sm"
										variant={step.action.variant ?? "outline"}
										disabled={step.action.disabled}
										onClick={step.action.onClick}
									>
										{step.action.label}
									</Button>
								) : null}
							</div>
						))}
					</div>
				</section>

				<div className="flex flex-col gap-5 lg:col-span-2">
					<section>
						<SectionHeading title={t("overview.serviceTitle")} />
						<div className="canvas-glass-card overflow-hidden rounded-xl">
							<SettingRow title={t("overview.accountSession")} description={t("run.session.hint")}>
								<MetricPill
									value={loginConfirmed ? t("run.session.missing") : t("run.session.ready")}
									tone={loginConfirmed ? "warning" : "success"}
								/>
								<Button
									size="sm"
									variant="ghost"
									disabled={busy}
									onClick={() => void controller.reloadAll()}
								>
									{t("session.recheck")}
								</Button>
							</SettingRow>
							<SettingRow title={t("run.agentControl.title")} description={t("run.agentControl.hint")}>
								<Button
									size="sm"
									variant={agentControlOn ? "primary" : "outline"}
									disabled={!running}
									onClick={() => void controller.setAgentControl({ tab: !agentControlOn, external: !agentControlOn })}
								>
									{agentControlOn ? t("run.agentControl.on") : t("run.agentControl.off")}
								</Button>
								{state.agentViewers ? (
									<>
										<MetricPill
											value={state.agentViewers.tab}
											unit={t("run.agentControl.tabShort")}
											tone="muted"
										/>
										<MetricPill
											value={state.agentViewers.external}
											unit={t("run.agentControl.externalShort")}
											tone="muted"
										/>
									</>
								) : null}
							</SettingRow>
							<SettingRow
								title={t("overview.workflowTitle")}
								description={workflow ? t("run.workflowNoGeneration") : t("run.workflowEmpty")}
							>
								{workflow ? (
									<MetricPill value={workflow.nodes} unit={t("overview.workflowNodes")} />
								) : (
									<MetricPill value="—" tone="muted" />
								)}
							</SettingRow>
						</div>
					</section>

					<section>
						<SectionHeading title={t("update.title")} hint={update?.detail ?? t("update.neverChecked")} />
						<div className="canvas-glass-card overflow-hidden rounded-xl">
							<SettingRow
								title={t("update.current")}
								description={
									update?.installedAt ? t("update.installedAt", { time: update.installedAt }) : undefined
								}
							>
								<MetricPill
									value={update?.current ?? state.payloadVersion ?? "—"}
									tone={update?.upgradeAvailable ? "warning" : "success"}
								/>
								<Button
									size="sm"
									variant="outline"
									disabled={updateBusy || update?.bundled === true}
									onClick={() => void controller.checkForUpdates()}
								>
									{updateChecking ? t("update.checking") : t("update.check")}
								</Button>
							</SettingRow>
							{update?.upgradeAvailable ? (
								<SettingRow title={t("update.available", { version: update.available ?? "" })}>
									<Button
										size="sm"
										variant="primary"
										disabled={updateBusy}
										onClick={() => void controller.upgradeRuntime()}
									>
										{update?.upgrading ? t("update.upgrading") : t("update.upgrade")}
									</Button>
								</SettingRow>
							) : null}
						</div>
					</section>
				</div>
			</div>
		</div>
	);
}
