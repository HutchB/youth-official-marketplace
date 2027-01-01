import type { OperationRecord } from "../../../domain/operation-gate";

/** Locale key that says what the operation does to the live site, in one or two sentences. */
export function effectKey({
	kind,
	impact,
	buildsAgain,
}: Pick<OperationRecord, "kind" | "impact" | "buildsAgain">): string {
	switch (kind) {
		case "deploy-preview":
			return impact === "production" ? "effect.deploy.first" : "effect.deploy.preview";
		case "redeploy":
			return impact === "production" ? "effect.redeploy.production" : "effect.redeploy.preview";
		case "promote":
			return buildsAgain ? "effect.promote.build" : "effect.promote.switch";
		default:
			return "effect.rollback";
	}
}
