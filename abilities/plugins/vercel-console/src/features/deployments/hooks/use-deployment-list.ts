import { useEffect } from "react";
import type { ConsoleDeck } from "../../../console-deck";
import type { DeploymentListing, ListingFilter } from "../../../domain/vercel-store";
import type { Team } from "../../../domain/vercel-types";
import { useObservable } from "../../../shared/state/observable";

/** Deployments matching the filter, kept up to date while the component is on screen. */
export function useDeploymentList(
	deck: ConsoleDeck,
	team: Team | null,
	{ projectId, environment, state, limit }: ListingFilter,
	enabled: boolean,
): DeploymentListing {
	const revision = useObservable(deck.store.revision);
	const listing = useObservable(deck.store.listing(team, { projectId, environment, state, limit }));
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new revision means "fetch again now".
	useEffect(() => {
		if (!enabled) return;
		return deck.store.watchListing(team, { projectId, environment, state, limit });
	}, [deck, team, projectId, environment, state, limit, enabled, revision]);
	return listing;
}
