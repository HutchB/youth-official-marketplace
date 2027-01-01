import { createContext, useContext } from "react";
import type { StatsSample } from "../../../domain/docker-types";
import type { TopologyRelation } from "../services/topology-relation";

/** What changes every second or on every hover. Kept out of the node data, so the graph itself is not rebuilt for it. */
export interface TopologyLive {
	latest: ReadonlyMap<string, StatsSample>;
	trafficRates: ReadonlyMap<string, number>;
	selectedId: string | null;
	relation: TopologyRelation | null;
	onHover: (id: string | null) => void;
}

const TopologyLiveContext = createContext<TopologyLive | null>(null);
export const TopologyLiveProvider = TopologyLiveContext.Provider;

export function useTopologyLive(): TopologyLive {
	const live = useContext(TopologyLiveContext);
	if (!live) throw new Error("TopologyLiveProvider is missing");
	return live;
}
