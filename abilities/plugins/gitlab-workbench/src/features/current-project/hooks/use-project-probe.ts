import { useEffect, useSyncExternalStore } from "react";
import type { ProjectProbeCache, ProjectProbeResult } from "../services/project-probe-cache";

/** Pure read of the probe cache plus a deferred probe; `undefined` = not known yet. */
export function useProjectProbe(cache: ProjectProbeCache, cwd: string | null): ProjectProbeResult | undefined {
    useSyncExternalStore(cache.subscribe, cache.getVersion, cache.getVersion);
    useEffect(() => {
        if (cwd) cache.probe(cwd);
    }, [cache, cwd]);
    return cwd ? cache.peek(cwd) : undefined;
}
