import { useTranslation } from "@vetta-org/plugin-sdk";
import type { JSX } from "react";

/**
 * 能力详情页的「打开工作台」入口（ui.slot.ability-detail）。
 *
 * 与左侧菜单的 workspace-view 指向同一个页面：用户看完详情不必再猜入口在哪，
 * 点按钮即可直接打开对应工作区。按钮文案跟随宿主语言（插件 locales）。
 */
export function createAbilityWorkbenchEntry(openWorkbench: () => void) {
	return function AbilityWorkbenchEntry({
		installed = true,
		enabled = true,
	}: {
		abilityId?: string;
		installed?: boolean;
		enabled?: boolean;
	}): JSX.Element {
		const { t } = useTranslation();
		const canOpen = installed && enabled;
		return (
			<div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
				<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
					<span className="icon-[solar--widget-2-linear] h-4 w-4" />
				</span>
				<div className="min-w-0 flex-1">
					<div className="text-[13px] font-semibold text-foreground">{t("abilityEntry.title")}</div>
					<p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
						{t("abilityEntry.description")}
					</p>
				</div>
				<button
					type="button"
					disabled={!canOpen}
					onClick={() => {
						if (canOpen) openWorkbench();
					}}
					className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 text-[12px] font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
				>
					<span className="icon-[solar--arrow-right-up-linear] h-3.5 w-3.5" />
					{canOpen ? t("abilityEntry.action") : t("abilityEntry.disabled")}
				</button>
			</div>
		);
	};
}
