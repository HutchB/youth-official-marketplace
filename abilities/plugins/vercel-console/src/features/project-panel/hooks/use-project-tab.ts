import type { PluginActivityTabMeta } from "@vetta-org/plugin-sdk";
import { useEffect } from "react";
import type { ConsoleDeck } from "../../../console-deck";
import type { ProjectLink } from "../../../domain/project-link";
import { useObservable } from "../../../shared/state/observable";

/** The folder's Vercel project; undefined while it is being checked. Reads two small files, runs nothing. */
export function useProjectLink(deck: ConsoleDeck, cwd: string | null): ProjectLink | null | undefined {
	const links = useObservable(deck.folders.links);
	useEffect(() => {
		if (cwd) void deck.folders.check(cwd);
	}, [deck, cwd]);
	return cwd ? links.get(cwd) : null;
}

/** Offer the tab only in folders linked to a Vercel project. */
export function useProjectTab(deck: ConsoleDeck, cwd: string | null): PluginActivityTabMeta | null {
	return useProjectLink(deck, cwd) ? {} : null;
}
