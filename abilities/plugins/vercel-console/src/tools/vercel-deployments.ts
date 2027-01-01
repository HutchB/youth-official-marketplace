import type { PluginAgentToolRegistration } from "@vetta-org/plugin-sdk";
import { z } from "zod";
import type { ConsoleDeck } from "../console-deck";
import {
	DATA_NOTICE,
	describeDeployment,
	describeProject,
	loadWorkspace,
	problem,
	problemFromError,
	resolveScope,
} from "./tool-support";

const STATES = ["READY", "ERROR", "BUILDING", "QUEUED", "INITIALIZING", "CANCELED", "BLOCKED"] as const;
const inputSchema = z
	.object({
		deployment: z.string().min(1).optional(),
		project: z.string().min(1).optional(),
		team: z.string().min(1).optional(),
		environment: z.enum(["production", "preview"]).optional(),
		state: z.enum(STATES).optional(),
		limit: z.number().int().min(1).max(50).optional(),
	})
	.strict();

export function createDeploymentsTool(deck: ConsoleDeck): PluginAgentToolRegistration<z.infer<typeof inputSchema>> {
	return {
		id: "vercel-deployments",
		name: "vercel_deployments",
		label: "%tool.deployments.label%",
		description:
			"Look up Vercel projects and deployments. With `deployment` it returns that one: state, commit, error, and whether it is live. Otherwise it returns the project and its recent deployments; the project defaults to the one the current folder is linked to, and without a linked folder it lists the team's projects. Use it to find what is live, what failed and which deployment to act on. Read-only. Environment variables are listed by name only. For why something failed, follow up with vercel_logs; for changes use vercel_operate. Not for local builds or for sites hosted elsewhere.",
		parameters: {
			type: "object",
			properties: {
				deployment: { type: "string", description: "Deployment id (dpl_…) or its address." },
				project: { type: "string", description: "Project name or id. Defaults to the linked project." },
				team: { type: "string", description: "Team slug, when the project is in another team." },
				environment: { type: "string", enum: ["production", "preview"], description: "Only this environment." },
				state: { type: "string", enum: [...STATES], description: "Only deployments in this state." },
				limit: { type: "integer", minimum: 1, maximum: 50, description: "How many deployments. Default 10." },
			},
			additionalProperties: false,
		},
		scope_use: ["conversation", "project"],
		handler: async ({ trigger, session }) => {
			const parsed = inputSchema.safeParse(trigger.input ?? {});
			if (!parsed.success) return problem(`Invalid input: ${parsed.error.issues[0]?.message}`, "Check the arguments.");
			const input = parsed.data;
			try {
				const scope = await resolveScope(deck, input, session.cwd ?? null);
				if ("ok" in scope) return scope;
				if (input.deployment) {
					const host = input.deployment.replace(/^https?:\/\//u, "").replace(/\/.*$/u, "");
					const deployment = await deck.client.deployment(host, scope.team);
					const project = await deck.client.project(deployment.projectId, scope.team);
					return {
						ok: true,
						deployment: describeDeployment(deployment, project),
						project: describeProject(project, true),
						notice: DATA_NOTICE,
						nextStep:
							deployment.state === "ERROR"
								? "Call vercel_logs with kind build and this deployment to see why it failed."
								: "Use vercel_logs with kind runtime for problems on a deployment that is READY.",
					};
				}
				if (!scope.projectId) {
					const { projects } = await loadWorkspace(deck);
					const listed =
						scope.team?.id === deck.store.state.get().team?.id ? projects : await deck.client.projects(scope.team);
					return {
						ok: true,
						team: scope.team?.slug ?? null,
						projects: listed.map((project) => describeProject(project)),
						notice: DATA_NOTICE,
						nextStep: "The current folder is not linked to a Vercel project. Call again with a project name.",
					};
				}
				const project = await deck.client.project(scope.projectId, scope.team);
				const { deployments, hasMore } = await deck.client.deployments({
					team: scope.team,
					projectId: project.id,
					environment: input.environment,
					state: input.state,
					limit: input.limit ?? 10,
				});
				return {
					ok: true,
					team: scope.team?.slug ?? null,
					project: describeProject(project, true),
					deployments: deployments.map((deployment) => describeDeployment(deployment, project)),
					hasMore,
					notice: DATA_NOTICE,
					nextStep: "Pick a deployment by id. Use vercel_logs to find out why one failed.",
				};
			} catch (error) {
				return problemFromError(error);
			}
		},
	};
}
