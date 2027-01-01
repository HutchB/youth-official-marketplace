import { z } from "zod";
import type {
	Account,
	BuildLogLine,
	Commit,
	Deployment,
	LogLevel,
	Project,
	RuntimeLogEntry,
	Team,
} from "./vercel-types";

const text = z.string().nullish();
const time = z.number().nullish();
const bag = z.record(z.string(), z.unknown());

const accountSchema = z.object({ user: z.object({ id: z.string(), username: z.string(), defaultTeamId: text }) });
const teamsSchema = z.object({ teams: z.array(z.object({ id: z.string(), slug: z.string(), name: text })) });

const deploymentSchema = z.object({
	uid: text,
	id: text,
	url: z.string(),
	name: text,
	projectId: text,
	project: z.object({ id: z.string(), name: text }).nullish(),
	ownerId: text,
	state: text,
	readyState: text,
	readySubstate: text,
	target: text,
	customEnvironment: z.object({ slug: text, id: text }).nullish(),
	created: time,
	createdAt: time,
	buildingAt: time,
	ready: time,
	creator: z.object({ username: text }).nullish(),
	source: text,
	meta: bag.nullish(),
	errorCode: text,
	errorMessage: text,
	inspectorUrl: text,
});

const projectSchema = z.object({
	id: z.string(),
	name: z.string(),
	accountId: text,
	framework: text,
	rootDirectory: text,
	nodeVersion: text,
	link: bag.nullish(),
	targets: z
		.object({
			production: z
				.object({
					id: z.string(),
					url: z.string(),
					alias: z.array(z.string()).nullish(),
					readyState: text,
					createdAt: time,
				})
				.nullish(),
		})
		.nullish(),
	env: z.array(z.object({ key: z.string(), target: z.union([z.string(), z.array(z.string())]).nullish() })).nullish(),
	lastAliasRequest: z.object({ toDeploymentId: z.string(), jobStatus: z.string(), requestedAt: z.number() }).nullish(),
});

const buildEventSchema = z.object({
	created: time,
	date: time,
	type: text,
	level: text,
	text: text,
	payload: z.object({ text: text }).nullish(),
});

const runtimeLogSchema = z.object({
	id: text,
	timestamp: z.number(),
	level: text,
	message: text,
	requestMethod: text,
	requestPath: text,
	responseStatusCode: time,
	source: text,
	deploymentId: text,
	logs: z.array(z.object({ message: text }).or(z.string())).nullish(),
});

const string = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);

/** Git details sit in `meta` under a prefix that depends on the Git host; `git` is a deploy from the CLI. */
function parseCommit(meta: Record<string, unknown> | null | undefined): Commit | null {
	if (!meta) return null;
	const provider = ["github", "gitlab", "bitbucket", "git"].find((name) => string(meta[`${name}CommitSha`]));
	if (!provider) return null;
	const owner = string(meta[`${provider}CommitOrg`]) ?? string(meta[`${provider}Org`]);
	const repository = string(meta[`${provider}CommitRepo`]) ?? string(meta[`${provider}Repo`]);
	return {
		sha: string(meta[`${provider}CommitSha`]),
		message: string(meta[`${provider}CommitMessage`]),
		branch: string(meta[`${provider}CommitRef`]),
		author: string(meta[`${provider}CommitAuthorLogin`]) ?? string(meta[`${provider}CommitAuthorName`]),
		repository: owner && repository ? `${owner}/${repository}` : repository,
	};
}

function toDeployment(raw: z.infer<typeof deploymentSchema>): Deployment {
	return {
		id: raw.uid ?? raw.id ?? "",
		url: raw.url,
		projectId: raw.projectId ?? raw.project?.id ?? "",
		projectName: raw.project?.name ?? raw.name ?? "",
		teamId: raw.ownerId?.startsWith("team_") ? raw.ownerId : null,
		state: raw.readyState ?? raw.state ?? "UNKNOWN",
		substate: raw.readySubstate ?? null,
		target: raw.target ?? raw.customEnvironment?.slug ?? raw.customEnvironment?.id ?? null,
		createdAt: raw.createdAt ?? raw.created ?? 0,
		buildingAt: raw.buildingAt ?? null,
		readyAt: raw.ready ?? null,
		creator: raw.creator?.username ?? null,
		source: raw.source ?? null,
		commit: parseCommit(raw.meta),
		errorCode: raw.errorCode ?? null,
		errorMessage: raw.errorMessage ?? null,
		inspectorUrl: raw.inspectorUrl ?? null,
	};
}

