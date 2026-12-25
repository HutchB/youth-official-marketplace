import { useState, type Dispatch, type SetStateAction } from "react";
import { composeEditRequest, placementLabel, type EditRequest } from "../../../domain/edit-request";
import {
	createPageDraft,
	draftPlacementAfter,
	removePageDraft,
	updatePageDraft,
	type DeckEntry,
	type PageDraft,
	type PageDraftKind,
} from "../../../domain/page-draft";
import type { PptProjectInfo, PptSlideEntry } from "../../../domain/project";
import { getPptToolboxRuntime } from "../../../runtime";
import { formatClock } from "../format";
import type { AiMode, SlideSelection, Translate } from "../types";
import type { AiHistoryEntry } from "../components/ai-panel";

export interface PptAiContext {
	cwd: string | null;
	locale: string;
	t: Translate;
	selectedProject: PptProjectInfo | null;
	slides: PptSlideEntry[];
	drafts: PageDraft[];
	slide: PptSlideEntry | undefined;
	selection: SlideSelection | null;
	refresh: () => void;
	bumpRefresh: () => void;
}

export interface PptAiActions {
	aiMode: AiMode;
	openAi: (mode: AiMode) => void;
	closeAi: () => void;
	prompt: string;
	setPrompt: (value: string) => void;
	sending: boolean;
	history: AiHistoryEntry[];
	setHistory: Dispatch<SetStateAction<AiHistoryEntry[]>>;
	selectedDraftId: string | null;
	selectDraftId: (id: string | null) => void;
	editingDraftId: string | null;
	newKind: PageDraftKind;
	setNewKind: (kind: PageDraftKind) => void;
	selectedDraft: PageDraft | undefined;
	editingDraft: PageDraft | undefined;
	placementText: string;
	handleSelectDraft: (draft: PageDraft) => void;
	handleDeleteDraft: (id: string) => Promise<void>;
	handleCopy: () => Promise<void>;
	handleSend: () => Promise<void>;
	resetForProject: () => void;
	clearEditing: () => void;
}

