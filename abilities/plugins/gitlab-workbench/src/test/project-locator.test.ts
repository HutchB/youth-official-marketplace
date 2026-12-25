import { describe, expect, it, vi } from "vitest";
import { GlabClient } from "../domain/glab-client";
import { parseGitConfigRemotes, preferOrigin } from "../domain/git-config";
import { FRESH_MS, ProjectProbeCache } from "../features/current-project/services/project-probe-cache";
import {
    joinPath,
    parentPath,
    type RepoFileReader,
    pathMatchesProject,
    pickFromRemoteOutput,
    pickRemote,
    projectAtPath,
    projectFromGitFiles,
    resolvePathRef,
} from "../domain/project-locator";
import { createFakeGlab } from "./fake-glab";

/** In-memory `ctx.fs`: path → file content. Directories are implicit (a prefix of some file). */
function fakeFiles(files: Record<string, string>): RepoFileReader {
    const table = new Map(Object.entries(files));
    const isDirectory = (path: string) => [...table.keys()].some((key) => key.startsWith(`${path}/`));
    return {
        readFile: async (path) => {
            const content = table.get(path);
            if (content !== undefined) return { content };
            throw new Error(isDirectory(path) ? "EISDIR: illegal operation on a directory" : `ENOENT: ${path}`);
        },
        stat: async (path) => (table.has(path) || isDirectory(path) ? { size: 1 } : null),
    };
}

const CONFIG = `[core]
\trepositoryformatversion = 0
[remote "origin"]
\turl = git@gitlab.example.com:group/sub/proj.git
\tfetch = +refs/heads/*:refs/remotes/origin/*
`;

/** macOS 那种「git 根本起不来」的客户端。 */
const gitThatCannotStart = () =>
    new GlabClient(async () => {
        throw Object.assign(new Error("Command failed to start: git (ENOENT)"), { code: "ENOENT" });
    });

describe("git config parsing", () => {
    it("reads remote urls and prefers origin", () => {
        const remotes = parseGitConfigRemotes(`${CONFIG}[remote "upstream"]
\turl = https://gitlab.example.com/other/proj.git
`);
        expect(preferOrigin(remotes).map((remote) => remote.name)).toEqual(["origin", "upstream"]);
    });
});

describe("path helpers", () => {
    it("joins and walks up like git does", () => {
        expect(joinPath("/Users/me/proj", ".git")).toBe("/Users/me/proj/.git");
        expect(joinPath("C:\\code\\proj", ".git")).toBe("C:\\code\\proj\\.git");
        expect(parentPath("/Users/me/proj")).toBe("/Users/me");
        expect(parentPath("C:\\code\\proj")).toBe("C:\\code");
        expect(parentPath("/Users")).toBeNull();
    });

    it("resolves a worktree's gitdir pointer", () => {
        expect(resolvePathRef("/repo/.git/worktrees/wt", "../../..")).toBe("/repo");
    });
});

