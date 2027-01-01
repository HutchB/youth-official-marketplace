import type { Team } from "./vercel-types";

interface OperationScope {
	/** Null for an account without teams. */
	team: Team | null;
	project: { id: string; name: string };
}

export interface DeploymentTarget {
	id: string;
	url: string;
	target: string | null;
	/** Commit message and hash, so people recognize the version. */
	summary: string | null;
}

/** What an upload would send, from the CLI's dry run. */
export interface UploadPlan {
	files: number;
	bytes: number;
	/** Files that usually hold secrets, relative to the folder. The CLI uploads `.env` unless told not to. */
	secrets: string[];
}

export const OPERATION_KINDS = ["deploy-preview", "redeploy", "promote", "rollback"] as const;
export type OperationKind = (typeof OPERATION_KINDS)[number];

export type VercelOperation =
	| (OperationScope & {
			kind: "deploy-preview";
			/** The folder that is uploaded. */
			directory: string;
			/** The folder that holds the link; the same one, or inside it when the project has a root directory. */
			linkedFolder: string;
			upload: UploadPlan;
			/** Team or user id the folder is linked to. */
			ownerId: string;
			/** The first deployment of a project always goes live, whatever target was asked for. */
			firstDeployment: boolean;
	  })
	| (OperationScope & { kind: "redeploy" | "promote" | "rollback"; deployment: DeploymentTarget });

/** What the public sees changing: nothing (`preview`) or the live site (`production`). */
export type OperationImpact = "preview" | "production";

export function operationImpact(operation: VercelOperation): OperationImpact {
	switch (operation.kind) {
		case "deploy-preview":
			return operation.firstDeployment ? "production" : "preview";
		case "redeploy":
			// Custom environments may serve real users too, so only a plain preview counts as harmless.
			return operation.deployment.target === null ? "preview" : "production";
		default:
			return "production";
	}
}

/** Promoting a preview does not move traffic: Vercel builds it again with the production settings. */
export const buildsAgain = (operation: VercelOperation): boolean =>
	operation.kind === "promote" && operation.deployment.target !== "production";

/**
 * Where to upload from. The project's root directory is looked up inside the upload, so for a link made in
 * `repo/apps/web` with root directory `apps/web` the upload has to start at `repo`.
 */
export function uploadFolder(linkedFolder: string, rootDirectory: string | null): string {
	const inner = rootDirectory?.replace(/^\.?\/+|\/+$/gu, "");
	return inner && linkedFolder.endsWith(`/${inner}`) ? linkedFolder.slice(0, -inner.length - 1) : linkedFolder;
}

const ID = /^dpl_[A-Za-z0-9]+$/u;

export function operationArgs(operation: VercelOperation): string[] {
	if (operation.kind === "deploy-preview") {
		return ["deploy", "--target", "preview", "--no-wait", "--yes", "--format", "json", "--non-interactive"];
	}
	const { id } = operation.deployment;
	if (!ID.test(id)) throw new Error(`Not a deployment id: ${id}`);
	const scope = operation.team ? ["--scope", operation.team.slug] : [];
	return operation.kind === "redeploy"
		? ["redeploy", id, "--no-wait", ...scope, "--non-interactive"]
		: [operation.kind, id, "--yes", "--timeout", "0", ...scope, "--non-interactive"];
}

/** The command as shown to the user, without the flags that only make it scriptable. */
export function operationCommand(operation: VercelOperation): string {
	const hidden = new Set(["--non-interactive", "--no-wait", "--yes", "--format", "json", "--timeout", "0"]);
	return ["vercel", ...operationArgs(operation).filter((argument) => !hidden.has(argument))].join(" ");
}

export const operationTarget = (operation: VercelOperation): string =>
	operation.kind === "deploy-preview" ? operation.directory : operation.deployment.url;
