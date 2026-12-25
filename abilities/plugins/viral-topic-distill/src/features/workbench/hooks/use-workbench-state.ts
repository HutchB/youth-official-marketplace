import { useSyncExternalStore } from "react";
import type { SourceKey } from "../../../domain/types";
import type { WorkbenchState, WorkbenchStore } from "../services/store";

/** 订阅插件 store，组件只读最新状态。 */
export function useWorkbenchState(store: WorkbenchStore): WorkbenchState {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

const SOURCE_KEYS: SourceKey[] = ["yt", "tt", "ch", "cm", "rd", "x", "xhs", "dy", "bili", "wx"];

/** 汇总当前搜集到的所有素材条数（选题/素材/顶部 KPI 共用）。 */
export function countWorkbenchItems(state: WorkbenchState): number {
  return SOURCE_KEYS.reduce((sum, key) => sum + (state.data[key] as unknown[]).length, 0);
}
