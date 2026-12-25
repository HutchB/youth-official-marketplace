/** `owner/name` of the clone at a folder, or why the folder could not be read as one. */
import type { ProbeResult } from "../services/repo-probe-cache";

export type { ProbeResult };

/** The repository this probe found, or `null` for "not a GitHub clone". */
export function repoOf(probe: ProbeResult | undefined): string | null {
    return probe?.kind === "repo" ? probe.repo : null;
}
