import { useEffect, useRef, useState } from "react";
import { listPptProjects } from "../../../domain/project-scan";
import type { PptProjectInfo } from "../../../domain/project";
import { getPptToolboxRuntime } from "../../../runtime";
import { subscribePptToolboxRefresh } from "../../../shared/events/ppt-toolbox-refresh";

export interface PptProjectsState {
	projects: PptProjectInfo[];
	loading: boolean;
	error: string | null;
	refresh: () => void;
}

const POLL_INTERVAL_MS = 10000;

/** Scan the active conversation's workspace for PPT Master projects. */
export function usePptProjects(cwd: string | null): PptProjectsState {
	const [projects, setProjects] = useState<PptProjectInfo[]>([]);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [tick, setTick] = useState(0);
	const seqRef = useRef(0);
	const notifiedRef = useRef(false);
	const cwdRef = useRef(cwd);
	cwdRef.current = cwd;

	useEffect(() => {
		if (!cwd) {
			setProjects([]);
			setLoading(false);
			setError(null);
			return;
		}
		let disposed = false;
		let debounceTimer: ReturnType<typeof setTimeout> | undefined;
		let watch: { dispose?: () => void } | undefined;

		const load = async (showLoading: boolean): Promise<void> => {
			const runtime = getPptToolboxRuntime();
			if (!runtime) return;
			const seq = ++seqRef.current;
			const directory = cwdRef.current;
			if (!directory) return;
			if (showLoading) setLoading(true);
			try {
				const next = await listPptProjects(runtime.fs, directory);
				if (disposed || seq !== seqRef.current) return;
				setProjects(next);
				setError(null);
				notifiedRef.current = false;
			} catch (cause) {
				if (disposed || seq !== seqRef.current) return;
				setError(cause instanceof Error ? cause.message : String(cause));
				if (!notifiedRef.current) {
					notifiedRef.current = true;
					runtime.notify({
						message: "Could not scan the workspace for PPT Master projects",
						variant: "error",
						error: cause,
					});
				}
			} finally {
				if (!disposed && seq === seqRef.current) setLoading(false);
			}
		};

		const scheduleLoad = (showLoading = false): void => {
			if (debounceTimer) clearTimeout(debounceTimer);
			debounceTimer = setTimeout(() => void load(showLoading), 180);
		};

		void load(true);
		const unsubscribeRefresh = subscribePptToolboxRefresh(() => scheduleLoad(false));
		try {
			watch = getPptToolboxRuntime()?.fs.watchDirectory(cwd, () => scheduleLoad(false)) as
				| { dispose?: () => void }
				| undefined;
		} catch {
			watch = undefined;
		}
		const poll = setInterval(() => {
			if (typeof document === "undefined" || !document.hidden) void load(false);
		}, POLL_INTERVAL_MS);
		const onVisibilityChange = (): void => {
			if (typeof document !== "undefined" && !document.hidden) scheduleLoad(false);
		};
		if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisibilityChange);

		return () => {
			disposed = true;
			unsubscribeRefresh();
			clearInterval(poll);
			if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisibilityChange);
			if (debounceTimer) clearTimeout(debounceTimer);
			watch?.dispose?.();
		};
	}, [cwd, tick]);

	return {
		projects,
		loading,
		error,
		refresh: () => setTick((value) => value + 1),
	};
}
