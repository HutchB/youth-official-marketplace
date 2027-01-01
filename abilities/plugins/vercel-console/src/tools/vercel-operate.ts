import type { PluginAgentToolRegistration } from "@vetta-org/plugin-sdk";
import { z } from "zod";
import type { ConsoleDeck } from "../console-deck";
import { APPROVAL_CARD_TYPE } from "../constants";
import { deploymentOperation } from "../domain/deployment-actions";
import type { OperationRecord } from "../domain/operation-gate";
import { OPERATION_KINDS, uploadFolder, type VercelOperation } from "../domain/vercel-operations";
import { notifyPendingApproval } from "../features/approvals/services/pending-approval-notice";
import { DATA_NOTICE, problem, problemFromError, resolveScope, type ToolProblem } from "./tool-support";

/** Our own line, not Vercel's: source code rarely comes near it, build output and caches do. */
const MAX_UPLOAD_FILES = 15_000;
const MAX_UPLOAD_BYTES = 1024 ** 3;

const inputSchema = z
	.object({
		action: z.enum(OPERATION_KINDS),
		reason: z.string().trim().min(1).max(500),
		deployment: z.string().min(1).optional(),
		team: z.string().min(1).optional(),
	})
	.strict();
type OperateInput = z.infer<typeof inputSchema>;

