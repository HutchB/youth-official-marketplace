import { useCallback, useEffect, useRef, useState } from "react";
import { failureFromError, type VercelFailure } from "../../../domain/vercel-failure";

export interface Loaded<T> {
	value: T | null;
	failure: VercelFailure | null;
	loading: boolean;
	reload: () => void;
}

/**
 * Runs `load` whenever `key` changes, and every `everyMs` when given. A late answer for an earlier key is
 * dropped. What was loaded stays on screen while it is fetched again.
 */
export function useLoaded<T>(key: string | null, load: () => Promise<T>, everyMs: number | null = null): Loaded<T> {
	const [state, setState] = useState<{ key: string | null; value: T | null; failure: VercelFailure | null }>({
		key: null,
		value: null,
		failure: null,
	});
	const [attempt, setAttempt] = useState(0);
	const latest = useRef(load);
	latest.current = load;

	// biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` asks for another run.
	useEffect(() => {
		if (key === null) return;
		let active = true;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const run = async (): Promise<void> => {
			try {
				const value = await latest.current();
				if (active) setState({ key, value, failure: null });
			} catch (error) {
				if (active)
					setState((before) => ({
						key,
						value: before.key === key ? before.value : null,
						failure: failureFromError(error),
					}));
			}
			if (active && everyMs !== null) timer = setTimeout(() => void run(), everyMs);
		};
		void run();
		return () => {
			active = false;
			clearTimeout(timer);
		};
	}, [key, attempt, everyMs]);

	const current = state.key === key;
	return {
		value: current ? state.value : null,
		failure: current ? state.failure : null,
		loading: key !== null && !current,
		reload: useCallback(() => setAttempt((value) => value + 1), []),
	};
}
