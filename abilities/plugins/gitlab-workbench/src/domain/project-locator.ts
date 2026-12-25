import { trimTrailingSeparators } from "../shared/state/platform";
import type { GlabClient } from "./glab-client";
import { parseGitConfigRemotes, preferOrigin } from "./git-config";
import { DEFAULT_HOST, isForeignForgeHost, type RemoteTarget, looksLikeMirroredPath, normalizeHost, parseGitlabRemote } from "./instance";

/* ------------------------------------------------------------------------------------------------
 * 从 git 读出「这个目录属于哪个 GitLab 项目」
 *
 * 两条路，顺序固定：
 *  1. `git remote -v` —— 精确，且 git 能跑时覆盖所有情况；
 *  2. 目录自己的 `.git/config` —— git 跑不起来时的唯一出路（macOS 命令行工具 / PATH）。
 *
 * 输出的标识必须带实例：同一个路径在 gitlab.com 与自建实例上完全可能同名，而实例决定了
 * 凭据、请求与缓存键。
 * ---------------------------------------------------------------------------------------------- */

export interface RepoFileReader {
    readFile(path: string): Promise<{ content: string }>;
    stat(path: string): Promise<unknown | null>;
}

export type DiskProbe =
    /** `matched=false` 表示 remote 指向的地址不在已配置实例里（常见于「同一台服务器、内网 IP 与域名两种地址」）。 */
    | { kind: "project"; target: RemoteTarget; matched: boolean }
    /** `.git` 在，但没有指向 GitLab 的 remote（别的代码托管服务 / 无远程 / 只有 pushurl）。 */
    | { kind: "no-remote" }
    /** 一路上都没找到 `.git`。 */
    | { kind: "not-git" };

/** 向上找 `.git` 的层数上限：够深（monorepo），又不至于让一个错误路径绕圈。 */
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
        // EISDIR（读了目录）、ENOENT，或「这个路径不在项目里」——都没有内容可读。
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

/** Every remote URL in a folder's own `.git`, walked upwards the way git does. */
async function remoteUrlsFromDisk(fs: RepoFileReader, startDir: string): Promise<{ urls: string[]; foundGit: boolean }> {
    let dir: string | null = trimTrailingSeparators(startDir);
    for (let depth = 0; dir && depth < MAX_ASCENT; depth += 1) {
        const dotGit = joinPath(dir, ".git");
        if (await exists(fs, dotGit)) {
            const configPath = await configPathFor(fs, dotGit);
            const config = configPath ? await readText(fs, configPath) : null;
            const urls = config ? preferOrigin(parseGitConfigRemotes(config)).map((remote) => remote.url) : [];
            return { urls, foundGit: true };
        }
        dir = parentPath(dir);
    }
    return { urls: [], foundGit: false };
}

/**
 * 可接受的实例。
 *
 * 传了 `hosts` 就只认它们；什么都没配时只认默认实例（gitlab.com）——「任意 host 都算 GitLab」
 * 会把别的代码托管服务上的克隆当成 self-hosted 项目，而这正是最不该出错的那个判断。
 * 自建实例的克隆在用户把它加进设置之前，本来就无从得知。
 */

function allowedHosts(hosts: readonly string[]): string[] {
    const explicit = hosts.map((host) => normalizeHost(host)).filter((host): host is string => Boolean(host));
    return explicit.length ? explicit : [DEFAULT_HOST];
}

/**
 * Answers "which GitLab project does this folder belong to" from `.git` alone.
 */
export async function projectFromGitFiles(fs: RepoFileReader, startDir: string, hosts: readonly string[] = []): Promise<DiskProbe> {
    const { urls, foundGit } = await remoteUrlsFromDisk(fs, startDir);
    if (!foundGit) return { kind: "not-git" };
    const allowed = allowedHosts(hosts);
    // 先按已配置实例匹配；匹配不上但 URL 明显是 GitLab 形态时，仍返回目标并标记 matched=false，
    // 交给上层去判断「是不是同一台服务器的另一个地址」。
    for (const url of urls) {
        for (const host of allowed) {
            const target = parseGitlabRemote(url, host);
            if (target) return { kind: "project", target, matched: true };
        }
    }
    for (const url of urls) {
        const target = parseGitlabRemote(url);
        if (target && !isForeignForgeHost(target.host) && !looksLikeMirroredPath(target.path)) return { kind: "project", target, matched: false };
    }
    return { kind: "no-remote" };
}

/** The GitLab project a local directory clones, via `git remote -v`. */
export async function projectAtPath(glab: GlabClient, path: string, hosts: readonly string[] = []): Promise<RemoteTarget | null> {
    const remotes = await glab.git(["remote", "-v"], path);
    if (!remotes) return null;
    return pickFromRemoteOutput(remotes, hosts);
}

/** 同 projectAtPath，但带上 `matched`。 */
export async function projectAtPathDetailed(glab: GlabClient, path: string, hosts: readonly string[] = []): Promise<{ target: RemoteTarget; matched: boolean } | null> {
    const remotes = await glab.git(["remote", "-v"], path);
    if (!remotes) return null;
    return pickRemote(remotes, hosts);
}

/** `git remote -v` 的文本 → 项目标识。origin 优先，其次是列表里第一个能认出的 GitLab remote。 */
export function pickFromRemoteOutput(remotes: string, hosts: readonly string[] = []): RemoteTarget | null {
    return pickRemote(remotes, hosts)?.target ?? null;
}

/** 同 pickFromRemoteOutput，但带 `matched`：是否与已配置实例一致。 */
export function pickRemote(remotes: string, hosts: readonly string[] = []): { target: RemoteTarget; matched: boolean } | null {
    // 只看 fetch 地址：只有 push url 的 remote 拉不到内容，不算这个目录的来源。
    const lines = remotes
        .split("\n")
        .filter(Boolean)
        .filter((line) => !line.includes("(push)"));
    const ordered = [...lines.filter((line) => line.startsWith("origin")), ...lines];
    const allowed = allowedHosts(hosts);
    for (const line of ordered) {
        const url = line.split(/\s+/)[1];
        if (!url) continue;
        for (const host of allowed) {
            const target = parseGitlabRemote(url, host);
            if (target) return { target, matched: true };
        }
    }
    for (const line of ordered) {
        const url = line.split(/\s+/)[1];
        if (!url) continue;
        const target = parseGitlabRemote(url);
        if (target && !isForeignForgeHost(target.host) && !looksLikeMirroredPath(target.path)) return { target, matched: false };
    }
    return null;
}

/** Whether `path` is a clone of exactly `target` (host + path, any of its remotes). */
export async function pathMatchesProject(glab: GlabClient, path: string, target: RemoteTarget, hosts: readonly string[] = []): Promise<boolean> {
    const remotes = await glab.git(["remote", "-v"], path);
    if (!remotes) return false;
    const wanted = `${target.host}:${target.path.toLowerCase()}`;
    const allowed = allowedHosts(hosts);
    return remotes.split("\n").some((line) => {
        const url = line.split(/\s+/)[1];
        if (!url) return false;
        const found = allowed.map((host) => parseGitlabRemote(url, host)).find(Boolean);
        return found ? `${found.host}:${found.path.toLowerCase()}` === wanted : false;
    });
}
