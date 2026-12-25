/**
 * Lightweight cross-component signals for the workspace view.
 *
 * Tools and host hooks run outside the React tree, so they announce a refresh
 * or a project focus instead of touching component state directly. Signals use
 * one module-level listener set: dispatching the same event through both this
 * set and a window event would notify every subscriber twice.
 */

type Listener<T> = (detail: T) => void;

const refreshListeners = new Set<Listener<{ reason?: string }>>();
const focusListeners = new Set<Listener<{ root: string }>>();
let pendingFocusRoot: string | undefined;

export function announcePptToolboxRefresh(reason?: string): void {
	const detail = { reason };
	for (const listener of refreshListeners) listener(detail);
}

export function subscribePptToolboxRefresh(listener: Listener<{ reason?: string }>): () => void {
	refreshListeners.add(listener);
	return () => {
		refreshListeners.delete(listener);
	};
}

/** Ask the workspace view to open a specific project. Replayed if the view is not mounted yet. */
export function focusPptToolboxProject(root: string): void {
	pendingFocusRoot = root;
	for (const listener of focusListeners) listener({ root });
}

export function subscribePptToolboxFocus(listener: Listener<{ root: string }>): () => void {
	focusListeners.add(listener);
	return () => {
		focusListeners.delete(listener);
	};
}

/** Consume a focus request made while the view was unmounted. */
export function takePendingPptFocusRoot(): string | undefined {
	const root = pendingFocusRoot;
	pendingFocusRoot = undefined;
	return root;
}

export function peekPendingPptFocusRoot(): string | undefined {
	return pendingFocusRoot;
}
