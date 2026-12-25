/**
 * 能力详情页的「打开影策工作台」入口。
 *
 * 能力中心详情此前只有静态说明：用户看完不知道工作台在哪里，也没有可点的入口。
 * 这里注册到 `ui.slot.ability-detail`，提供直达独立工作台的主按钮，并写明左侧菜单
 * 与会话输入栏两个入口位置。
 */
import { useTranslation } from "@vetta-org/plugin-sdk";
import { Button } from "@vetta-org/ui";
import type { JSX } from "react";
import { BRAND_ICON_DATA_URL } from "../../brand-icon.ts";

export interface AbilityWorkbenchEntryProps {
	abilityId?: string;
	installed?: boolean;
	enabled?: boolean;
	onOpen?: () => void;
}

export function AbilityWorkbenchEntry({
	installed = true,
	enabled = true,
	onOpen,
}: AbilityWorkbenchEntryProps): JSX.Element {
	const { t } = useTranslation();
	const canOpen = installed && enabled && typeof onOpen === "function";

	return (
		<div className="canvas-workbench-entry flex flex-wrap items-center gap-4 rounded-xl border border-border/70 bg-card px-4 py-4 text-foreground shadow-sm">
			<img
				src={BRAND_ICON_DATA_URL}
				alt=""
				aria-hidden="true"
				className="h-10 w-10 shrink-0 rounded-[10px] shadow-sm"
			/>
			<div className="min-w-0 flex-1 basis-60">
				<div className="text-[14px] font-semibold leading-snug">{t("abilityEntry.title")}</div>
				<p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">{t("abilityEntry.description")}</p>
				<p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">{t("abilityEntry.hint")}</p>
			</div>
			<Button
				type="button"
				size="lg"
				variant="primary"
				disabled={!canOpen}
				onClick={() => onOpen?.()}
				title={canOpen ? t("abilityEntry.openTitle") : t("abilityEntry.disabled")}
			>
				<span aria-hidden="true" className="icon-[solar--arrow-right-up-linear] h-4 w-4" />
				{canOpen ? t("abilityEntry.open") : t("abilityEntry.disabled")}
			</Button>
		</div>
	);
}
