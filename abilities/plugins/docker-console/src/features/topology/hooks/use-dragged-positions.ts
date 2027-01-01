import type { NodeChange } from "@xyflow/react";
import { useCallback } from "react";
import type { ConsoleDeck } from "../../../console-deck";
import { useObservable } from "../../../shared/state/observable";
import type { DraggedPositions, TopologyFlowNode } from "../services/topology-flow";

const NONE: DraggedPositions = {};

/** Positions the user dragged nodes to. They survive live updates and page changes, and belong to one filter setting. */
export function useDraggedPositions(deck: ConsoleDeck, filterKey: string) {
	const arrangement = useObservable(deck.topologyArrangement);
	const positions = arrangement.filterKey === filterKey ? arrangement.positions : NONE;

	const onNodesChange = useCallback(
		(changes: NodeChange<TopologyFlowNode>[]): void => {
			const moved = changes.flatMap((change) =>
				change.type === "position" && change.position ? [[change.id, change.position] as const] : [],
			);
			if (moved.length === 0) return;
			deck.topologyArrangement.update((current) => ({
				filterKey,
				positions: { ...(current.filterKey === filterKey ? current.positions : NONE), ...Object.fromEntries(moved) },
			}));
		},
		[deck, filterKey],
	);

	const reset = useCallback(
		(): void => deck.topologyArrangement.set({ filterKey, positions: NONE }),
		[deck, filterKey],
	);

	return { positions, onNodesChange, reset };
}
