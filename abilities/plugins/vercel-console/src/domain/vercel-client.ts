import type { PluginCliProviderApi, PluginCommandApi, PluginCommandRunOptions } from "@vetta-org/plugin-sdk";
import { z } from "zod";
import { CLI_PROVIDER_ID } from "../constants";
import { failureFromError, failureFromOutput, VercelFailure } from "./vercel-failure";
import { operationArgs, type UploadPlan, type VercelOperation } from "./vercel-operations";
import {
	parseAccount,
	parseBuildLog,
	parseDeployment,
	parseDeployments,
	parseProject,
	parseProjects,
	parseRuntimeLogs,
	parseTeams,
} from "./vercel-parsers";
import type { Account, BuildLogLine, Deployment, Project, RuntimeLogEntry, Team } from "./vercel-types";

const READ_TIMEOUT_MS = 60_000;
/** Uploading a large folder takes a while. */
const WRITE_TIMEOUT_MS = 15 * 60_000;
const SECRET_FILE =
	/(?:^|\/)(?:\.env(?!\.(?:example|sample|template)$)(?:\.[^/]+)?|id_(?:rsa|ed25519)|[^/]+\.(?:pem|p12|pfx))$/iu;
const uploadPlanSchema = z.object({
	fileCount: z.number(),
	totalSize: z.number(),
	files: z.array(z.object({ path: z.string() })),
});

export interface UploadSource {
	directory: string;
	ownerId: string;
	projectId: string;
}

/** Pins the project, so an edited link file cannot send the upload somewhere else. */
const uploadOptions = ({ directory, ownerId, projectId }: UploadSource) => ({
	cwd: directory,
	env: { NO_COLOR: "1", VERCEL_ORG_ID: ownerId, VERCEL_PROJECT_ID: projectId },
});

export interface DeploymentQuery {
	team: Team | null;
	projectId?: string;
	environment?: "production" | "preview";
	state?: string;
	limit?: number;
}

export interface RuntimeLogQuery {
	team: Team | null;
	projectId: string;
	deploymentId?: string;
	environment?: "production" | "preview";
	level?: "error" | "warning" | "info";
	/** `1h`, `30m` or an ISO time. */
	since?: string;
	search?: string;
	limit?: number;
}

export interface OperationOutcome {
	output: string;
	/** The deployment that was created, when the command creates one. */
	deploymentId: string | null;
	url: string | null;
}

/**
 * The only place that runs the Vercel CLI. It uses the user's own login; no token passes through here.
 *
 * Reads go through `command.run`: the CLI provider keeps only the last 64 KB of output, which would
 * cut the start off a long JSON answer. Writes print little but may run long, so they use the provider.
 */
export class VercelClient {
	constructor(
		private readonly command: Pick<PluginCommandApi, "run">,
		private readonly provider: Pick<PluginCliProviderApi, "run">,
	) {}

	async account(): Promise<Account> {
		return parseAccount(await this.get("/v2/user"));
	}

	async teams(): Promise<Team[]> {
		return parseTeams(await this.get("/v2/teams", { limit: 100 }));
	}

	async projects(team: Team | null): Promise<Project[]> {
		return parseProjects(await this.get("/v9/projects", { limit: 100, teamId: team?.id }));
	}

	async project(idOrName: string, team: Team | null): Promise<Project> {
		return parseProject(await this.get(`/v9/projects/${encodeURIComponent(idOrName)}`, { teamId: team?.id }));
	}

	async deployments(query: DeploymentQuery): Promise<{ deployments: Deployment[]; hasMore: boolean }> {
		return parseDeployments(
			await this.get("/v6/deployments", {
				limit: query.limit ?? 30,
				teamId: query.team?.id,
				projectId: query.projectId,
				target: query.environment,
				state: query.state,
			}),
		);
	}

	/** By id or by host name. */
	async deployment(idOrHost: string, team: Team | null): Promise<Deployment> {
		return parseDeployment(await this.get(`/v13/deployments/${encodeURIComponent(idOrHost)}`, { teamId: team?.id }));
	}

