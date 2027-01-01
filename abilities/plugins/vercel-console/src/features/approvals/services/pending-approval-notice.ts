import type { ConsoleDeck } from "../../../console-deck";
import { WORKSPACE_VIEW_ID } from "../../../constants";
import type { OperationRecord } from "../../../domain/operation-gate";

/** The SDK says which conversation is on screen, but not whether the window is in front. */
const inForeground = (): boolean => document.visibilityState !== "hidden" && document.hasFocus();

/**
 * Tell the user about a waiting request when they are not looking at its conversation. The reminder goes
 * away as soon as the request is answered; the returned function removes it earlier.
 */
export function notifyPendingApproval(deck: ConsoleDeck, record: OperationRecord, sessionId: string): () => void {
	if (record.status !== "waiting" || (deck.ctx.ui.isSessionInView?.(sessionId) && inForeground())) return () => {};
	const notice = deck.ctx.ui.notify({
		title: deck.t("card.approval"),
		message: deck.t("approval.notify", {
			action: deck.t(`operation.${record.kind}`),
			project: record.project.name,
		}),
		variant: "warning",
		durationMs: 0,
		system: true,
		openView: { viewId: WORKSPACE_VIEW_ID, params: { tab: "operations", operation: record.id } },
	});
	const stop = deck.gate.records.subscribe(() => {
		if (deck.gate.get(record.id)?.status !== "waiting") close();
	});
	const close = (): void => {
		stop();
		notice.close();
	};
	return close;
}
