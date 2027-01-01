import type { OperationKind, VercelOperation } from "./vercel-operations";
import { type Deployment, isActive, isProduction, type Project, type Team } from "./vercel-types";

export type DeploymentAction = Exclude<OperationKind, "deploy-preview">;

/** What makes sense for this deployment, most useful first. */
export function availableActions(deployment: Deployment, project: Project | null): DeploymentAction[] {
	if (isActive(deployment) || deployment.state === "BLOCKED") return [];
	if (deployment.state !== "READY" || deployment.id === project?.production?.id) return ["redeploy"];
	// Without the project we cannot tell whether this is the live version already.
	if (!project) return ["redeploy"];
	// Going forward, including back to a newer version after a rollback, is a promotion: it also lets
	// Vercel put new versions live by itself again. A rollback switches that off.
	const forward =
		!isProduction(deployment) ||
		deployment.substate === "STAGED" ||
		deployment.createdAt > (project.production?.createdAt ?? 0);
	return [forward ? "promote" : "rollback", "redeploy"];
}

export function deploymentOperation(
	kind: DeploymentAction,
	deployment: Deployment,
	project: { id: string; name: string },
	team: Team | null,
): VercelOperation {
	return {
		kind,
		team,
		project: { id: project.id, name: project.name },
		deployment: {
			id: deployment.id,
			url: deployment.url,
			target: deployment.target,
			summary: [deployment.commit?.message?.split("\n")[0]?.trim(), deployment.commit?.sha?.slice(0, 7)]
				.filter(Boolean)
				.join(" · "),
		},
	};
}
