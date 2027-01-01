import type { Deployment } from "../../../domain/vercel-types";
import { isActive } from "../../../domain/vercel-types";
import { formatSpan } from "../../../shared/formatters/local-time";

type Translate = (key: string, params?: Record<string, string | number>) => string;

const KNOWN_STATES = new Set(["QUEUED", "INITIALIZING", "BUILDING", "READY", "ERROR", "CANCELED", "BLOCKED"]);

export const stateLabel = (state: string, t: Translate): string =>
	KNOWN_STATES.has(state) ? t(`state.${state}`) : state;

export function environmentLabel(target: string | null, t: Translate): string {
	if (target === null) return t("environment.preview");
	return target === "production" || target === "development" ? t(`environment.${target}`) : target;
}

/** First line of the commit message, or how the deployment was made. */
export const deploymentTitle = (deployment: Deployment, t: Translate): string =>
	deployment.commit?.message?.split("\n")[0]?.trim() ||
	t(deployment.source === "cli" ? "deployment.fromCli" : "deployment.untitled");

/** How long the build took, or has taken so far. */
export function buildTime(deployment: Deployment, now: number): string | null {
	if (!deployment.buildingAt) return null;
	const end = deployment.readyAt ?? (isActive(deployment) ? now : null);
	// A build that stopped at once has no time worth showing.
	return end && end - deployment.buildingAt >= 1_000 ? formatSpan(end - deployment.buildingAt) : null;
}
