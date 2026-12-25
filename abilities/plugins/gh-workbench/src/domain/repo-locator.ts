import { trimTrailingSeparators } from "../shared/state/platform";
import { parseGitConfigRemotes, preferOrigin } from "./git-config";
import type { GhClient } from "./gh-client";

/** `git@github.com:o/n.git`, `https://github.com/o/n(.git)`, `ssh://git@github.com/o/n` → `o/n` (lower-cased). */
export function parseGithubRemote(url: string): string | null {
    const match = /github\.com[:/]+([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i.exec(url.trim());
    if (!match?.[1] || !match[2]) return null;
    return `${match[1]}/${match[2]}`.toLowerCase();
}

export function normalizeRepo(repo: string): string {
    return repo.trim().toLowerCase();
}

/** The GitHub repository a local directory clones, or `null` when it is not a GitHub checkout. */
export async function repoAtPath(gh: GhClient, path: string): Promise<string | null> {
    const remotes = await gh.git(["remote", "-v"], path);
    if (!remotes) return null;
    // Prefer `origin`, fall back to the first GitHub remote (forks often keep upstream as well).
    const lines = remotes.split("\n");
    const ordered = [...lines.filter((line) => line.startsWith("origin")), ...lines];
    for (const line of ordered) {
        const url = line.split(/\s+/)[1];
        const repo = url ? parseGithubRemote(url) : null;
        if (repo) return repo;
    }
    return null;
}

/** Whether `path` is a clone of `repo` (any of its remotes). */
export async function pathMatchesRepo(gh: GhClient, path: string, repo: string): Promise<boolean> {
    const remotes = await gh.git(["remote", "-v"], path);
    if (!remotes) return false;
    const wanted = normalizeRepo(repo);
    return remotes.split("\n").some((line) => {
        const url = line.split(/\s+/)[1];
        return url ? parseGithubRemote(url) === wanted : false;
    });
}

/** Scans code roots for GitHub clones: `owner/name` → local path (first hit wins). */
export async function scanCodeRoots(gh: GhClient, roots: readonly string[]): Promise<Record<string, string>> {
    const found: Record<string, string> = {};
    for (const root of roots) {
        const dirs = await gh.findGitDirs(root);
        const repos = await Promise.all(dirs.map(async (dir) => [dir, await repoAtPath(gh, dir)] as const));
        for (const [dir, repo] of repos) if (repo && !found[repo]) found[repo] = dir;
    }
    return found;
}

export type FolderCheck =
    | { kind: "match" }
    | { kind: "missing" }
    | { kind: "not-git" }
    | { kind: "other-repo"; repo: string | null };

/** Whether `path` can host work on `repo`: it must exist and be a clone of exactly that repository. */
export async function checkRepoFolder(gh: GhClient, path: string, repo: string): Promise<FolderCheck> {
    if (!(await gh.directoryExists(path))) return { kind: "missing" };
    if (await pathMatchesRepo(gh, path, repo)) return { kind: "match" };
    const remotes = await gh.git(["remote", "-v"], path);
    if (remotes === null) return { kind: "not-git" };
    return { kind: "other-repo", repo: await repoAtPath(gh, path) };
}

/** `parent/name` for a clone of `owner/name`. */
export function cloneTarget(parent: string, repo: string): string {
    const name = repo.split("/")[1] ?? repo;
    return `${trimTrailingSeparators(parent)}/${name}`;
}

/* ------------------------------------------------------------------------------------------------
 * Reading the clone straight off disk
 *
 * When `git` cannot run (macOS refuses the shim `/usr/bin/git` while the command-line tools are
 * missing, or git is simply not on the app's PATH), the plugin still has to answer "which GitHub
 * repository is this folder?" — otherwise a perfectly good clone looks like "not a GitHub
 * repository". `.git/config` holds that answer, so read it instead.
 * ---------------------------------------------------------------------------------------------- */

/** The slice of `ctx.fs` this module needs; tests pass a Map. */
export interface RepoFileReader {
    readFile(path: string): Promise<{ content: string }>;
    stat(path: string): Promise<unknown | null>;
}

export type DiskProbe =
    /** `.git` was found and one of its remotes points at GitHub. */
    | { kind: "repo"; repo: string }
    /** `.git` was found but no remote points at GitHub (or there is no remote at all). */
    | { kind: "no-remote" }
    /** No `.git` anywhere up the tree. */
    | { kind: "not-git" };

/** How far up to look for `.git`: deep enough for monorepo checkouts, bounded so a stray path cannot loop. */
const MAX_ASCENT = 40;


/** Joins with whichever separator the caller's path already uses. */
export function joinPath(dir: string, name: string): string {
    const base = trimTrailingSeparators(dir);
    const separator = base.includes("\\") && !base.includes("/") ? "\\" : "/";
    return `${base}${separator}${name}`;
}

/** The containing folder, or `null` at the filesystem root. */
export function parentPath(dir: string): string | null {
    const trimmed = trimTrailingSeparators(dir);
    if (!trimmed) return null;
    const cut = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
    if (cut <= 0) return null;
    const parent = trimmed.slice(0, cut);
    return /^[A-Za-z]:$/.test(parent) ? `${parent}\\` : parent;
}

/** `gitdir: ../../foo/.git/worktrees/x` → an absolute, dot-free path. */
export function resolvePathRef(baseDir: string, ref: string): string {
    const unified = (ref.startsWith("/") || /^[A-Za-z]:/.test(ref) ? ref : `${baseDir}/${ref}`).replace(/\\/g, "/");
    const drive = /^[A-Za-z]:/.exec(unified)?.[0] ?? "";
    const absolute = Boolean(drive) || unified.startsWith("/");
    const parts: string[] = [];
    for (const part of unified.slice(drive.length).split("/")) {
        if (!part || part === ".") continue;
        if (part === "..") parts.pop();
        else parts.push(part);
    }
    const joined = parts.join("/");
    return drive ? `${drive}/${joined}` : absolute ? `/${joined}` : joined;
}

async function readText(fs: RepoFileReader, path: string): Promise<string | null> {
    try {
        return (await fs.readFile(path)).content;
    } catch {
        // A directory read throws (EISDIR), a missing file throws ENOENT, and a folder outside the
        // project throws its own error — in every case there is nothing to read here.
        return null;
    }
}

async function exists(fs: RepoFileReader, path: string): Promise<boolean> {
    try {
        return (await fs.stat(path)) !== null;
    } catch {
        return false;
    }
}

/** Config file behind a `.git` entry: a directory, a worktree pointer, or a submodule pointer. */
async function configPathFor(fs: RepoFileReader, dotGit: string): Promise<string | null> {
    const pointer = await readText(fs, dotGit);
    if (pointer !== null) {
        const match = /^gitdir:\s*(.+)$/im.exec(pointer.trim());
        if (!match?.[1]) return null;
        const gitDir = resolvePathRef(parentPath(dotGit) ?? dotGit, match[1].trim());
        // Linked worktrees keep `config` in the *common* dir, not in the per-worktree gitdir.
        const common = await readText(fs, joinPath(gitDir, "commondir"));
        return common?.trim() ? joinPath(resolvePathRef(gitDir, common.trim()), "config") : joinPath(gitDir, "config");
    }
    return (await exists(fs, dotGit)) ? joinPath(dotGit, "config") : null;
}

/**
 * Answers "which GitHub repository does this folder belong to" from `.git` alone, walking up like
 * git does so a conversation started in `repo/packages/app` still finds the clone's remote.
 */
export async function repoFromGitFiles(fs: RepoFileReader, startDir: string): Promise<DiskProbe> {
    let dir: string | null = trimTrailingSeparators(startDir);
    for (let depth = 0; dir && depth < MAX_ASCENT; depth += 1) {
        const dotGit = joinPath(dir, ".git");
        if (await exists(fs, dotGit)) {
            const configPath = await configPathFor(fs, dotGit);
            const config = configPath ? await readText(fs, configPath) : null;
            if (config) {
                for (const remote of preferOrigin(parseGitConfigRemotes(config))) {
                    const repo = parseGithubRemote(remote.url);
                    if (repo) return { kind: "repo", repo };
                }
            }
            return { kind: "no-remote" };
        }
        dir = parentPath(dir);
    }
    return { kind: "not-git" };
}
