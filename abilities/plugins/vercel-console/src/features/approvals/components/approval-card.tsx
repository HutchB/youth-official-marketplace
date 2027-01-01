import { type PluginCardProps, useActiveConversation } from "@vetta-org/plugin-sdk";
import type { ReactElement } from "react";
import type { ConsoleDeck } from "../../../console-deck";
import { isOpen } from "../../../domain/operation-gate";
import { useObservable } from "../../../shared/state/observable";
import { ApprovalPanel } from "./approval-panel";

/** While waiting, lists every open request of this conversation; afterwards shows the one it belongs to. */
export function ApprovalCard({
	deck,
	descriptor,
	pending,
}: PluginCardProps & { deck: ConsoleDeck }): ReactElement | null {
	const records = useObservable(deck.gate.records);
	const { id: sessionId } = useActiveConversation();
	const { operationId } = (descriptor.payload ?? {}) as { operationId?: unknown };
	const shown = pending
		? records.filter(
				(record) => record.actor.kind === "agent" && record.actor.sessionId === sessionId && isOpen(record),
			)
		: records.filter((record) => record.id === operationId);
	if (!shown.length) return null;
	return (
		<div className="flex min-w-0 flex-col gap-5 rounded-xl bg-foreground/[0.04] px-3.5 py-3">
			{shown.map((record) => (
				<ApprovalPanel key={record.id} deck={deck} record={record} />
			))}
		</div>
	);
}
