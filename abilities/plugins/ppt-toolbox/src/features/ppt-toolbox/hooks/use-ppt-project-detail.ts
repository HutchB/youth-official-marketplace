import { useEffect, useRef, useState } from "react";
import type { PptProjectDetail, PptProjectInfo } from "../../../domain/project";
import { readPptProjectDetail, renderSlideDataUrl } from "../../../domain/project-scan";
import { getPptToolboxRuntime } from "../../../runtime";
import { subscribePptToolboxRefresh } from "../../../shared/events/ppt-toolbox-refresh";

export interface PptProjectDetailState {
	detail: PptProjectDetail | null;
	slideImages: Record<string, string>;
	loading: boolean;
	error: string | null;
}

/** Load one project's detail and rendered slide previews, refreshing when files change. */
export function usePptProjectDetail(
	cwd: string | null,
	project: PptProjectInfo | null,
	refreshVersion: number,
): PptProjectDetailState {
	const [detail, setDetail] = useState<PptProjectDetail | null>(null);
	const [slideImages, setSlideImages] = useState<Record<string, string>>({});
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const seqRef = useRef(0);


	const root = project?.root ?? null;
	const updatedAt = project?.updatedAt ?? 0;

	useEffect(() => {
		setDetail(null);
		setSlideImages({});
		setError(null);
	}, [root]);

	useEffect(() => {
		if (!cwd || !project || !root) {
			setDetail(null);
			setSlideImages({});
			setLoading(false);
			setError(null);
			return;
		}
		const runtime = getPptToolboxRuntime();
		if (!runtime) return;
		let disposed = false;
		let debounceTimer: ReturnType<typeof setTimeout> | undefined;
		const watches: Array<{ dispose?: () => void }> = [];


		const load = async (showLoading: boolean): Promise<void> => {
			const seq = ++seqRef.current;
			if (showLoading) setLoading(true);
			try {
				const next = await readPptProjectDetail(runtime.fs, cwd, root);
				if (disposed || seq !== seqRef.current) return;
				const rendered: Record<string, string> = {};
				await Promise.all(
					Object.entries(next.slideSvgs).map(async ([name, svg]) => {
						try {
							rendered[name] = await renderSlideDataUrl(runtime.fs, next.root, next.slideDir, svg);
						} catch {
							// Keep the slide listed even when one image cannot be rendered.
						}

					}),
				);
				if (disposed || seq !== seqRef.current) return;
				setDetail(next);
				setSlideImages(rendered);
				setError(null);
			} catch (cause) {
				if (disposed || seq !== seqRef.current) return;
				setError(cause instanceof Error ? cause.message : String(cause));
			} finally {
				if (!disposed && seq === seqRef.current) setLoading(false);
			}
		};

		const scheduleLoad = (showLoading = false): void => {
			if (debounceTimer) clearTimeout(debounceTimer);
			debounceTimer = setTimeout(() => void load(showLoading), 220);
		};

		void load(true);
		const unsubscribeRefresh = subscribePptToolboxRefresh(() => scheduleLoad(false));
		for (const dir of [root, `${root}/svg_output`, `${root}/svg_final`, `${root}/slides`]) {
			try {
				const handle = runtime.fs.watchDirectory(dir, () => scheduleLoad(false)) as { dispose?: () => void };
				watches.push(handle);
			} catch {
				// Missing directories cannot be watched.
			}
		}
		return () => {
			disposed = true;
			unsubscribeRefresh();
			if (debounceTimer) clearTimeout(debounceTimer);
			for (const handle of watches) handle.dispose?.();
		};
	}, [cwd, root, updatedAt, refreshVersion]);


	const activeDetail = detail && root && detail.root === root ? detail : null;
	return { detail: activeDetail, slideImages: activeDetail ? slideImages : {}, loading, error };
}
