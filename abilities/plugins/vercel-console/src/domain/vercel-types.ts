export interface Account {
	id: string;
	username: string;
	defaultTeamId: string | null;
}

export interface Team {
	id: string;
	slug: string;
	name: string;
}

export interface Commit {
	sha: string | null;
	message: string | null;
	branch: string | null;
	author: string | null;
	repository: string | null;
}

export interface Deployment {
	id: string;
	/** Host name without a scheme. */
	url: string;
	projectId: string;
	projectName: string;
	teamId: string | null;
	/** QUEUED, INITIALIZING, BUILDING, READY, ERROR, CANCELED, BLOCKED; newer values pass through. */
	state: string;
	/** STAGED, ROLLING or PROMOTED for production deployments. */
	substate: string | null;
	/** `production`, a custom environment, or null for a preview. */
	target: string | null;
	createdAt: number;
	buildingAt: number | null;
	readyAt: number | null;
	creator: string | null;
	source: string | null;
	commit: Commit | null;
	errorCode: string | null;
	errorMessage: string | null;
	inspectorUrl: string | null;
}

export interface AliasRequest {
	toDeploymentId: string;
	status: string;
	requestedAt: number;
}

export interface Project {
	id: string;
	name: string;
	teamId: string | null;
	framework: string | null;
	repository: string | null;
	productionBranch: string | null;
	rootDirectory: string | null;
	nodeVersion: string | null;
	production: { id: string; url: string; domains: string[]; state: string; createdAt: number } | null;
	/** Names only. Vercel also returns values; they are dropped while parsing and never leave the parser. */
	variables: { key: string; targets: string[] }[];
	aliasRequest: AliasRequest | null;
}

export type LogLevel = "error" | "warning" | "info";

export interface BuildLogLine {
	at: number;
	level: LogLevel;
	text: string;
}

export interface RuntimeLogEntry {
	id: string;
	at: number;
	level: LogLevel;
	method: string | null;
	path: string | null;
	status: number | null;
	source: string | null;
	deploymentId: string | null;
	messages: string[];
}

const ACTIVE_STATES = new Set(["QUEUED", "INITIALIZING", "BUILDING"]);
export const isActive = (deployment: Pick<Deployment, "state">): boolean => ACTIVE_STATES.has(deployment.state);
export const isProduction = (deployment: Pick<Deployment, "target">): boolean => deployment.target === "production";
