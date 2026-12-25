import { useSyncExternalStore } from "react";
import type { WorkbenchState, WorkbenchStore } from "../../domain/workbench-store";

/** Subscribes a component to the store without copying its state into React state. */
export function useStoreState(store: WorkbenchStore): WorkbenchState {
    return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}
