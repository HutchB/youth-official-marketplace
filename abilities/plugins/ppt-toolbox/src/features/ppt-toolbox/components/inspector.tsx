import type { ReactNode } from "react";
import type { AiMode, Translate } from "../types";

export type InspectorTab = "notes" | "summary";

interface InspectorProps {
	activeTab: InspectorTab;
	aiMode: AiMode;
	t: Translate;
	onTab: (tab: InspectorTab) => void;
	onCloseAi: () => void;
	children: ReactNode;
}

export function Inspector({ activeTab, aiMode, t, onTab, onCloseAi, children }: InspectorProps) {
	return (
		<aside className="flex h-full w-[300px] shrink-0 flex-col bg-surface">
			{aiMode ? (
				<div className="mx-3 mt-3 flex h-11 shrink-0 items-center gap-2 rounded-card bg-panel pl-3 pr-1.5">
					<span
						className={`icon-[lucide--${
							aiMode === "page" ? "layout-template" : aiMode === "selection" ? "crop" : "file-plus"
						}] text-[16px] text-primary`}
						aria-hidden="true"
					/>
					<span className="text-[13px] font-semibold text-foreground">
						{aiMode === "page" ? t("ai.pageTitle") : aiMode === "selection" ? t("ai.selectionTitle") : t("ai.newTitle")}
					</span>
					<span className="text-[11px] text-faint">{t("ai.chatAi")}</span>
					<button
						type="button"
						onClick={onCloseAi}
						aria-label={t("ai.cancel")}
						title={t("ai.cancel")}
						className="ml-auto flex size-7 items-center justify-center rounded-lg text-faint transition-colors hover:bg-raised hover:text-foreground"
					>
						<span className="icon-[lucide--x] text-[15px]" aria-hidden="true" />
					</button>
				</div>
			) : (
				<div className="mx-3 mt-3 flex shrink-0 items-center gap-1 rounded-card bg-panel p-1">
					<button
						type="button"
						aria-pressed={activeTab === "notes"}
						onClick={() => onTab("notes")}
						className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-[12px] font-medium transition-colors ${
							activeTab === "notes" ? "bg-raised text-foreground" : "text-faint hover:text-muted"
						}`}
					>
						<span className={`icon-[lucide--notebook-pen] text-[13px] ${activeTab === "notes" ? "text-primary" : ""}`} aria-hidden="true" />
						{t("slides.notes")}
					</button>
					<button
						type="button"
						aria-pressed={activeTab === "summary"}
						onClick={() => onTab("summary")}
						className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-[12px] font-medium transition-colors ${
							activeTab === "summary" ? "bg-raised text-foreground" : "text-faint hover:text-muted"
						}`}
					>
						<span className={`icon-[lucide--layout-list] text-[13px] ${activeTab === "summary" ? "text-primary" : ""}`} aria-hidden="true" />
						{t("summary.tab")}
					</button>
				</div>
			)}
			<div className="flex min-h-0 flex-1 flex-col">{children}</div>
		</aside>
	);
}
