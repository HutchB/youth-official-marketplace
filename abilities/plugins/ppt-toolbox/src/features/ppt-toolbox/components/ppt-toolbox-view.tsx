import { useEffect, useRef, useState } from "react";
import { useActiveConversation, useTranslation } from "@vetta-org/plugin-sdk";
import { placementLabel } from "../../../domain/edit-request";
import { deckEntryKey, mergeDeckEntries } from "../../../domain/page-draft";
import type { PptExportEntry } from "../../../domain/project";
import { writeSlideNotes } from "../../../domain/project-scan";
import { Button } from "../../../shared/components/button";
import { getPptToolboxRuntime } from "../../../runtime";
import {
	peekPendingPptFocusRoot,
	subscribePptToolboxFocus,
	takePendingPptFocusRoot,
} from "../../../shared/events/ppt-toolbox-refresh";
import { usePptAiActions } from "../hooks/use-ppt-ai-actions";
import { usePptProjectDetail } from "../hooks/use-ppt-project-detail";
import { usePptProjects } from "../hooks/use-ppt-projects";
import { formatClock } from "../format";
import {
	selectionPixels,
	ZOOM_FIT,
	type SlideSelection,
} from "../types";
import { AiPanel } from "./ai-panel";
import { Inspector, type InspectorTab } from "./inspector";
import { LibraryOverview } from "./library-overview";
import { NotesPanel } from "./notes-panel";
import { PlannedStage } from "./planned-stage";
import { PresentOverlay } from "./present-overlay";
import { ProjectLibrary } from "./project-library";
import { SlideRail } from "./slide-rail";
import { SlideStage } from "./slide-stage";
import { StatusBar } from "./status-bar";
import { SummaryPanel } from "./summary-panel";
import { ToolStrip } from "./tool-strip";
import { WorkspaceTopBar } from "./workspace-top-bar";

function latestExport(exports: PptExportEntry[]): PptExportEntry | undefined {
	return [...exports].sort((a, b) => b.modifiedAt - a.modifiedAt)[0];
}

