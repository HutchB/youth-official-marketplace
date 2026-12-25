import { useSyncExternalStore } from "react";
import type { HtmlDocument } from "../../../domain/ui-schema";

/** 活动面板标签卡 id：与 index.tsx 里 registerActivityTab 的贡献 id 一致。 */
export const HTML_PANEL_TAB_ID = "html-view";

type Listener = () => void;

/**
 * 用户「在右侧面板打开」的视图。会话里同一时刻只展示最近打开的一份；内存态即可——
 * 面板本身是宿主的 warm tab（切走保留），应用重启后回空态，由用户重新打开。
 */
let current: HtmlDocument | null = null;
const listeners = new Set<Listener>();

function emit(): void {
    for (const listener of listeners) listener();
}

export function openPanelView(document: HtmlDocument): void {
    current = document;
    emit();
}

export function getPanelView(): HtmlDocument | null {
    return current;
}

export function subscribePanelView(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

/** 面板组件读取当前展示的视图；尚未打开过任何视图时为 null（显示空态）。 */
export function usePanelView(): HtmlDocument | null {
    return useSyncExternalStore(subscribePanelView, getPanelView, getPanelView);
}

/** 测试用：重置模块级状态。 */
export function resetPanelViewForTests(): void {
    current = null;
    emit();
}