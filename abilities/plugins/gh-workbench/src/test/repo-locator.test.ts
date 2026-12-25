import { describe, expect, it, vi } from "vitest";
import { GhClient } from "../domain/gh-client";
import { parseGitConfigRemotes, preferOrigin } from "../domain/git-config";
import {
    joinPath,
    parentPath,
    type RepoFileReader,
    repoFromGitFiles,
    resolvePathRef,
} from "../domain/repo-locator";
import { FRESH_MS, RepoProbeCache } from "../features/current-repo/services/repo-probe-cache";
import { createFakeGithub } from "./fake-github";

/** In-memory `ctx.fs`: path → file content. Directories are implicit (a prefix of some file). */
function fakeFiles(files: Record<string, string>): RepoFileReader {
    const table = new Map(Object.entries(files));
    const isDirectory = (path: string) => [...table.keys()].some((key) => key.startsWith(`${path}/`));
    return {
        readFile: async (path) => {
            const content = table.get(path);
            if (content !== undefined) return { content };
            // Like the host: reading a directory is an error, not an empty file.
            throw new Error(isDirectory(path) ? "EISDIR: illegal operation on a directory" : `ENOENT: ${path}`);
        },
        stat: async (path) => (table.has(path) || isDirectory(path) ? { size: 1 } : null),
    };
}

const CONFIG = `[core]
\trepositoryformatversion = 0
\tbare = false
[remote "origin"]
\turl = git@github.com:Acme/App.git
\tfetch = +refs/heads/*:refs/remotes/origin/*
`;

/** The macOS case: the host refuses to start git at all. */
const gitThatCannotStart = () => new GhClient(async () => {
    throw Object.assign(new Error("Command failed to start: git (ENOENT)"), { code: "ENOENT" });
});

describe("git config parsing", () => {
    it("reads remote urls and ignores everything else", () => {
        expect(parseGitConfigRemotes(CONFIG)).toEqual([{ name: "origin", url: "git@github.com:Acme/App.git" }]);
    });

    it("keeps pushurl out of the picture and prefers origin", () => {
        const remotes = parseGitConfigRemotes(`[remote "upstream"]
\turl = https://github.com/other/fork.git
[remote "origin"]
\turl = https://github.com/acme/app.git
\tpushurl = git@github.com:acme/app.git
# url = https://localhost/commented-out.git
`);
        expect(preferOrigin(remotes).map((remote) => remote.name)).toEqual(["origin", "upstream"]);
        expect(remotes).toEqual([
            { name: "upstream", url: "https://github.com/other/fork.git" },
            { name: "origin", url: "https://github.com/acme/app.git" },
        ]);
    });
});

describe("path helpers", () => {
    it("joins with the separator the path already uses", () => {
        expect(joinPath("/Users/me/app", ".git")).toBe("/Users/me/app/.git");
        expect(joinPath("C:\\code\\app", ".git")).toBe("C:\\code\\app\\.git");
    });

    it("walks up to the root and stops there", () => {
        expect(parentPath("/Users/me/app")).toBe("/Users/me");
        expect(parentPath("/Users")).toBeNull();
        expect(parentPath("C:\\code\\app")).toBe("C:\\code");
        expect(parentPath("C:\\")).toBeNull();
    });

    it("resolves a worktree's gitdir pointer", () => {
        expect(resolvePathRef("/repo/.git/worktrees/wt", "../../..")).toBe("/repo");
        expect(resolvePathRef("/repo/packages/app", "../../.git/modules/app")).toBe("/repo/.git/modules/app");
        expect(resolvePathRef("/repo", "/abs/gitdir")).toBe("/abs/gitdir");
    });
});

describe("repoFromGitFiles", () => {
    it("finds the clone from a nested folder, the way git itself walks up", async () => {
        const files = fakeFiles({ "/Users/me/app/.git/config": CONFIG, "/Users/me/app/src/index.ts": "" });
        await expect(repoFromGitFiles(files, "/Users/me/app/src")).resolves.toEqual({ kind: "repo", repo: "acme/app" });
    });

    it("follows a worktree's gitdir pointer into the common config", async () => {
        const files = fakeFiles({
            "/code/app/.git": "gitdir: /code/main/.git/worktrees/app\n",
            "/code/main/.git/worktrees/app/commondir": "../..\n",
            "/code/main/.git/config": CONFIG,
        });
        await expect(repoFromGitFiles(files, "/code/app")).resolves.toEqual({ kind: "repo", repo: "acme/app" });
    });

    it("separates a git folder without a GitHub remote from a folder with no git at all", async () => {
        const gitlab = fakeFiles({ "/code/app/.git/config": '[remote "origin"]\n\turl = git@gitlab.com:acme/app.git\n' });
        await expect(repoFromGitFiles(gitlab, "/code/app")).resolves.toEqual({ kind: "no-remote" });
        await expect(repoFromGitFiles(fakeFiles({}), "/code/plain")).resolves.toEqual({ kind: "not-git" });
    });

    it("gives up quietly on a folder the plugin may not read", async () => {
        const denied: RepoFileReader = {
            readFile: async () => {
                throw new Error("Path is outside any known project directory");
            },
            stat: async () => {
                throw new Error("Path is outside any known project directory");
            },
        };
        await expect(repoFromGitFiles(denied, "/elsewhere")).resolves.toEqual({ kind: "not-git" });
    });
});