/** Draft / AI request state machine for the workspace view (ADR 0002). */
export function usePptAiActions(ctx: PptAiContext): PptAiActions {
	const {
		cwd,
		locale,
		t,
		selectedProject,
		slides,
		drafts,
		slide,
		selection,
		refresh,
		bumpRefresh,
	} = ctx;
	const [aiMode, setAiMode] = useState<AiMode>(null);
	const [prompt, setPrompt] = useState("");
	const [sending, setSending] = useState(false);
	const [history, setHistory] = useState<AiHistoryEntry[]>([]);
	const [selectedDraftId, setSelectedDraftId] = useState<string | null>(null);
	const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
	const [newKind, setNewKind] = useState<PageDraftKind>("summary");

	const selectedDraft = selectedDraftId ? drafts.find((item) => item.id === selectedDraftId) : undefined;
	const editingDraft = editingDraftId ? drafts.find((item) => item.id === editingDraftId) : undefined;
	const selectedEntry: DeckEntry | undefined = selectedDraft
		? { type: "draft", draft: selectedDraft }
		: slide
			? { type: "page", slide }
			: undefined;

	const placementTextOf = (draftToPlace: PageDraft | undefined): string => {
		const placement = draftToPlace ? draftToPlace.placement : draftPlacementAfter(selectedEntry, slides, drafts);
		return placementLabel(placement, slides, drafts, t("placement.end"));
	};
	const placementText = placementTextOf(editingDraft);

	const closeAi = (): void => {
		setAiMode(null);
		setEditingDraftId(null);
	};

	const resetForProject = (): void => {
		setSelectedDraftId(null);
		setEditingDraftId(null);
		setAiMode(null);
		setPrompt("");
	};

	const clearEditing = (): void => setEditingDraftId(null);

	const composePagePrompt = (): string => {
		if (!selectedProject || !slide) return "";
		const mode = aiMode === "selection" ? "selection" : "page";
		const request: EditRequest = {
			scope: mode === "selection" ? "region" : "page",
			projectTitle: selectedProject.title || selectedProject.name,
			slide: { number: slide.number, name: slide.name },
			...(mode === "selection" && selection ? { selection } : {}),
			brief: prompt.trim(),
		};
		return composeEditRequest(request, {
			prefix: () =>
				t(mode === "selection" ? "ai.promptPrefix.selection" : "ai.promptPrefix.page", {
					number: slide.number,
					name: slide.name,
				}),
			selectionRegion: (values) => t("view.editTargetSelection", values),
			defaultBrief: () => t(mode === "selection" ? "slides.editSelection" : "slides.editThis"),
		});
	};

	const composeNewPagePrompt = (target: PageDraft): string => {
		if (!selectedProject) return "";
		const placement = placementLabel(target.placement, slides, drafts, t("placement.end"));
		const kind = t(`ai.chipKind.${target.kind}`);
		return composeEditRequest(
			{
				scope: "new-page",
				projectTitle: selectedProject.title || selectedProject.name,
				brief: prompt.trim(),
				draftId: target.id,
				placementLabel: placement,
			},
			{
				prefix: () => t("ai.promptPrefix.new", { id: target.id, placement, kind }),
				defaultBrief: () => t("ai.defaultBrief"),
				placement: (label) => t("ai.draftPlacement", { placement: label }),
			},
		);
	};

	/** Persist the planned page before anything is copied or sent (ADR 0002). */
	const ensureNewDraft = async (): Promise<PageDraft | null> => {
		const runtime = getPptToolboxRuntime();
		if (!runtime || !selectedProject) return null;
		const brief = prompt.trim() || t("ai.defaultBrief");
		if (editingDraft) {
			const updated = await updatePageDraft(runtime.fs, selectedProject.root, editingDraft.id, {
				brief,
				kind: newKind,
				status: "requested",
				error: null,
			});
			if (!updated) return null;
			refresh();
			bumpRefresh();
			return updated;
		}
		const placement = draftPlacementAfter(selectedEntry, slides, drafts);
		const created = await createPageDraft(runtime.fs, selectedProject.root, {
			placement,
			kind: newKind,
			brief,
			status: "requested",
		});
		setEditingDraftId(created.id);
		setSelectedDraftId(created.id);
		refresh();
		bumpRefresh();
		return created;
	};

	const handleCopy = async (): Promise<void> => {
		const runtime = getPptToolboxRuntime();
		if (!runtime || !selectedProject) return;
		let text = "";
		if (aiMode === "new") {
			if (!prompt.trim()) return;
			let target: PageDraft | null = editingDraft ?? null;
			if (!target) {
				try {
					target = await ensureNewDraft();
				} catch (cause) {
					runtime.notify({ message: t("view.draftSaveFailed"), variant: "error", error: cause });
					return;
				}
			}
			if (!target) return;
			text = composeNewPagePrompt(target);
		} else {
			text = composePagePrompt();
		}
		if (!text) return;
		try {
			await navigator.clipboard.writeText(text);
			runtime.notify({ message: t("view.editPromptCopied"), variant: "success" });
		} catch (cause) {
			runtime.notify({ message: t("view.editPromptCopyFailed"), variant: "warning", error: cause });
		}
	};

	const handleSend = async (): Promise<void> => {
		const runtime = getPptToolboxRuntime();
		if (!runtime || !selectedProject || sending) return;
		if (aiMode === "new") {
			if (!prompt.trim()) return;
			if (!runtime.sendPrompt) {
				await handleCopy();
				return;
			}
			setSending(true);
			try {
				let target: PageDraft | null;
				try {
					target = await ensureNewDraft();
				} catch (cause) {
					runtime.notify({ message: t("view.draftSaveFailed"), variant: "error", error: cause });
					return;
				}
				if (!target) return;
				const text = composeNewPagePrompt(target);
				const result = await runtime.sendPrompt(text, cwd ?? undefined);
				if (result.ok) {
					runtime.notify({ message: t("view.draftSent"), variant: "success" });
					const entry: AiHistoryEntry = {
						slideName: target.id,
						time: formatClock(Date.now(), locale),
						text: prompt.trim(),
						scope: "new",
					};
					setHistory((entries) => [entry, ...entries].slice(0, 6));
					setPrompt("");
					setAiMode(null);
					setSelectedDraftId(target.id);
					setEditingDraftId(null);
					refresh();
					bumpRefresh();
				} else {
					await updatePageDraft(runtime.fs, selectedProject.root, target.id, {
						status: "failed",
						error: result.error ?? undefined,
					});
					runtime.notify({ message: t("view.draftSendFailed"), variant: "error" });
					refresh();
					bumpRefresh();
				}
			} catch (cause) {
				runtime.notify({ message: t("view.draftSendFailed"), variant: "error", error: cause });
			} finally {
				setSending(false);
			}
			return;
		}
		if (!slide) return;
		if (aiMode === "selection" && !selection) return;
		const text = composePagePrompt();
		if (!text) return;
		if (!runtime.sendPrompt) {
			await handleCopy();
			return;
		}
		setSending(true);
		try {
			const result = await runtime.sendPrompt(text, cwd ?? undefined);
			if (result.ok) {
				runtime.notify({ message: t("view.editSent"), variant: "success" });
				const scope: "page" | "selection" = aiMode === "selection" ? "selection" : "page";
				const entry: AiHistoryEntry = {
					slideName: slide.name,
					time: formatClock(Date.now(), locale),
					text: prompt.trim() || (aiMode === "selection" ? t("slides.editSelection") : t("slides.editThis")),
					scope,
				};
				setHistory((entries) => [entry, ...entries].slice(0, 6));
				setPrompt("");
			} else {
				runtime.notify({ message: `${t("view.editSendFailed")} ${result.error ?? ""}`.trim(), variant: "error" });
			}
		} catch (cause) {
			runtime.notify({ message: t("view.editSendFailed"), variant: "error", error: cause });
		} finally {
			setSending(false);
		}
	};

	const openAi = (mode: AiMode): void => {
		if (!mode) {
			closeAi();
			return;
		}
		if (mode === "new") {
			if (aiMode === "new" && !editingDraftId) {
				setAiMode(null);
				return;
			}
			setAiMode("new");
			setEditingDraftId(null);
			setPrompt("");
			return;
		}
		setAiMode((current) => (current === mode ? null : mode));
		setPrompt("");
	};

	const handleSelectDraft = (target: PageDraft): void => {
		setSelectedDraftId(target.id);
		setEditingDraftId(target.id);
		setAiMode("new");
		setPrompt(target.brief);
		setNewKind(target.kind);
	};

	const handleDeleteDraft = async (id: string): Promise<void> => {
		const runtime = getPptToolboxRuntime();
		if (!runtime || !selectedProject) return;
		try {
			await removePageDraft(runtime.fs, selectedProject.root, id);
			if (selectedDraftId === id) setSelectedDraftId(null);
			if (editingDraftId === id) {
				setEditingDraftId(null);
				if (aiMode === "new") setAiMode(null);
			}
			refresh();
			bumpRefresh();
		} catch (cause) {
			runtime.notify({ message: t("view.draftDeleteFailed"), variant: "error", error: cause });
		}
	};

	return {
		aiMode,
		openAi,
		closeAi,
		prompt,
		setPrompt,
		sending,
		history,
		setHistory,
		selectedDraftId,
		selectDraftId: setSelectedDraftId,
		editingDraftId,
		newKind,
		setNewKind,
		selectedDraft,
		editingDraft,
		placementText,
		handleSelectDraft,
		handleDeleteDraft,
		handleCopy,
		handleSend,
		resetForProject,
		clearEditing,
	};
}