describe("pickFromRemoteOutput", () => {
    it("finds the GitLab project in git remote -v output", () => {
        const output = ["mirror\tgit@code.example.net:acme/proj.git (fetch)", "origin\tgit@gitlab.example.com:group/sub/proj.git (fetch)"].join("\n");
        expect(pickFromRemoteOutput(output, ["gitlab.example.com"])).toEqual({ host: "gitlab.example.com", path: "group/sub/proj" });
    });

    it("recognises the URL even when its host is not a configured instance", () => {
        const output = "origin\tgit@gitlab.com:group/proj.git (fetch)\n";
        expect(pickFromRemoteOutput(output, ["gitlab.com"])).toEqual({ host: "gitlab.com", path: "group/proj" });
        // 配的是自建实例、克隆却来自另一个 GitLab 地址：仍然解析出目标，交给上层判断是否同一处。
        expect(pickFromRemoteOutput(output, ["gitlab.example.com"])).toEqual({ host: "gitlab.com", path: "group/proj" });
        expect(pickRemote(output, ["gitlab.example.com"])).toEqual({
            target: { host: "gitlab.com", path: "group/proj" },
            matched: false,
        });
    });

    it("ignores push urls and forges that are definitely not GitLab", () => {
        expect(pickFromRemoteOutput("origin\tgit@code.example.net:a/b.git (push)")).toBeNull();
        expect(pickFromRemoteOutput("origin\tgit@github.com:acme/proj.git (fetch)")).toBeNull();
        expect(pickFromRemoteOutput("origin\tgit@gitlab.com:g/p.git (fetch)")).toEqual({ host: "gitlab.com", path: "g/p" });
    });

    it("does not turn GitHub mirrors or ssh aliases into GitLab projects", () => {
        // 实测脏数据：ghfast 镜像与 GitHub 的 ssh 别名被识别成了 GitLab 克隆。
        expect(pickFromRemoteOutput("origin\thttps://ghfast.top/https://github.com/acme/proj.git (fetch)")).toBeNull();
        expect(pickFromRemoteOutput("origin\tgit@github-maomaochong-ai:acme/proj.git (fetch)")).toBeNull();
        expect(pickFromRemoteOutput("origin\tgit@github.com:acme/proj.git (fetch)", ["gitlab.com"])).toBeNull();
    });
});

describe("projectAtPath", () => {
    it("reads the clone from git", async () => {
        const fake = createFakeGlab();
        fake.remotes["/code/proj"] = "origin\tgit@gitlab.com:group/proj.git (fetch)\n";
        const client = new GlabClient(fake.run);
        await expect(projectAtPath(client, "/code/proj", ["gitlab.com"])).resolves.toEqual({ host: "gitlab.com", path: "group/proj" });
    });

    it("returns null when the folder is not a repository", async () => {
        const fake = createFakeGlab();
        fake.remotes["/code/plain"] = "";
        const client = new GlabClient(async (file, args, options) => {
            if (file === "git" && args[0] === "remote") return { stdout: "", stderr: "not a git repo", exitCode: 128 };
            return fake.run(file, args, options);
        });
        await expect(projectAtPath(client, "/code/plain")).resolves.toBeNull();
    });
});

describe("projectFromGitFiles", () => {
    it("finds the project from a nested folder", async () => {
        const files = fakeFiles({ "/Users/me/proj/.git/config": CONFIG, "/Users/me/proj/src/index.ts": "" });
        await expect(projectFromGitFiles(files, "/Users/me/proj/src", ["gitlab.example.com"])).resolves.toEqual({
            kind: "project",
            matched: true,
            target: { host: "gitlab.example.com", path: "group/sub/proj" },
        });
    });

    it("follows a worktree pointer into the common config", async () => {
        const files = fakeFiles({
            "/code/wt/.git": "gitdir: /code/main/.git/worktrees/wt\n",
            "/code/main/.git/worktrees/wt/commondir": "../..\n",
            "/code/main/.git/config": CONFIG,
        });
        await expect(projectFromGitFiles(files, "/code/wt", ["gitlab.example.com"])).resolves.toMatchObject({ kind: "project" });
    });

    it("separates a non-GitLab repo from a folder with no git", async () => {
        const other = fakeFiles({ "/code/proj/.git/config": '[remote "origin"]\n\turl = git@github.com:acme/proj.git\n' });
        await expect(projectFromGitFiles(other, "/code/proj")).resolves.toEqual({ kind: "no-remote" });
        const mirror = fakeFiles({ "/code/proj/.git/config": '[remote "origin"]\n\turl = https://ghfast.top/https://github.com/acme/proj.git\n' });
        await expect(projectFromGitFiles(mirror, "/code/proj")).resolves.toEqual({ kind: "no-remote" });
        const alias = fakeFiles({ "/code/proj/.git/config": '[remote "origin"]\n\turl = git@github-maomaochong-ai:acme/proj.git\n' });
        await expect(projectFromGitFiles(alias, "/code/proj")).resolves.toEqual({ kind: "no-remote" });
        // 未知的自建地址：仍解析出目标，但标成未匹配，好让界面提示「加为实例」。
        const unknown = fakeFiles({ "/code/proj/.git/config": '[remote "origin"]\n\turl = http://10.0.0.9:8080/g/p.git\n' });
        await expect(projectFromGitFiles(unknown, "/code/proj")).resolves.toEqual({
            kind: "project",
            matched: false,
            target: { host: "10.0.0.9:8080", path: "g/p" },
        });
        await expect(projectFromGitFiles(fakeFiles({}), "/code/plain")).resolves.toEqual({ kind: "not-git" });
    });

    it("honours the configured instances", async () => {
        const files = fakeFiles({ "/code/proj/.git/config": CONFIG });
        await expect(projectFromGitFiles(files, "/code/proj", ["gitlab.example.com"])).resolves.toMatchObject({ kind: "project", matched: true });
        await expect(projectFromGitFiles(files, "/code/proj", ["gitlab.com"])).resolves.toMatchObject({ kind: "project", matched: false });
    });
});