describe("RepoProbeCache", () => {
    it("still identifies the clone when git cannot run at all", async () => {
        const probes = new RepoProbeCache(gitThatCannotStart(), undefined, fakeFiles({ "/Users/me/app/.git/config": CONFIG }));
        probes.probe("/Users/me/app");
        await vi.waitFor(() => expect(probes.peek("/Users/me/app")).toEqual({ kind: "repo", repo: "acme/app" }));
    });

    it("says git is unavailable instead of blaming the folder, when neither route works", async () => {
        const probes = new RepoProbeCache(gitThatCannotStart(), undefined, fakeFiles({}));
        probes.probe("/Users/me/plain");
        await vi.waitFor(() => expect(probes.peek("/Users/me/plain")).toEqual({ kind: "git-unavailable" }));
    });

    it("keeps reporting a plain folder as none when git works", async () => {
        const fake = createFakeGithub();
        fake.directories.add("/code/plain");
        const probes = new RepoProbeCache(new GhClient(fake.run), undefined, fakeFiles({}));
        probes.probe("/code/plain");
        await vi.waitFor(() => expect(probes.peek("/code/plain")).toEqual({ kind: "none" }));
    });

    it("reports the repository the clone's git remote points at", async () => {
        const fake = createFakeGithub();
        fake.clones["/code/app"] = "acme/app";
        const probes = new RepoProbeCache(new GhClient(fake.run));
        probes.probe("/code/app");
        await vi.waitFor(() => expect(probes.peek("/code/app")).toEqual({ kind: "repo", repo: "acme/app" }));
    });

    it("re-probes after a retry so a newly granted permission takes effect", async () => {
        const probes = new RepoProbeCache(gitThatCannotStart(), undefined, fakeFiles({}));
        probes.probe("/code/app");
        await vi.waitFor(() => expect(probes.peek("/code/app")).toEqual({ kind: "git-unavailable" }));
        const seen: string[] = [];
        probes.subscribe(() => seen.push(String(probes.peek("/code/app")?.kind)));
        probes.retry("/code/app");
        await vi.waitFor(() => expect(seen).toContain("git-unavailable"));
    });

    it("expires a \"not a clone\" answer and picks the clone up on its own", async () => {
        vi.useFakeTimers();
        try {
            const fake = createFakeGithub();
            fake.directories.add("/code/app");
            const probes = new RepoProbeCache(new GhClient(fake.run));
            probes.probe("/code/app");
            await vi.waitFor(() => expect(probes.peek("/code/app")).toEqual({ kind: "none" }));

            // The user clones into that folder while the conversation stays open.
            fake.clones["/code/app"] = "acme/app";
            await vi.advanceTimersByTimeAsync(FRESH_MS.none + 1);

            await vi.waitFor(() => expect(probes.peek("/code/app")).toEqual({ kind: "repo", repo: "acme/app" }));
        } finally {
            vi.useRealTimers();
        }
    });

    it("expires a \"git cannot run\" verdict once git works again", async () => {
        vi.useFakeTimers();
        try {
            const fake = createFakeGithub();
            fake.clones["/code/app"] = "acme/app";
            let gitWorks = false;
            const gh = new GhClient(async (file, args, options) => {
                if (!gitWorks) throw Object.assign(new Error("Command failed to start: git (ENOENT)"), { code: "ENOENT" });
                return fake.run(file, args, options);
            });
            const probes = new RepoProbeCache(gh);
            probes.probe("/code/app");
            await vi.waitFor(() => expect(probes.peek("/code/app")).toEqual({ kind: "git-unavailable" }));

            // Command line tools finished installing.
            gitWorks = true;
            await vi.advanceTimersByTimeAsync(FRESH_MS["git-unavailable"] + 1);

            await vi.waitFor(() => expect(probes.peek("/code/app")).toEqual({ kind: "repo", repo: "acme/app" }));
        } finally {
            vi.useRealTimers();
        }
    });

    it("recheck re-asks right away when the answer was not a clone", async () => {
        const fake = createFakeGithub();
        fake.directories.add("/code/app");
        const probes = new RepoProbeCache(new GhClient(fake.run));
        probes.probe("/code/app");
        await vi.waitFor(() => expect(probes.peek("/code/app")).toEqual({ kind: "none" }));

        fake.clones["/code/app"] = "acme/app";
        // No waiting for the TTL: coming back to the panel is an explicit "check again".
        probes.recheck("/code/app");
        await vi.waitFor(() => expect(probes.peek("/code/app")).toEqual({ kind: "repo", repo: "acme/app" }));
    });

    it("stops re-checking once it is disposed", async () => {
        vi.useFakeTimers();
        try {
            const fake = createFakeGithub();
            fake.directories.add("/code/app");
            const probes = new RepoProbeCache(new GhClient(fake.run));
            probes.probe("/code/app");
            await vi.waitFor(() => expect(probes.peek("/code/app")).toEqual({ kind: "none" }));
            probes.dispose();
            fake.clones["/code/app"] = "acme/app";
            await vi.advanceTimersByTimeAsync(FRESH_MS.none * 4);
            expect(probes.peek("/code/app")).toBeUndefined();
        } finally {
            vi.useRealTimers();
        }
    });
});
