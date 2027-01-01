import { z } from "zod";
import { Observable } from "../shared/state/observable";
import { SerialFile, type TextStorage } from "./serial-file";
import type { DeploymentQuery, VercelClient } from "./vercel-client";
import { failureFromError, type VercelFailure } from "./vercel-failure";
import { type Account, type Deployment, isActive, type Project, type Team } from "./vercel-types";

export interface VercelSnapshot {
	status: "loading" | "ready" | "unavailable";
	failure: VercelFailure | null;
	account: Account | null;
	teams: readonly Team[];
	/** The team being looked at; null for an account without teams. */
	team: Team | null;
	projects: readonly Project[];
}

export interface DeploymentListing {
	status: "loading" | "ready" | "failed";
	failure: VercelFailure | null;
	deployments: readonly Deployment[];
	hasMore: boolean;
}

export type ListingFilter = Omit<DeploymentQuery, "team">;

const PROJECTS_EVERY_MS = 60_000;
const DEPLOYMENTS_EVERY_MS = 20_000;
/** While something is building, people are waiting for it. */
const ACTIVE_EVERY_MS = 6_000;

const EMPTY: VercelSnapshot = {
	status: "loading",
	failure: null,
	account: null,
	teams: [],
	team: null,
	projects: [],
};
const EMPTY_LISTING: DeploymentListing = { status: "loading", failure: null, deployments: [], hasMore: false };

/** Runs `load` now and then again after each pause, never twice at once, until stopped. */
function repeat(load: () => Promise<void>, pause: () => number): () => void {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let stopped = false;
	const run = async (): Promise<void> => {
		if (typeof document === "undefined" || document.visibilityState !== "hidden") await load();
		if (!stopped) timer = setTimeout(() => void run(), pause());
	};
	void run();
	return () => {
		stopped = true;
		clearTimeout(timer);
	};
}

/**
 * What the pages show. Nothing is fetched unless a page or a tool asks: every call starts a CLI
 * process and counts against the account's rate limit.
 */
export class VercelStore {
	readonly state = new Observable<VercelSnapshot>(EMPTY);
	/** Raised when a change went through, so open pages fetch again at once. */
	readonly revision = new Observable(0);
	private readonly listings = new Map<string, Observable<DeploymentListing>>();
	private readonly file: SerialFile;
	private savedTeamId: string | null = null;
	private generation = 0;
	private refreshing: { generation: number; done: Promise<void> } | null = null;
	private loading: Promise<void> | null = null;

	constructor(
		private readonly client: VercelClient,
		storage: TextStorage,
		onStorageError: (error: unknown) => void,
	) {
		this.file = new SerialFile(storage, "settings.json", onStorageError);
	}

	load(): Promise<void> {
		this.loading ??= this.file.read().then((value) => {
			const parsed = z.object({ teamId: z.string().nullable() }).safeParse(value);
			if (parsed.success) this.savedTeamId = parsed.data.teamId;
		});
		return this.loading;
	}

	/** Account, teams and projects. Never rejects; a problem ends up in `state`. */
	refresh(): Promise<void> {
		if (this.refreshing?.generation === this.generation) return this.refreshing.done;
		const generation = this.generation;
		const done = this.fetch(generation).finally(() => {
			if (this.refreshing?.generation === generation) this.refreshing = null;
		});
		this.refreshing = { generation, done };
		return done;
	}

	private async fetch(generation: number): Promise<void> {
		try {
			await this.load().catch(() => {});
			// Asked every time: the user can sign in to another account in a terminal at any moment.
			const [account, teams] = await Promise.all([this.client.account(), this.client.teams()]);
			const wanted = [this.state.get().team?.id, this.savedTeamId, account.defaultTeamId];
			const team = wanted.map((id) => teams.find((item) => item.id === id)).find(Boolean) ?? teams[0] ?? null;
			const projects = await this.client.projects(team);
			if (generation !== this.generation) return;
			if (this.state.get().account && this.state.get().account?.id !== account.id) this.listings.clear();
			this.state.set({ status: "ready", failure: null, account, teams, team, projects });
		} catch (error) {
			if (generation !== this.generation) return;
			this.state.update((state) => ({ ...state, status: "unavailable", failure: failureFromError(error) }));
		}
	}

	/** Forget everything on screen and load again, e.g. after signing in. */
	restart(): void {
		this.generation += 1;
		this.listings.clear();
		this.state.set(EMPTY);
		this.revision.update((value) => value + 1);
		void this.refresh();
	}

	selectTeam(team: Team): void {
		if (this.state.get().team?.id === team.id) return;
		this.generation += 1;
		this.savedTeamId = team.id;
		void this.file.write({ teamId: team.id });
		this.state.update((state) => ({ ...state, status: "loading", team, projects: [] }));
		void this.refresh();
	}

	teamById(id: string | null): Team | null {
		return this.state.get().teams.find((team) => team.id === id) ?? null;
	}

	touch(): void {
		this.revision.update((value) => value + 1);
		void this.refresh();
	}

	watch(): () => void {
		return repeat(
			() => this.refresh(),
			() => PROJECTS_EVERY_MS,
		);
	}

	listing(team: Team | null, filter: ListingFilter): Observable<DeploymentListing> {
		const key = JSON.stringify([team?.id, filter.projectId, filter.environment, filter.state, filter.limit]);
		let listing = this.listings.get(key);
		if (!listing) {
			listing = new Observable(EMPTY_LISTING);
			this.listings.set(key, listing);
		}
		return listing;
	}

	watchListing(team: Team | null, filter: ListingFilter): () => void {
		const listing = this.listing(team, filter);
		return repeat(
			async () => {
				try {
					const result = await this.client.deployments({ team, ...filter });
					listing.set({ status: "ready", failure: null, ...result });
				} catch (error) {
					// Keep what is on screen; one failed poll is not a reason to blank the page.
					listing.update((value) => ({ ...value, status: "failed", failure: failureFromError(error) }));
				}
			},
			() => (listing.get().deployments.some(isActive) ? ACTIVE_EVERY_MS : DEPLOYMENTS_EVERY_MS),
		);
	}
}