describe("pathMatchesProject", () => {
    it("compares host and path, not just the path", async () => {
        const fake = createFakeGlab();
        fake.remotes["/code/proj"] = "origin\tgit@gitlab.com:group/proj.git (fetch)\n";
        const client = new GlabClient(fake.run);
        await expect(pathMatchesProject(client, "/code/proj", { host: "gitlab.com", path: "Group/Proj" })).resolves.toBe(true);
        await expect(pathMatchesProject(client, "/code/proj", { host: "gitlab.example.com", path: "group/proj" })).resolves.toBe(false);
    });
});

describe("ProjectProbeCache", () => {
    it("maps an internal-address clone onto the configured instance", async () => {
        // 实测场景：remote 指向内网 IP:端口，用户登录的是同一台服务器的域名。
        const fake = createFakeGlab();
        fake.remotes["/code/proj"] = "origin\thttp://10.0.0.9:8080/group/sub/proj.git (fetch)\n";
        fake.projects["gitlab.example.com:group/sub/proj"] = { todos: [], mergeRequests: [] };
        const probes = new ProjectProbeCache(new GlabClient(fake.run), () => ["gitlab.example.com"]);
        probes.probe("/code/proj");
        await vi.waitFor(() =>
            expect(probes.peek("/code/proj")).toEqual({
                kind: "project",
                matched: true,
                target: { host: "gitlab.example.com", path: "group/sub/proj" },
            }),
        );
    });

    it("keeps the unknown host visible when no instance has that project", async () => {
        const fake = createFakeGlab();
        fake.remotes["/code/other"] = "origin\thttp://10.0.0.9:8080/acme/other.git (fetch)\n";
        const probes = new ProjectProbeCache(new GlabClient(fake.run), () => ["gitlab.example.com"]);
        probes.probe("/code/other");
        await vi.waitFor(() =>
            expect(probes.peek("/code/other")).toEqual({
                kind: "project",
                matched: false,
                target: { host: "10.0.0.9:8080", path: "acme/other" },
            }),
        );
    });

    it("identifies the clone even when git cannot run", async () => {
        const probes = new ProjectProbeCache(
            gitThatCannotStart(),
            () => ["gitlab.example.com"],
            undefined,
            fakeFiles({ "/Users/me/proj/.git/config": CONFIG }),
        );
        probes.probe("/Users/me/proj");
        await vi.waitFor(() =>
            expect(probes.peek("/Users/me/proj")).toEqual({
                kind: "project",
                matched: true,
                target: { host: "gitlab.example.com", path: "group/sub/proj" },
            }),
        );
    });

    it("says git is unavailable instead of blaming the folder", async () => {
        const probes = new ProjectProbeCache(gitThatCannotStart(), () => [], undefined, fakeFiles({}));
        probes.probe("/Users/me/plain");
        await vi.waitFor(() => expect(probes.peek("/Users/me/plain")).toEqual({ kind: "git-unavailable" }));
    });

    it("reports a plain folder as none when git works", async () => {
        const fake = createFakeGlab();
        const client = new GlabClient(async (file, args, options) => {
            if (file === "git" && args[0] === "remote") return { stdout: "", stderr: "not a git repo", exitCode: 128 };
            return fake.run(file, args, options);
        });
        const probes = new ProjectProbeCache(client, () => []);
        probes.probe("/code/plain");
        await vi.waitFor(() => expect(probes.peek("/code/plain")).toEqual({ kind: "none" }));
    });

    it("picks a clone up on its own once the answer expires", async () => {
        vi.useFakeTimers();
        try {
            const fake = createFakeGlab();
            const client = new GlabClient(async (file, args, options) => {
                if (file === "git" && args[0] === "remote") {
                    const remotes = fake.remotes[options?.cwd ?? ""];
                    return remotes ? { stdout: remotes, stderr: "", exitCode: 0 } : { stdout: "", stderr: "not a git repo", exitCode: 128 };
                }
                return fake.run(file, args, options);
            });
            const probes = new ProjectProbeCache(client, () => []);
            probes.probe("/code/proj");
            await vi.waitFor(() => expect(probes.peek("/code/proj")).toEqual({ kind: "none" }));

            fake.remotes["/code/proj"] = "origin\tgit@gitlab.com:group/proj.git (fetch)\n";
            await vi.advanceTimersByTimeAsync(FRESH_MS.none + 1);

            await vi.waitFor(() => expect(probes.peek("/code/proj")).toMatchObject({ kind: "project" }));
        } finally {
            vi.useRealTimers();
        }
    });

    it("recheck re-asks right away when the answer was not a project", async () => {
        const fake = createFakeGlab();
        const client = new GlabClient(async (file, args, options) => {
            if (file === "git" && args[0] === "remote") {
                const remotes = fake.remotes[options?.cwd ?? ""];
                return remotes ? { stdout: remotes, stderr: "", exitCode: 0 } : { stdout: "", stderr: "not a git repo", exitCode: 128 };
            }
            return fake.run(file, args, options);
        });
        const probes = new ProjectProbeCache(client, () => []);
        probes.probe("/code/proj");
        await vi.waitFor(() => expect(probes.peek("/code/proj")).toEqual({ kind: "none" }));

        fake.remotes["/code/proj"] = "origin\tgit@gitlab.com:group/proj.git (fetch)\n";
        probes.recheck("/code/proj");
        await vi.waitFor(() => expect(probes.peek("/code/proj")).toMatchObject({ kind: "project" }));
    });

    it("stops re-checking once disposed", async () => {
        vi.useFakeTimers();
        try {
            const fake = createFakeGlab();
            const probes = new ProjectProbeCache(new GlabClient(fake.run), () => []);
            probes.probe("/code/proj");
            await vi.waitFor(() => expect(probes.peek("/code/proj")).toBeDefined());
            probes.dispose();
            await vi.advanceTimersByTimeAsync(FRESH_MS.none * 4);
            expect(probes.peek("/code/proj")).toBeUndefined();
        } finally {
            vi.useRealTimers();
        }
    });

    it("remembers the folders it found for the workbench", async () => {
        const fake = createFakeGlab();
        fake.remotes["/code/proj"] = "origin\tgit@gitlab.com:group/proj.git (fetch)\n";
        const found: Array<{ host: string; path: string; cwd: string }> = [];
        const probes = new ProjectProbeCache(new GlabClient(fake.run), () => [], (target, cwd) => found.push({ ...target, cwd }));
        probes.probe("/code/proj");
        await vi.waitFor(() => expect(found).toEqual([{ host: "gitlab.com", path: "group/proj", cwd: "/code/proj" }]));
    });
});