	async buildLog(deploymentId: string, team: Team | null): Promise<BuildLogLine[]> {
		return parseBuildLog(
			await this.get(`/v3/deployments/${encodeURIComponent(deploymentId)}/events`, {
				limit: -1,
				builds: 1,
				direction: "forward",
				teamId: team?.id,
			}),
		);
	}

	async runtimeLogs(query: RuntimeLogQuery): Promise<RuntimeLogEntry[]> {
		const options: Array<[string, string | undefined]> = [
			["--project", query.projectId],
			["--deployment", query.deploymentId],
			["--environment", query.deploymentId ? undefined : query.environment],
			["--level", query.level],
			["--since", query.since ?? "24h"],
			["--limit", String(query.limit ?? 100)],
			["--query", query.search],
			["--scope", query.team?.slug],
		];
		// One argument per option, so a search for `--follow` stays a search.
		const args = options.flatMap(([name, value]) => (value === undefined ? [] : [`${name}=${value}`]));
		return parseRuntimeLogs(await this.read(["logs", "--json", "--no-branch", ...args]));
	}

	/** What a deployment from this folder would upload. Sends nothing. Null when there are too many files to list. */
	async uploadPlan(source: UploadSource): Promise<UploadPlan | null> {
		let output: string;
		try {
			output = await this.read(["deploy", "--dry", "--target", "preview", "--yes", "--format", "json"], {
				...uploadOptions(source),
				timeoutMs: 120_000,
			});
		} catch (error) {
			// The host stops a command after 10 MB of output, which is tens of thousands of files.
			if (failureFromError(error).detail.includes("output exceeded")) return null;
			throw error;
		}
		const plan = uploadPlanSchema.parse(JSON.parse(output));
		return {
			files: plan.fileCount,
			bytes: plan.totalSize,
			secrets: plan.files.map((file) => file.path).filter((path) => SECRET_FILE.test(path)),
		};
	}

	/** Only `OperationGate` calls this. */
	async execute(operation: VercelOperation): Promise<OperationOutcome> {
		const options =
			operation.kind === "deploy-preview" ? uploadOptions({ ...operation, projectId: operation.project.id }) : {};
		let result: Awaited<ReturnType<PluginCommandApi["run"]>>;
		try {
			result = await this.provider.run(CLI_PROVIDER_ID, operationArgs(operation), {
				...options,
				timeoutMs: WRITE_TIMEOUT_MS,
			});
		} catch (error) {
			throw failureFromError(error);
		}
		if (result.exitCode !== 0) throw failureFromOutput(result.stderr || result.stdout, result.exitCode);
		const text = `${result.stdout}\n${result.stderr}`;
		const creates = operation.kind === "deploy-preview" || operation.kind === "redeploy";
		return {
			output: text.trim(),
			deploymentId: creates ? (/\bdpl_[A-Za-z0-9]+/u.exec(result.stdout)?.[0] ?? null) : null,
			url: creates ? (/https:\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)/iu.exec(result.stdout)?.[1] ?? null) : null,
		};
	}

	private async get(path: string, query: Record<string, string | number | undefined> = {}): Promise<unknown> {
		const search = new URLSearchParams();
		for (const [name, value] of Object.entries(query)) if (value !== undefined) search.set(name, String(value));
		const suffix = search.size ? `?${search.toString()}` : "";
		const output = await this.read(["api", `${path}${suffix}`, "--raw"]);
		try {
			return JSON.parse(output) as unknown;
		} catch {
			throw new VercelFailure("unexpected-data", output.slice(0, 200));
		}
	}

	private async read(args: string[], options: PluginCommandRunOptions = {}): Promise<string> {
		let result: Awaited<ReturnType<PluginCommandApi["run"]>>;
		try {
			result = await this.command.run("vercel", [...args, "--non-interactive"], {
				timeoutMs: READ_TIMEOUT_MS,
				env: { NO_COLOR: "1" },
				...options,
			});
		} catch (error) {
			throw failureFromError(error);
		}
		if (result.exitCode !== 0) throw failureFromOutput(result.stderr, result.exitCode);
		return result.stdout;
	}
}
