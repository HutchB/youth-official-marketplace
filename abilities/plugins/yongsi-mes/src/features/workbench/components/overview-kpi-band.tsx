import type { ReactNode } from "react";
import { IconTile } from "../../../shared/components/icon-tile.js";
import { TONES, type ToneName } from "../../../shared/styles/palette.js";

export interface OverviewKpiItem {
	label: string;
	value: string;
	sub: ReactNode;
	icon: string;
	tone: ToneName;
	hot?: boolean;
}

/** 概览顶部的一体化 KPI 带：2×2 / 4 列细分隔线，不再拆成四张浮卡。 */
export function OverviewKpiBand({ items }: { items: readonly OverviewKpiItem[] }) {
	return (
		<section className="mes-kpi-grid overflow-hidden rounded-xl border border-border bg-card">
			{items.map((item) => (
				<article key={item.label} className={`mes-kpi flex min-w-0 flex-col gap-2.5 ${item.hot ? "mes-hot-tile" : ""}`}>
					<div className="flex items-center justify-between gap-2">
						<span className="text-[12px] leading-[18px] text-muted-foreground">{item.label}</span>
						<IconTile icon={item.icon} tone={item.tone} size="sm" />
					</div>
					<div
						className="text-[28px] font-semibold leading-none tracking-tight tabular-nums text-foreground"
						style={item.hot ? { color: TONES.rose.color } : undefined}
					>
						{item.value}
					</div>
					<div className="text-[11px] leading-4 text-muted-foreground">{item.sub}</div>
				</article>
			))}
		</section>
	);
}
