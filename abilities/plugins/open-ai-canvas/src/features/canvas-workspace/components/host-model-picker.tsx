import { useTranslation } from "@vetta-org/plugin-sdk";
import { Button } from "@vetta-org/ui";
import { useEffect, useState, type JSX } from "react";
import type { CanvasController, CanvasState } from "../../../runtime.ts";
import { MetricPill } from "../../../shared/components/setting-section.tsx";

/**
 * 宿主模型选择与同步。
 *
 * 勾选要同步的模型 →「同步所选」只把这些模型写进画布；「一键同步」按当前身份把
 * 文本/图片/视频全部同步一遍。清单来自 runtime 的 hostModelChoices（ctx.ai + ctx.media）。
 */
export function HostModelPicker({
	state,
	busy,
	controller,
}: {
	state: CanvasState;
	busy: boolean;
	controller: CanvasController;
}): JSX.Element {
	const { t } = useTranslation();
	const choices = state.bridge.hostModelChoices ?? [];
	const [selected, setSelected] = useState<Set<string>>(new Set());
	const running = state.phase === "running";
	const canAct = !busy && running && !state.bridge.busy;

	useEffect(() => {
		if (running) void controller.loadHostModelChoices();
	}, [controller, running]);

	useEffect(() => {
		// 清单刷新后保留已有选择，只去掉已不存在的 key。
		setSelected((prev) => {
			if (prev.size === 0) return prev;
			const keys = new Set(choices.map((item) => item.key));
			const next = new Set([...prev].filter((key) => keys.has(key)));
			return next.size === prev.size ? prev : next;
		});
	}, [choices]);

	const toggle = (key: string): void => {
		setSelected((prev) => {
			const next = new Set(prev);
			if (next.has(key)) next.delete(key);
			else next.add(key);
			return next;
		});
	};

	const selectedCount = selected.size;
	const allSelected = choices.length > 0 && selectedCount === choices.length;

	return (
		<section>
			<div className="mb-2 flex min-w-0 items-center gap-2 px-0.5">
				<h2 className="m-0 min-w-0 flex-1 truncate text-[13px] font-semibold text-foreground">
					{t("bridge.picker.title")}
				</h2>
				<MetricPill value={choices.length} tone="muted" />
				<Button
					size="sm"
					variant="ghost"
					disabled={!canAct || choices.length === 0}
					onClick={() => setSelected(allSelected ? new Set() : new Set(choices.map((item) => item.key)))}
				>
					{allSelected ? t("bridge.picker.clearAll") : t("bridge.picker.selectAll")}
				</Button>
			</div>
			<div className="canvas-glass-card overflow-hidden rounded-xl">
				{choices.length === 0 ? (
					<div className="px-3.5 py-3 text-[11.5px] text-muted-foreground">
						{running ? t("bridge.picker.empty") : t("models.needsRunning")}
					</div>
				) : (
					<div className="max-h-56 overflow-y-auto p-1.5">
						{choices.map((choice) => {
							const checked = selected.has(choice.key);
							return (
								<label
									key={choice.key}
									className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] hover:bg-muted/50"
								>
									<input
										type="checkbox"
										className="size-3.5 accent-[var(--primary)]"
										checked={checked}
										onChange={() => toggle(choice.key)}
									/>
									<span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
										{t(`bridge.picker.kind.${choice.kind}`)}
									</span>
									<span className="min-w-0 flex-1 truncate" title={choice.modelKey}>
										{choice.name}
									</span>
								</label>
							);
						})}
					</div>
				)}
				<div className="flex items-center justify-end gap-1.5 border-t border-border/30 px-3.5 py-2.5">
					<Button
						size="sm"
						variant="outline"
						disabled={!canAct || selectedCount === 0}
						onClick={() => void controller.syncSelectedHostModels([...selected])}
					>
						{t("bridge.picker.syncSelected", { count: selectedCount })}
					</Button>
					<Button
						size="sm"
						variant="primary"
						disabled={!canAct}
						onClick={() => void controller.connectHostModelsToCanvas()}
					>
						{t("bridge.picker.syncAll")}
					</Button>
				</div>
			</div>
		</section>
	);
}