async function buildOperation(
	deck: ConsoleDeck,
	input: OperateInput,
	folder: string | null,
): Promise<VercelOperation | ToolProblem> {
	const scope = await resolveScope(deck, { team: input.team }, folder);
	if ("ok" in scope) return scope;
	if (input.action === "deploy-preview") {
		if (!scope.link || !scope.projectId)
			return problem(
				"This conversation's folder is not linked to a Vercel project.",
				"Ask the user which project it belongs to, link it with `vercel link`, then try again.",
			);
		const project = await deck.client.project(scope.projectId, scope.team);
		const { directory: linkedFolder, ownerId } = scope.link;
		const directory = uploadFolder(linkedFolder, project.rootDirectory);
		const upload = await deck.client.uploadPlan({ directory, ownerId, projectId: project.id });
		if (!upload || upload.files > MAX_UPLOAD_FILES || upload.bytes > MAX_UPLOAD_BYTES)
			return problem(
				`Deploying ${directory} would upload ${upload ? `${upload.files} files (${Math.round(upload.bytes / 1024 ** 2)} MB)` : "too many files to list"}, so it was not started. Build output or caches are probably included.`,
				"Suggest a .vercelignore for the large folders (`vercel deploy --dry` lists them), or pushing the branch if the project deploys from Git. Ask the user before adding the file.",
			);
		return {
			kind: "deploy-preview",
			team: scope.team,
			project: { id: project.id, name: project.name },
			directory,
			linkedFolder,
			ownerId,
			upload,
			firstDeployment: project.production === null,
		};
	}
	if (!input.deployment)
		return problem(`${input.action} needs a deployment.`, "Call vercel_deployments and pass the deployment id.");
	const host = input.deployment.replace(/^https?:\/\//u, "").replace(/\/.*$/u, "");
	const deployment = await deck.client.deployment(host, scope.team);
	const project = await deck.client.project(deployment.projectId, scope.team);
	if (input.action !== "redeploy") {
		if (deployment.state !== "READY")
			return problem(
				`This deployment is ${deployment.state}, so it cannot go live.`,
				"Pick a deployment that is READY.",
			);
		if (project.production?.id === deployment.id)
			return problem("This deployment is already live.", "There is nothing to do. Tell the user.");
		if (input.action === "rollback" && deployment.target !== "production")
			return problem(
				"Only an earlier production deployment can be rolled back to.",
				"List deployments with environment production, or use promote for a preview.",
			);
	}
	return deploymentOperation(input.action, deployment, project, scope.team);
}

function report(record: OperationRecord): Record<string, unknown> {
	const common = {
		status: record.status,
		command: record.command,
		cards: [{ type: APPROVAL_CARD_TYPE, key: record.id, payload: { operationId: record.id } }],
	};
	switch (record.status) {
		case "succeeded": {
			let nextStep =
				"Vercel started building; it is not finished yet. Check vercel_deployments with this deployment id until the state is READY or ERROR, waiting at least 20 seconds between checks, and only then report the result.";
			if (record.buildsAgain)
				nextStep =
					"Vercel started a new production build from this preview. It is not live yet. Check vercel_deployments with environment production until the newest one is READY.";
			else if (record.confirmed === true) nextStep = "Vercel confirmed that this version is live. Tell the user.";
			else if (record.confirmed === false)
				nextStep =
					"Vercel accepted the request but has not confirmed it yet. Check with vercel_deployments that isLive is true before saying it is done.";
			return {
				ok: true,
				...common,
				...(record.deploymentId ? { deployment: record.deploymentId } : {}),
				...(record.url ? { url: `https://${record.url}` } : {}),
				notice: DATA_NOTICE,
				nextStep,
			};
		}
		case "declined":
			return {
				ok: false,
				...common,
				error: "The user declined, so nothing ran.",
				hint: "Do not retry or work around this. Ask what they would like instead.",
			};
		case "expired":
			return {
				ok: false,
				...common,
				error: record.output || "The user did not answer in time, so nothing ran.",
				hint: "Ask the user whether they still want this before requesting it again.",
			};
		default:
			return {
				ok: false,
				...common,
				error: "Vercel could not complete the operation.",
				output: record.output,
				notice: DATA_NOTICE,
				hint: "It may have taken effect in part. Check with vercel_deployments before trying again.",
			};
	}
}

export function createOperateTool(deck: ConsoleDeck): PluginAgentToolRegistration<OperateInput> {
	return {
		id: "vercel-operate",
		name: "vercel_operate",
		label: "%tool.operate.label%",
		description:
			"Request one change on Vercel and wait for the user's decision. `deploy-preview` uploads the linked folder of this conversation, including uncommitted files, as a preview. `redeploy` builds an existing deployment again in the same environment. `promote` puts a deployment live; for a preview Vercel builds it again for production first. `rollback` points the live site back at an earlier production deployment. The user sees the request and approves or declines it; anything that touches the live site asks every time. Only call it when the user asked for this change or agreed to it. If the project deploys from Git, pushing the branch is usually better than deploy-preview. Not available: deleting, domains, environment variables, billing.",
		parameters: {
			type: "object",
			properties: {
				action: { type: "string", enum: [...OPERATION_KINDS], description: "The change to request." },
				reason: { type: "string", description: "Why, in one short sentence shown to the user." },
				deployment: {
					type: "string",
					description: "Deployment id (dpl_…). Required for redeploy, promote and rollback.",
				},
				team: { type: "string", description: "Team slug, when the deployment is in another team." },
			},
			required: ["action", "reason"],
			additionalProperties: false,
		},
		scope_use: ["conversation", "project"],
		presentsUi: true,
		handler: async ({ trigger, session }) => {
			const parsed = inputSchema.safeParse(trigger.input ?? {});
			if (!parsed.success)
				return problem(`Invalid input: ${parsed.error.issues[0]?.message}`, "Pass an action and a non-empty reason.");
			try {
				const operation = await buildOperation(deck, parsed.data, session.cwd ?? null);
				if ("ok" in operation) return operation;
				const actor = { kind: "agent", sessionId: session.id } as const;
				const record = await deck.gate.submit(operation, actor, parsed.data.reason);
				const closeNotice = notifyPendingApproval(deck, record, session.id);
				try {
					return report(await deck.gate.settled(record.id));
				} finally {
					closeNotice();
				}
			} catch (error) {
				return problemFromError(error);
			}
		},
	};
}