export function PptToolboxView() {
	const { t, locale } = useTranslation();
	const conversation = useActiveConversation();
	const cwd = conversation?.cwd ?? null;
	const { projects, loading, error, refresh } = usePptProjects(cwd);
	const [selectedRoot, setSelectedRoot] = useState<string | null>(null);
	const [refreshVersion, setRefreshVersion] = useState(0);
	const [view, setView] = useState<"workspace" | "library">("workspace");
	const [slideIndex, setSlideIndex] = useState(0);
	const [selection, setSelection] = useState<SlideSelection | null>(null);
	const [draft, setDraft] = useState<{ root: string; slide: string; value: string } | null>(null);
	const [saving, setSaving] = useState(false);
	const [zoom, setZoom] = useState(ZOOM_FIT);
	const [tab, setTab] = useState<InspectorTab>("notes");
	const [presenting, setPresenting] = useState(false);
	const prevSlidesRef = useRef<{ root: string; names: string[] }>({ root: "", names: [] });
	const slideIndexRef = useRef(slideIndex);
	slideIndexRef.current = slideIndex;
	const lastMaterializeRef = useRef<number | null>(null);
	const notifiedStoreErrorRef = useRef<string | null>(null);

	const selected = projects.find((project) => project.root === selectedRoot) ?? null;
	const { detail, slideImages, loading: detailLoading, error: detailError } = usePptProjectDetail(
		cwd,
		selected,
		refreshVersion,
	);
	const activeDetail = detail && selected && detail.root === selected.root ? detail : null;
	const selectedProject = activeDetail ?? selected;
	const slides = activeDetail?.slides ?? selected?.slides ?? [];
	const drafts = selectedProject?.drafts ?? [];
	const entries = mergeDeckEntries(slides, drafts);

	const slide = slides[slideIndex];
	const slideName = slide?.name;
	const projectRoot = selectedProject?.root;
	const bumpRefresh = (): void => setRefreshVersion((value) => value + 1);
	const ai = usePptAiActions({
		cwd,
		locale,
		t,
		selectedProject: selectedProject ?? null,
		slides,
		drafts,
		slide,
		selection,
		refresh,
		bumpRefresh,
	});
	const {
		aiMode,
		openAi,
		prompt,
		setPrompt,
		sending,
		history,
		setHistory,
		selectedDraftId,
		selectDraftId,
		editingDraftId,
		newKind,
		setNewKind,
		selectedDraft,
		editingDraft,
		placementText,
		handleSelectDraft: selectDraft,
		handleDeleteDraft,
		handleCopy,
		handleSend,
		resetForProject,
		closeAi,
	} = ai;

	useEffect(() => {
		const pending = peekPendingPptFocusRoot();
		if (pending && projects.some((project) => project.root === pending)) {
			takePendingPptFocusRoot();
			setSelectedRoot(pending);
			setView("workspace");
			return;
		}
		setSelectedRoot((current) => {
			if (current && projects.some((project) => project.root === current)) return current;
			return projects[0]?.root ?? null;
		});
	}, [projects]);

	useEffect(() => {
		return subscribePptToolboxFocus(({ root }) => {
			setSelectedRoot(root);
			setView("workspace");
			setRefreshVersion((value) => value + 1);
		});
	}, []);

	useEffect(() => {
		setSelection(null);
	}, [selectedRoot]);

	// Follow the selected page across a materialize rename (ADR 0003): map old name to its
	// new name, keep the selection on the same page, and fall back to the same position.
	useEffect(() => {
		const root = selectedProject?.root ?? "";
		const names = slides.map((item) => item.name);
		const prev = prevSlidesRef.current;
		if (root && prev.root === root) {
			const oldIndex = slideIndexRef.current;
			const oldName = prev.names[oldIndex];
			const materialize = selectedProject?.lastMaterialize;
			const mappedName = oldName
				? (materialize?.renames[oldName] ??
					(selectedDraftId && materialize?.draftId === selectedDraftId ? materialize.newName : undefined) ??
					oldName)
				: undefined;
			const targetName = mappedName;
			const targetIndex = targetName ? names.indexOf(targetName) : -1;
			if (targetIndex >= 0) {
				if (targetIndex !== oldIndex) setSlideIndex(targetIndex);
			} else if (slides.length > 0 && oldIndex >= slides.length) {
				setSlideIndex(0);
				setSelection(null);
			} else if (oldName && targetName === oldName) {
				// Page disappeared (deleted or replaced); clear the stale selection.
				setSelection(null);
			}
			if (materialize && materialize.at !== lastMaterializeRef.current) {
				lastMaterializeRef.current = materialize.at;
				const rename = (name: string): string =>
					materialize.renames[name] ?? (name === materialize.draftId ? materialize.newName : name);
				setHistory((historyEntries) =>
					historyEntries.map((entry) => {
						const nextName = rename(entry.slideName);
						return nextName === entry.slideName ? entry : { ...entry, slideName: nextName };
					}),
				);
				if (selectedDraftId === materialize.draftId) selectDraftId(null);
			}
		}
		prevSlidesRef.current = { root, names };
	}, [slides, selectedProject?.root, selectedProject?.lastMaterialize, selectedDraftId, selectDraftId, setHistory]);

	useEffect(() => {
		const storeError = selectedProject?.draftStoreError;
		const runtime = getPptToolboxRuntime();
		if (!storeError || !runtime) return;
		const key = `${selectedProject?.root ?? ""}:${storeError instanceof Error ? storeError.message : String(storeError)}`;
		if (notifiedStoreErrorRef.current === key) return;
		notifiedStoreErrorRef.current = key;
		runtime.notify({
			message: t("view.draftStoreFailed"),
			variant: "error",
			error: storeError instanceof Error ? storeError : new Error(String(storeError)),
		});
	}, [selectedProject?.root, selectedProject?.draftStoreError, t]);

	const slideNotes = slideName && activeDetail ? (activeDetail.notes[slideName] ?? "") : "";
	const draftActive = Boolean(draft && slideName && projectRoot && draft.root === projectRoot && draft.slide === slideName);
	const draftValue = draftActive ? draft!.value : slideNotes;
	const dirty = Boolean(draftActive && draft!.value !== slideNotes);

	const handleRefresh = (): void => {
		refresh();
		bumpRefresh();
	};

	const handleSelectProject = (root: string): void => {
		setSelectedRoot(root);
		setSlideIndex(0);
		setSelection(null);
		resetForProject();
		setDraft(null);
		setZoom(ZOOM_FIT);
		bumpRefresh();
	};

	const handlePreviewExport = (path: string): void => {
		const runtime = getPptToolboxRuntime();
		if (!runtime) return;
		try {
			runtime.previewFile(path);
		} catch (cause) {
			runtime.notify({ message: t("exports.openFailed"), variant: "error", error: cause });
		}
	};

	const handleExport = (): void => {
		const runtime = getPptToolboxRuntime();
		if (!runtime || !selectedProject) return;
		if (selectedProject.materializePending) {
			runtime.notify({ message: t("top.exportReorder"), variant: "warning" });
			return;
		}
		if (selectedProject.drafts.length > 0) {
			runtime.notify({ message: t("top.exportPending"), variant: "warning" });
			return;
		}
		if (selectedProject.exportStale) {
			runtime.notify({ message: t("top.exportStale"), variant: "warning" });
			return;
		}
		const file = latestExport(selectedProject.exports);
		if (!file) {
			runtime.notify({ message: t("top.exportMissing"), variant: "warning" });
			return;
		}
		handlePreviewExport(file.path);
	};

	const handleSaveNotes = async (): Promise<void> => {
		const runtime = getPptToolboxRuntime();
		if (!runtime || !activeDetail || !slideName || saving || !dirty) return;
		setSaving(true);
		try {
			await writeSlideNotes(runtime.fs, activeDetail.root, slideName, draftValue);
			bumpRefresh();
			runtime.notify({ message: t("slides.notesSaved"), variant: "success" });
		} catch (cause) {
			runtime.notify({ message: t("slides.notesSaveFailed"), variant: "error", error: cause });
		} finally {
			setSaving(false);
		}
	};

	const handleSelectDraft = (target: Parameters<typeof selectDraft>[0]): void => {
		setSelection(null);
		selectDraft(target);
	};

	const latest = selectedProject ? latestExport(selectedProject.exports) : undefined;
	const savedAt = selectedProject ? formatClock(latest?.modifiedAt ?? selectedProject.updatedAt, locale) : "";
	const pixelSelection = selection && slide ? selectionPixels(selection, slide.aspectRatio) : null;
	const selectionText = aiMode === "selection" && pixelSelection
		? `${pixelSelection.w} × ${pixelSelection.h}`
		: undefined;
	const service = selectedProject?.services.confirm ?? selectedProject?.services.preview;
	const activeRailKey = selectedDraft
		? `draft:${selectedDraft.id}`
		: slide
			? deckEntryKey({ type: "page", slide })
			: "";

	if (presenting && activeDetail && slides.length > 0) {
		return (
			<div className="ppt-root relative h-full min-h-0 w-full overflow-hidden bg-surface text-foreground">
				<PresentOverlay
					title={selectedProject?.title || selectedProject?.name || ""}
					slides={slides}
					slideImages={slideImages}
					notes={activeDetail.notes}
					index={Math.min(slideIndex, slides.length - 1)}
					t={t}
					onIndex={setSlideIndex}
					onExit={() => setPresenting(false)}
				/>
			</div>
		);
	}

	if (view === "library") {
		return (
			<LibraryOverview
				projects={projects}
				locale={locale}
				t={t}
				onOpen={(root) => {
					handleSelectProject(root);
					setView("workspace");
				}}
				onRefresh={handleRefresh}
			/>
		);
	}

	return (
		<div className="ppt-root flex h-full min-h-0 w-full flex-col bg-surface text-foreground">
			{selectedProject ? (
				<WorkspaceTopBar
					project={selectedProject}
					t={t}
					onLibrary={() => setView("library")}
					onPresent={() => setPresenting(true)}
					onExport={handleExport}
					onContinue={() => openAi("page")}
				/>
			) : (
				<header className="flex h-12 shrink-0 items-center gap-3 px-4">
					<span className="text-[13px] font-semibold text-foreground">{t("plugin.name")}</span>
				</header>
			)}

			{!cwd ? (
				<div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
					<span className="icon-[lucide--folder-open] text-[26px] text-faint" aria-hidden="true" />
					<p className="text-[13px] font-medium text-foreground">{t("view.noProject.title")}</p>
					<p className="max-w-[380px] text-[12px] leading-relaxed text-faint">{t("view.noProject.hint")}</p>
				</div>
			) : error && projects.length === 0 ? (
				<div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
					<span className="icon-[lucide--triangle-alert] text-[26px] text-danger" aria-hidden="true" />
					<p className="text-[13px] font-medium text-foreground">{t("view.error.scan")}</p>
					<p className="max-w-[420px] text-[12px] leading-relaxed text-faint">{error}</p>
					<Button variant="secondary" size="sm" onClick={handleRefresh}>
						{t("view.retry")}
					</Button>
				</div>
			) : !selectedProject && loading ? (
				<div className="flex min-h-0 flex-1 items-center justify-center">
					<span className="icon-[lucide--loader-circle] animate-spin text-[22px] text-faint" aria-hidden="true" />
				</div>
			) : !selectedProject ? (
				<div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
					<span className="icon-[lucide--presentation] text-[26px] text-faint" aria-hidden="true" />
					<p className="text-[13px] font-medium text-foreground">{t("view.empty.title")}</p>
					<p className="max-w-[380px] text-[12px] leading-relaxed text-faint">{t("view.empty.hint")}</p>
				</div>
			) : (
				<div className="flex min-h-0 flex-1">
					<ProjectLibrary
						projects={projects}
						selectedRoot={selectedProject.root}
						activeThumb={slideImages[slides[0]?.name ?? ""]}
						locale={locale}
						loading={loading}
						t={t}
						onSelect={handleSelectProject}
						onRefresh={handleRefresh}
					/>

					<SlideRail
						entries={entries}
						slideImages={slideImages}
						activeKey={activeRailKey}
						activePageCount={slides.length}
						t={t}
						onSelectPage={(index) => {
							selectDraftId(null);
							setSelection(null);
							setSlideIndex(index);
						}}
						onSelectDraft={handleSelectDraft}
						onAddPage={() => openAi("new")}
					/>

					<div className="flex min-h-0 min-w-0 flex-1 flex-col">
						<ToolStrip mode={aiMode} service={service} t={t} onMode={openAi} />
						{selectedDraft ? (
							<PlannedStage
								project={selectedProject}
								draft={selectedDraft}
								placementText={placementLabel(selectedDraft.placement, slides, drafts, t("placement.end"))}
								t={t}
								onEdit={() => handleSelectDraft(selectedDraft)}
								onDelete={() => void handleDeleteDraft(selectedDraft.id)}
							/>
						) : (
							<SlideStage
								project={selectedProject}
								slide={slide}
								index={slideIndex}
								total={slides.length}
								image={slide ? slideImages[slide.name] : undefined}
								imageLoading={detailLoading}
								mode={aiMode}
								selection={selection}
								zoom={zoom}
								t={t}
								onSelect={(index) => {
									if (index !== slideIndex) setSelection(null);
									setSlideIndex(index);
								}}
								onSelectionChange={setSelection}
								onZoom={setZoom}
							/>
						)}
						{detailError ? (
							<div className="flex shrink-0 items-center gap-2 bg-well px-4 py-2 text-[11.5px] text-danger">
								<span className="icon-[lucide--triangle-alert] text-[13px]" aria-hidden="true" />
								<span className="min-w-0 flex-1 truncate" title={detailError}>
									{t("view.error.read")} · {detailError}
								</span>
								<Button variant="ghost" size="sm" onClick={handleRefresh} className="!h-6 !px-2 !text-[11.5px] !text-foreground hover:!text-primary">
									{t("view.retry")}
								</Button>
							</div>
						) : null}
					</div>

					<aside className="flex w-[300px] shrink-0 flex-col border-l-0 bg-surface">
						<Inspector
							activeTab={tab}
							aiMode={aiMode}
							t={t}
							onTab={(next) => {
								setTab(next);
								closeAi();
							}}
							onCloseAi={closeAi}
						>
							{aiMode ? (
								<AiPanel
									mode={aiMode}
									project={selectedProject}
									slide={slide}
									index={slideIndex}
									total={slides.length}
									selection={selection}
									prompt={prompt}
									sending={sending}
									history={history}
									kind={newKind}
									placementText={placementText}
									draft={aiMode === "new" ? editingDraft : undefined}
									t={t}
									onPrompt={setPrompt}
									onKind={setNewKind}
									onSend={() => void handleSend()}
									onCopy={() => void handleCopy()}
								/>
							) : tab === "notes" ? (
								<NotesPanel
									slide={slide}
									index={slideIndex}
									total={slides.length}
									draft={draftValue}
									dirty={dirty}
									saving={saving}
									t={t}
									onDraft={(value) => setDraft(slideName && projectRoot ? { root: projectRoot, slide: slideName, value } : null)}
									onSave={() => void handleSaveNotes()}
									onDiscard={() => setDraft(null)}
									onAiPage={() => openAi("page")}
								/>
							) : (
								<SummaryPanel
									project={selectedProject}
									locale={locale}
									t={t}
									onOpenExport={handlePreviewExport}
								/>
							)}
						</Inspector>
					</aside>
				</div>
			)}

			{selectedProject ? (
				<StatusBar
					project={selectedProject}
					index={slideIndex}
					total={slides.length}
					zoom={zoom}
					savedAt={savedAt}
					dirty={dirty}
					selectionText={selectionText}
					pendingDrafts={selectedProject.drafts.length}
					stale={selectedProject.exportStale}
					reorderPending={selectedProject.materializePending}
					t={t}
				/>
			) : null}
		</div>
	);
}