function toProject(raw: z.infer<typeof projectSchema>): Project {
	const production = raw.targets?.production;
	const owner = string(raw.link?.org) ?? string(raw.link?.projectNamespace) ?? string(raw.link?.owner);
	const repository = string(raw.link?.repo) ?? string(raw.link?.projectName) ?? string(raw.link?.slug);
	return {
		id: raw.id,
		name: raw.name,
		teamId: raw.accountId?.startsWith("team_") ? raw.accountId : null,
		framework: raw.framework ?? null,
		repository: owner && repository ? `${owner}/${repository}` : repository,
		productionBranch: string(raw.link?.productionBranch),
		rootDirectory: raw.rootDirectory ?? null,
		nodeVersion: raw.nodeVersion ?? null,
		production: production
			? {
					id: production.id,
					url: production.url,
					// Shortest first: the address people use comes before the generated ones.
					domains: [...(production.alias ?? [])].sort((a, b) => a.length - b.length),
					state: production.readyState ?? "UNKNOWN",
					createdAt: production.createdAt ?? 0,
				}
			: null,
		variables: (raw.env ?? []).map(({ key, target }) => ({
			key,
			targets: typeof target === "string" ? [target] : (target ?? []),
		})),
		aliasRequest: raw.lastAliasRequest
			? {
					toDeploymentId: raw.lastAliasRequest.toDeploymentId,
					status: raw.lastAliasRequest.jobStatus,
					requestedAt: raw.lastAliasRequest.requestedAt,
				}
			: null,
	};
}

const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;?]*[A-Za-z]`, "gu");
const ERROR_LINE = /^\s*(?:error\b|fatal\b|failed\b|npm err!|[a-z]*error:|⨯|✖|✘|×)/iu;
const WARNING_LINE = /^\s*(?:warn(?:ing)?\b|npm warn|⚠)/iu;

function levelOf(level: string | null | undefined, line: string): LogLevel {
	if (level === "error" || level === "fatal") return "error";
	if (level === "warning" || level === "warn") return "warning";
	if (ERROR_LINE.test(line)) return "error";
	return WARNING_LINE.test(line) ? "warning" : "info";
}

export function parseAccount(value: unknown): Account {
	const { user } = accountSchema.parse(value);
	return { id: user.id, username: user.username, defaultTeamId: user.defaultTeamId ?? null };
}

export const parseTeams = (value: unknown): Team[] =>
	teamsSchema.parse(value).teams.map(({ id, slug, name }) => ({ id, slug, name: name ?? slug }));

export const parseDeployment = (value: unknown): Deployment => toDeployment(deploymentSchema.parse(value));

export function parseDeployments(value: unknown): { deployments: Deployment[]; hasMore: boolean } {
	const parsed = z
		.object({ deployments: z.array(deploymentSchema), pagination: z.object({ next: time }).nullish() })
		.parse(value);
	return { deployments: parsed.deployments.map(toDeployment), hasMore: Boolean(parsed.pagination?.next) };
}

export const parseProject = (value: unknown): Project => toProject(projectSchema.parse(value));

export const parseProjects = (value: unknown): Project[] =>
	z
		.object({ projects: z.array(projectSchema) })
		.parse(value)
		.projects.map(toProject);

export function parseBuildLog(value: unknown): BuildLogLine[] {
	return z
		.array(buildEventSchema)
		.parse(value)
		.flatMap((event) => {
			// One event can hold several lines. Split them, so that nothing downstream mistakes one for a new entry.
			return (event.text ?? event.payload?.text ?? "")
				.replace(ANSI, "")
				.split(/[\r\n\u2028\u2029]+/u)
				.map((line) => line.trimEnd())
				.filter(Boolean)
				.map((line) => ({ at: event.created ?? event.date ?? 0, level: levelOf(event.level, line), text: line }));
		});
}

/** `vercel logs --json` prints one JSON object per line. Newest first; the same request can appear twice. */
export function parseRuntimeLogs(output: string): RuntimeLogEntry[] {
	const entries = new Map<string, RuntimeLogEntry>();
	for (const [index, line] of output.split("\n").entries()) {
		if (!line.trim().startsWith("{")) continue;
		const parsed = runtimeLogSchema.safeParse(JSON.parse(line));
		if (!parsed.success) continue;
		const raw = parsed.data;
		const messages = [raw.message, ...(raw.logs ?? []).map((log) => (typeof log === "string" ? log : log.message))]
			.map((message) => (message ?? "").replace(ANSI, "").trim())
			.filter(Boolean);
		const status = raw.responseStatusCode && raw.responseStatusCode > 0 ? raw.responseStatusCode : null;
		const id = raw.id ?? String(index);
		if (entries.has(id)) continue;
		entries.set(id, {
			id,
			at: raw.timestamp,
			level: status !== null && status >= 500 ? "error" : levelOf(raw.level, ""),
			method: raw.requestMethod ?? null,
			path: raw.requestPath ?? null,
			status,
			source: raw.source ?? null,
			deploymentId: raw.deploymentId ?? null,
			messages: [...new Set(messages)],
		});
	}
	return [...entries.values()].sort((a, b) => b.at - a.at);
}
