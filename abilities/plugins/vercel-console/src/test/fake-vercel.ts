import type { PluginCommandRunOptions } from "@vetta-org/plugin-sdk";

type Json = Record<string, unknown>;
const T0 = Date.parse("2026-12-30T08:00:00Z");

export const TEAM = { id: "team_one", slug: "acme", name: "Acme" };
export const OTHER_TEAM = { id: "team_two", slug: "side", name: "Side" };

export const rawDeployment = (id: string, extra: Json = {}): Json => ({
	uid: id,
	url: `${id.replace("dpl_", "shop-").toLowerCase()}.vercel.app`,
	name: "shop",
	projectId: "prj_shop",
	ownerId: TEAM.id,
	state: "READY",
	readyState: "READY",
	target: null,
	createdAt: T0,
	buildingAt: T0 + 1_000,
	ready: T0 + 61_000,
	creator: { username: "bent", email: "private@example.com" },
	source: "git",
	meta: {
		githubCommitSha: `${id.slice(4).toLowerCase()}0000000`,
		githubCommitMessage: `change ${id.slice(4)}`,
		githubCommitRef: "main",
		githubCommitOrg: "acme",
		githubCommitRepo: "shop",
	},
	inspectorUrl: `https://vercel.com/acme/shop/${id}`,
	...extra,
});

/** A small Vercel behind the CLI's arguments. Records every call. */
export function createFakeVercel() {
	const world = {
		accountId: "user_1",
		signedIn: true,
		teams: [TEAM, OTHER_TEAM],
		deployments: [
			rawDeployment("dpl_Bad", {
				state: "ERROR",
				readyState: "ERROR",
				errorCode: "BUILD",
				errorMessage: "Build failed",
			}),
			rawDeployment("dpl_Preview", { createdAt: T0 - 1_000 }),
			rawDeployment("dpl_Live", { target: "production", readySubstate: "PROMOTED", createdAt: T0 - 2_000 }),
			rawDeployment("dpl_Old", { target: "production", readySubstate: "PROMOTED", createdAt: T0 - 90_000 }),
		] as Json[],
		liveId: "dpl_Live" as string | null,
		aliasRequest: null as Json | null,
		/** What Vercel reports about moving the domains. */
		aliasOutcome: "succeeded",
		uploadFiles: ["package.json", "src/app.ts"],
		buildLog: [
			{ created: T0, type: "stdout", text: "Installing dependencies" },
			{ created: T0 + 1, type: "stderr", text: "npm warn deprecated thing@1" },
			{ created: T0 + 2, type: "stdout", text: "API_TOKEN=abcdef1234567890" },
			{ created: T0 + 3, type: "stderr", text: "Error: Cannot find module './cart'" },
		] as Json[],
		runtimeLog: [
			{
				id: "r1",
				timestamp: T0,
				level: "info",
				message: "",
				requestMethod: "GET",
				requestPath: "/",
				responseStatusCode: 200,
				logs: [],
			},
			{
				id: "r2",
				timestamp: T0 + 5,
				level: "error",
				message: "boom",
				requestMethod: "POST",
				requestPath: "/api/pay",
				responseStatusCode: 500,
				logs: [],
			},
		] as Json[],
	};
	const calls: { args: string[]; options?: PluginCommandRunOptions; via: "command" | "provider" }[] = [];
	const project = (): Json => ({
		id: "prj_shop",
		name: "shop",
		accountId: TEAM.id,
		framework: "nextjs",
		link: { org: "acme", repo: "shop", productionBranch: "main" },
		env: [{ key: "DATABASE_URL", value: "encrypted-secret-value", target: ["production"] }],
		targets: world.liveId
			? {
					production: {
						id: world.liveId,
						url: "shop.vercel.app",
						alias: ["shop-acme.vercel.app", "shop.dev"],
						readyState: "READY",
						createdAt: T0 - 2_000,
					},
				}
			: {},
		lastAliasRequest: world.aliasRequest,
	});
	const ok = (value: unknown) => ({
		stdout: typeof value === "string" ? value : JSON.stringify(value),
		stderr: "",
		exitCode: 0,
	});
	const fail = (message: string) => ({ stdout: "", stderr: `Vercel CLI 54.21.0\nError: ${message}\n`, exitCode: 1 });

	function api(target: string) {
		const url = new URL(target, "https://api.vercel.com");
		const last = decodeURIComponent(url.pathname.split("/").at(-1)!);
		if (url.pathname === "/v2/user")
			return ok({
				user: { id: world.accountId, username: "bent", email: "private@example.com", defaultTeamId: TEAM.id },
			});
		if (url.pathname === "/v2/teams") return ok({ teams: world.teams });
		const inTeam = url.searchParams.get("teamId") === TEAM.id;
		if (url.pathname === "/v9/projects") return ok({ projects: inTeam ? [project()] : [] });
		if (url.pathname.startsWith("/v9/projects/"))
			return inTeam && ["prj_shop", "shop"].includes(last) ? ok(project()) : fail("Project not found (404)");
		if (url.pathname === "/v6/deployments") {
			const wanted = url.searchParams;
			return ok({
				deployments: inTeam
					? world.deployments.filter(
							(item) =>
								(!wanted.get("state") || item.state === wanted.get("state")) &&
								(!wanted.get("target") || (item.target ?? "preview") === wanted.get("target")),
						)
					: [],
				pagination: { next: null },
			});
		}
		if (url.pathname.endsWith("/events")) return ok(world.buildLog);
		const found = world.deployments.find((item) => item.uid === last || item.url === last);
		return found && inTeam ? ok(found) : fail("Deployment not found (404)");
	}

	function write(args: string[]) {
		const [kind, id] = args as [string, string];
		if (kind === "deploy" || kind === "redeploy") {
			const created = rawDeployment("dpl_New", { state: "BUILDING", readyState: "BUILDING", ready: null });
			world.deployments = [created, ...world.deployments];
			return ok(
				kind === "deploy" ? { deployment: { id: "dpl_New", url: `https://${created.url}` } } : `https://${created.url}`,
			);
		}
		world.aliasRequest = { toDeploymentId: id, jobStatus: world.aliasOutcome, requestedAt: Date.now() };
		if (world.aliasOutcome === "succeeded") world.liveId = id;
		return ok("");
	}

	const run =
		(via: "command" | "provider") =>
		async (_file: string, args: string[] = [], options?: PluginCommandRunOptions) => {
			calls.push({ args, options, via });
			if (!world.signedIn) return fail('No existing credentials found. Please run `vercel login` or pass "--token"');
			if (args[0] === "api") return api(args[1]!);
			if (args.includes("--dry"))
				return ok({
					fileCount: world.uploadFiles.length,
					totalSize: 2_048,
					files: world.uploadFiles.map((path) => ({ path })),
				});
			if (args[0] === "logs") return ok(world.runtimeLog.map((entry) => JSON.stringify(entry)).join("\n"));
			return write(args);
		};
	return {
		world,
		calls,
		/** Commands that change something. */
		writes: () =>
			calls
				.filter(({ args }) => !["api", "logs"].includes(args[0]!) && !args.includes("--dry"))
				.map(({ args }) => args),
		command: { run: run("command") },
		cliProviders: {
			run: run("provider"),
			getStatus: async () => ({ providerId: "vercel", phase: "ready", version: "54.21.0", recentOutput: "" }),
			onStatusChanged: () => ({ dispose() {} }),
			install: async () => {},
		},
	};
}
