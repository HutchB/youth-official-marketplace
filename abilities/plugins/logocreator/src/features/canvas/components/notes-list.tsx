import type { JSX } from "react";
import { useTranslation } from "@vetta-org/plugin-sdk";
import type { CanvasNote } from "../../../domain/notes";
import { BUTTON_SECONDARY, FOCUS_RING, NOTE_DOT, NOTE_SOFT } from "../../../shared/styles/tokens";
import { IconCheck } from "../../../shared/components/icons";

export interface NotesListProps {
	notes: CanvasNote[];
	onRemove: (id: string) => void;
	onHandToAgent: () => void;
	/** A run is in flight; sending a second turn would interleave. */
	busy: boolean;
	/**
	 * Why the hand-off is unavailable, already localised. Shown instead of a silently
	 * disabled button: "没有活跃会话" and "会话在别的项目" need different actions.
	 */
	blockedReason?: string | null;
	/** A session will be created for this send — worth saying before the click. */
	needsSession?: boolean;
	/** 会话属于另一个工作区：仍然会发进它，但要先告诉用户。 */
	workspaceMismatch?: boolean;
}

/**
 * The pending notes, as a checklist the user can review before handing over.
 *
 * The send button lives here rather than beside "Design": pinning a note and
 * asking the agent to act on it are one intention, and a hand-off button sitting
 * next to the generate button reads as a second way to *design*, which it is not.
 */
export function NotesList({
	notes,
	onRemove,
	onHandToAgent,
	busy,
	blockedReason,
	needsSession,
	workspaceMismatch = false,
}: NotesListProps): JSX.Element | null {
	const { t } = useTranslation();
	const pending = notes.filter((note) => note.status === "pending");
	if (pending.length === 0) return null;

	return (
		<section className="space-y-1.5" aria-label={t("notes.listTitle")}>
			<div className="flex items-center justify-between">
				<span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
					{t("notes.listTitle", { count: pending.length })}
				</span>
				<button
					type="button"
					onClick={onHandToAgent}
					disabled={busy || pending.length === 0}
					aria-label={t("notes.handToAgent")}
					title={blockedReason ?? (needsSession ? t("notes.handoff.willCreate") : t("notes.handToAgent"))}
					className={`${BUTTON_SECONDARY} ${FOCUS_RING} h-7 text-[11px]`}
				>
					<IconCheck className="size-3" />
					{t("notes.handToAgent")}
				</button>
			</div>
			{/* 交互说明只在列表顶部出现一次：用户需要知道这些备注会被逐条交给 agent。 */}
			<p className="text-[10px] leading-snug text-muted-foreground">{t("notes.hint")}</p>
			{workspaceMismatch ? (
				<p className="text-[10px] leading-snug text-muted-foreground">{t("notes.handoff.otherWorkspaceHint")}</p>
			) : null}
			{blockedReason ? <p className="text-[10px] leading-snug text-muted-foreground">{blockedReason}</p> : null}
			<ul className="space-y-1">
				{pending.map((note, index) => (
					<li key={note.id} className={`flex items-start gap-1.5 rounded-lg ${NOTE_SOFT} px-2 py-1`}>
						<span className={`mt-[1px] flex size-4 shrink-0 items-center justify-center rounded-full ${NOTE_DOT} text-[9px] font-semibold text-white`}>
							{index + 1}
						</span>
						<span className="min-w-0 flex-1 break-words text-[11px] leading-snug text-foreground">
							{note.text}
							{/* 部位是「点了哪里」的直接反馈：算出来了就该看到，否则用户不知道这条指标志还是字标。 */}
							{note.part ? (
								<span className="ml-1 whitespace-nowrap rounded bg-background/70 px-1 py-px text-[9px] text-muted-foreground">
									{t(`notes.part.${note.part}`)}
								</span>
							) : note.scope === "global" ? (
								<span className="ml-1 whitespace-nowrap rounded bg-background/70 px-1 py-px text-[9px] text-muted-foreground">
									{t("notes.scopeExplain")}
								</span>
							) : null}
						</span>
						<button
							type="button"
							onClick={() => onRemove(note.id)}
							aria-label={t("notes.remove")}
							className="shrink-0 px-0.5 text-[12px] leading-none text-muted-foreground hover:text-destructive"
						>
							×
						</button>
					</li>
				))}
			</ul>
		</section>
	);
}
