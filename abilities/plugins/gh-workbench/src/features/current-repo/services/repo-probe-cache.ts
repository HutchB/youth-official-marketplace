import type { GhClient } from "../../../domain/gh-client";
import { type RepoFileReader, repoAtPath, repoFromGitFiles } from "../../../domain/repo-locator";

/**
 * What a folder turned out to be.
 *
 * `git-unavailable` exists so the panel can say the truth instead of "not a GitHub repository":
 * on macOS a `/usr/bin/git` that is still the Xcode shim is refused by the host, and no amount of
 * looking at the folder tells us anything until git (or `fs.read`) works again.
 */
export type ProbeResult =
    | { kind: "repo"; repo: string }
    | { kind: "none" }
    | { kind: "git-unavailable" };

/**
 * How long an answer stays usable.
 *
 * A folder is not a fixed fact: the user clones into it, adds an `origin`, installs the command
 * line tools, or grants the plugin `fs.read` — all while the conversation stays open. Caching a
 * "not a repository" forever is what made a fixed setup keep showing the wrong thing until the app
 * was restarted, so every answer expires and is re-checked in the background:
 * - a clone is stable, but not permanent (the remote can change) → 5 min;
 * - "no clone here" can become a clone at any moment → 20 s;
 * - "git cannot run" flips as soon as tools are installed or permission is granted → 10 s.
 */
export const FRESH_MS: Record<ProbeResult["kind"], number> = {
    repo: 5 * 60_000,
    none: 20_000,
    "git-unavailable": 10_000,
};

/** Bounds the memory a long session can accumulate (one entry + timer per folder). */
const MAX_ENTRIES = 32;

interface Entry {
    result: ProbeResult;
    at: number;
}

/**
 * Remembers which folders are GitHub clones so the activity tab's `useMeta` can stay a pure
 * read during render; the probe itself runs outside render and notifies subscribers.
 *
 * Two sources, in this order:
 *  1. `git remote -v` — exact, and covers every case where git runs;
 *  2. the folder's own `.git/config` — for when git cannot run (macOS command-line tools, PATH),
 *     which is the only way a working clone would otherwise look like "not a repository".
 *
 * Answers expire (see {@link FRESH_MS}) and a timer re-probes in place, so a conversation that
 * stays open follows the folder as the user fixes it — no restart, no manual refresh.
 */
export class RepoProbeCache {
    private readonly entries = new Map<string, Entry>();
    private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
    private readonly running = new Set<string>();
    private readonly listeners = new Set<() => void>();
    private version = 0;
    private disposed = false;

    constructor(
        private readonly gh: GhClient,
        private readonly onFound?: (repo: string, cwd: string) => void,
        private readonly files?: RepoFileReader,
    ) {}

    subscribe = (listener: () => void): (() => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    getVersion = (): number => this.version;

    /** The cached answer (possibly past its expiry, until the refresh lands), or `undefined`. */
    peek(cwd: string): ProbeResult | undefined {
        return this.entries.get(cwd)?.result;
    }

    /** Probes a folder unless an answer is already fresh or another probe is in flight. */
    probe(cwd: string): void {
        if (this.disposed || this.running.has(cwd)) return;
        const entry = this.entries.get(cwd);
        if (entry && Date.now() - entry.at < FRESH_MS[entry.result.kind]) return;
        this.start(cwd);
    }

    /** Probes a folder again from scratch (after the user enabled `fs.read`, installed git, …). */
    retry(cwd: string): void {
        this.refresh(cwd);
    }

    /** Forces a probe, keeping the old answer on screen until the new one lands. */
    refresh(cwd: string): void {
        if (this.disposed) return;
        this.running.delete(cwd);
        this.start(cwd);
    }

    /**
     * Re-checks only when the answer is missing or expired.
     *
     * The panel calls this when it becomes visible again: switching back to a conversation should
     * never show a stale verdict it already had a chance to correct.
     */
    refreshIfStale(cwd: string): void {
        const entry = this.entries.get(cwd);
        if (!entry || Date.now() - entry.at >= FRESH_MS[entry.result.kind]) this.refresh(cwd);
    }

    /**
     * Re-checks a folder whose answer is not a clone, even inside its TTL.
     *
     * Users fix this by leaving the window: `git clone`, adding an `origin`, installing the command
     * line tools, granting `fs.read`. Coming back to the panel is the moment they expect it to be
     * right, and one `git remote -v` is cheaper than making them wonder.
     */
    recheck(cwd: string): void {
        const entry = this.entries.get(cwd);
        if (!entry || entry.result.kind !== "repo") {
            this.refresh(cwd);
            return;
        }
        this.refreshIfStale(cwd);
    }

    /** Forgets a folder so the next read probes again (e.g. after `git init` or adding a remote). */
    invalidate(cwd: string): void {
        this.clearTimer(cwd);
        this.entries.delete(cwd);
        this.bump();
    }

    /** Stops every pending re-check. Called when the plugin deactivates. */
    dispose(): void {
        this.disposed = true;
        for (const timer of this.timers.values()) clearTimeout(timer);
        this.timers.clear();
        this.entries.clear();
        this.listeners.clear();
    }

    private start(cwd: string): void {
        this.running.add(cwd);
        void this.resolve(cwd)
            .catch((): ProbeResult => ({ kind: "none" }))
            .then((result) => {
                if (this.disposed) return;
                this.store(cwd, result);
                if (result.kind === "repo") this.onFound?.(result.repo, cwd);
            })
            .finally(() => {
                this.running.delete(cwd);
                this.bump();
            });
    }

    private store(cwd: string, result: ProbeResult): void {
        this.entries.delete(cwd);
        this.entries.set(cwd, { result, at: Date.now() });
        // Oldest first: the Map keeps insertion order, so the first key is the coldest folder.
        while (this.entries.size > MAX_ENTRIES) {
            const oldest = this.entries.keys().next().value;
            if (oldest === undefined) break;
            this.invalidate(oldest);
        }
        this.scheduleRefresh(cwd, FRESH_MS[result.kind]);
    }

    private scheduleRefresh(cwd: string, delayMs: number): void {
        this.clearTimer(cwd);
        const timer = setTimeout(() => {
            this.timers.delete(cwd);
            if (this.disposed) return;
            this.refresh(cwd);
        }, delayMs);
        // In tests (and any non-browser runtime) do not hold the process open just for a re-check.
        (timer as { unref?: () => void }).unref?.();
        this.timers.set(cwd, timer);
    }

    private clearTimer(cwd: string): void {
        const timer = this.timers.get(cwd);
        if (timer !== undefined) clearTimeout(timer);
        this.timers.delete(cwd);
    }

    private bump(): void {
        this.version += 1;
        for (const listener of this.listeners) listener();
    }

    private async resolve(cwd: string): Promise<ProbeResult> {
        const fromGit = await repoAtPath(this.gh, cwd);
        if (fromGit) return { kind: "repo", repo: fromGit };

        const gitStarted = this.gh.didGitStart(cwd);
        const fromDisk = this.files ? await repoFromGitFiles(this.files, cwd).catch(() => null) : null;
        if (fromDisk?.kind === "repo") return { kind: "repo", repo: fromDisk.repo };
        if (gitStarted) return { kind: "none" };
        // git never ran: without a readable `.git` we honestly do not know what this folder is.
        return { kind: "git-unavailable" };
    }
}
