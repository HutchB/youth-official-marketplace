import { useCallback, useSyncExternalStore } from "react";
import type { MesRuntime } from "../../domain/mes-runtime.js";

export function useMesSnapshot(runtime: MesRuntime) {
	const subscribe = useCallback((listener: () => void) => runtime.subscribe(listener), [runtime]);
	const getSnapshot = useCallback(() => runtime.getSnapshot(), [runtime]);
	return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
