import { useMemo, useSyncExternalStore } from "react";
import type { CanvasLedgerState, CanvasLedgerStore } from "../../domain/canvas-action-ledger.ts";
import { buildWorkReport, type WorkReport } from "../../domain/canvas-work-report.ts";

/**
 * 账本的 React 边界。
 *
 * 用 `useSyncExternalStore` 而不是 setState：账本的更新来自宿主会话事件，
 * 与某一次渲染无关；订阅式读取保证「第 3 张卡还在渲染时，第 4 次调用已经把
 * 它降级成一行」这条时序在 React 并发渲染下也成立。
 */
export function useCanvasLedgerState(store: CanvasLedgerStore): CanvasLedgerState {
	return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

export function useCanvasWorkReport(store: CanvasLedgerStore): WorkReport {
	const state = useCanvasLedgerState(store);
	return useMemo(() => buildWorkReport(state), [state]);
}
