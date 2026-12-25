import { describe, expect, it, vi } from "vitest";
import { GlabClient, GlabError, MAX_PAGES, PER_PAGE } from "../domain/glab-client";
import { createFakeGlab, type FakeProject } from "./fake-glab";

const project: FakeProject = {
    todos: [],
    mergeRequests: [
        { iid: 7, state: "opened", source_branch: "feature", author: { username: "octo" }, reviewers: [{ username: "octo" }], assignees: [] },
        { iid: 8, state: "opened", source_branch: "other", author: { username: "ana" }, reviewers: [{ username: "ana" }], assignees: [{ username: "octo" }] },
        { iid: 9, state: "merged", source_branch: "done", author: { username: "octo" }, reviewers: [], assignees: [] },
    ],
    pipelines: { 7: [{ id: 101, status: "failed" }] },
    jobs: { 101: [{ id: 5, name: "test", status: "failed" }] },
};

function setup() {
    const fake = createFakeGlab();
    fake.projects["gitlab.com:group/proj"] = project;
    return { fake, client: new GlabClient(fake.run) };
}

describe("glab transport", () => {
    it("always passes --hostname so a self-hosted instance is not confused with gitlab.com", async () => {
        const { fake, client } = setup();
        await client.api("projects/group%2Fproj");
        const call = fake.calls.at(-1)!;
        expect(call.file).toBe("glab");
        expect(call.args.slice(0, 2)).toEqual(["api", "projects/group%2Fproj"]);
        expect(call.args).toContain("--hostname");
        expect(call.args[call.args.indexOf("--hostname") + 1]).toBe("gitlab.com");
    });

    it("sends the explicit host and the method", async () => {
        const { fake, client } = setup();
        fake.authenticated["gitlab.example.com"] = true;
        fake.projects["gitlab.example.com:group/proj"] = project;
        await client.api("projects/group%2Fproj/merge_requests/7/merge", {
            host: "gitlab.example.com",
            method: "PUT",
            fields: { sha: "abc" },
        });
        const args = fake.calls.at(-1)!.args;
        expect(args[args.indexOf("--hostname") + 1]).toBe("gitlab.example.com");
        expect(args[args.indexOf("--method") + 1]).toBe("PUT");
        expect(args.join(" ")).toContain("-f sha=abc");
    });

    it("passes fields as query parameters for reads", async () => {
        const { fake, client } = setup();
        await client.api("projects/group%2Fproj/merge_requests", {
            fields: { state: "opened", scope: "reviews_for_me", per_page: 20 },
        });
        const joined = fake.calls.at(-1)!.args.join(" ");
        expect(joined).toContain("-f state=opened");
        expect(joined).toContain("-f scope=reviews_for_me");
        expect(joined).toContain("-f per_page=20");
        // GET 必须显式声明：glab 见到 -f 会默认 POST（实测把「读项目」变成「建项目」→ 400）。
        expect(joined).toContain("--method GET");
        expect(joined).not.toContain("--method POST");
    });

    it("pages until a short page instead of trusting --paginate's concatenated output", async () => {
        const fake = createFakeGlab();
        const many = Array.from({ length: PER_PAGE + 3 }, (_, index) => ({
            iid: index + 1,
            state: "opened",
            source_branch: `b${index}`,
            author: { username: "octo" },
            reviewers: [],
            assignees: [],
        }));
        fake.projects["gitlab.com:group/proj"] = { todos: [], mergeRequests: many };
        const client = new GlabClient(fake.run);

        const all = await client.apiAll("projects/group%2Fproj/merge_requests", { fields: { state: "opened" } });
        expect(all).toHaveLength(PER_PAGE + 3);
        const pages = fake.calls.filter((call) => call.args.join(" ").includes("page=")).map((call) => call.args.join(" "));
        expect(pages.some((args) => args.includes("-f page=1"))).toBe(true);
        expect(pages.some((args) => args.includes("-f page=2"))).toBe(true);
    });

    it("stops at the page cap even if every page is full", async () => {
        const fake = createFakeGlab();
        const endless = Array.from({ length: PER_PAGE * (MAX_PAGES + 5) }, (_, index) => ({
            iid: index + 1,
            state: "opened",
            source_branch: `b${index}`,
            author: { username: "octo" },
            reviewers: [],
            assignees: [],
        }));
        fake.projects["gitlab.com:group/proj"] = { todos: [], mergeRequests: endless };
        const client = new GlabClient(fake.run);
        const all = await client.apiAll("projects/group%2Fproj/merge_requests", { fields: { state: "opened" } });
        expect(all).toHaveLength(PER_PAGE * MAX_PAGES);
    });

    it("filters by scope the way GitLab does, so a forgotten parameter shows up here", async () => {
        const { client } = setup();
        const review = await client.api<Array<{ iid: number }>>("projects/group%2Fproj/merge_requests", {
            fields: { state: "opened", scope: "reviews_for_me" },
        });
        expect(review.map((mr) => mr.iid)).toEqual([7]);

        const assigned = await client.api<Array<{ iid: number }>>("projects/group%2Fproj/merge_requests", {
            fields: { state: "opened", scope: "assigned_to_me" },
        });
        expect(assigned.map((mr) => mr.iid)).toEqual([8]);
    });

    it("reads a merge request's pipelines and their jobs", async () => {
        const { client } = setup();
        await expect(client.api("projects/group%2Fproj/merge_requests/7/pipelines")).resolves.toEqual([{ id: 101, status: "failed" }]);
        await expect(client.api("projects/group%2Fproj/pipelines/101/jobs")).resolves.toEqual([{ id: 5, name: "test", status: "failed" }]);
    });

    it("asks GraphQL for counts instead of paging the whole list", async () => {
        const { fake, client } = setup();
        const data = await client.graphql<{ project: { mergeRequests: { count: number } } }>(
            "query { project(fullPath: \"group/proj\") { mergeRequests { count } } }",
        );
        expect(data.project.mergeRequests.count).toBe(3);
        const args = fake.calls.at(-1)!.args;
        expect(args.slice(0, 2)).toEqual(["api", "graphql"]);
        expect(args).toContain("--hostname");
    });
});

describe("302 redirect after domain migration", () => {
    it("retries a PUT against the redirect target with the same body and the original host token", async () => {
        const calls: Array<{ args: string[]; env?: Record<string, string> }> = [];
        const runner = async (_file: string, args: string[], options?: { env?: Record<string, string> }) => {
            calls.push({ args, env: options?.env });
            if (args.includes("--version")) return { stdout: "glab 1.135.0", stderr: "", exitCode: 0 };
            if (args[0] === "auth" && args[1] === "status" && args.includes("--show-token")) {
                return { stdout: "git.woliuai.com\n  ✓ Logged in\n  ✓ Token: glpat-old-token-12345\n", stderr: "", exitCode: 0 };
            }
            if (args[0] === "api" && args.includes("git.woliuai.com")) {
                return {
                    stdout: "",
                    stderr: 'Put "https://git.woliuai.com/api/v4/projects/822/merge_requests/129": refusing to follow the 302 redirect from https://git.rongshantech.com/api/v4/projects/822/merge_requests/129, which would resend this PUT request as a GET without its body.',
                    exitCode: 1,
                };
            }
            if (args[0] === "api" && args.includes("git.rongshantech.com")) {
                return { stdout: '{"iid":129,"state":"merged"}', stderr: "", exitCode: 0 };
            }
            return { stdout: "", stderr: "unexpected", exitCode: 1 };
        };
        const client = new GlabClient(runner);
        const result = await client.apiRaw("projects/822/merge_requests/129/merge", {
            host: "git.woliuai.com",
            method: "PUT",
            fields: { squash: "true", should_remove_source_branch: "true" },
        });
        expect(result).toMatchObject({ iid: 129 });
        const apiCalls = calls.filter((call) => call.args[0] === "api");
        expect(apiCalls).toHaveLength(2);
        const retry = apiCalls[1]!;
        expect(retry.args[retry.args.indexOf("--hostname") + 1]).toBe("git.rongshantech.com");
        expect(retry.args[retry.args.indexOf("--method") + 1]).toBe("PUT");
        expect(retry.args.join(" ")).toContain("-f squash=true");
        expect(retry.args.join(" ")).toContain("-f should_remove_source_branch=true");
        expect(retry.env?.GITLAB_TOKEN).toBe("glpat-old-token-12345");
        // 之后同一实例的写操作直接走目标域名，不再重复撞一次 302。
        await client.apiRaw("projects/822/merge_requests/129", { host: "git.woliuai.com", method: "PUT", fields: { state_event: "close" } });
        const last = calls.at(-1)!;
        expect(last.args[last.args.indexOf("--hostname") + 1]).toBe("git.rongshantech.com");
        expect(calls.filter((call) => call.args[0] === "api")).toHaveLength(3);
    });

    it("turns an unauthorised redirect into a clear login hint for the new host", async () => {
        const runner = async (_file: string, args: string[]) => {
            if (args.includes("--version")) return { stdout: "glab 1.135.0", stderr: "", exitCode: 0 };
            if (args[0] === "auth") return { stdout: "", stderr: "not logged in", exitCode: 1 };
            if (args[0] === "api" && args.includes("old.example.com")) {
                return {
                    stdout: "",
                    stderr: 'Put "https://old.example.com/api/v4/projects/1/issues/2": refusing to follow the 302 redirect from https://new.example.com/api/v4/projects/1/issues/2, which would resend this PUT request as a GET without its body.',
                    exitCode: 1,
                };
            }
            return { stdout: "", stderr: "401 Unauthorized", exitCode: 1 };
        };
        const error = await new GlabClient(runner)
            .apiRaw("projects/1/issues/2", { host: "old.example.com", method: "PUT", fields: { state_event: "close" } })
            .catch((reason: unknown) => reason);
        expect(error).toBeInstanceOf(GlabError);
        expect((error as GlabError).code).toBe("not-authenticated");
        expect((error as GlabError).message).toContain("new.example.com");
    });
});

describe("glab failures", () => {
    const failing = (stderr: string) => {
        const fake = createFakeGlab();
        fake.fail = { stderr };
        return new GlabClient(fake.run);
    };

    it("separates a missing CLI from a failed request", async () => {
        const client = new GlabClient(async () => {
            throw Object.assign(new Error("spawn glab ENOENT"), { code: "ENOENT" });
        });
        await expect(client.api("todos")).rejects.toMatchObject({ code: "not-installed" });
    });

    it("treats a refused command as the user's setting, not a bug", async () => {
        const client = new GlabClient(async () => {
            throw new Error("Command disabled by user: glab");
        });
        await expect(client.api("todos")).rejects.toMatchObject({ code: "command-disabled" });
    });

    it.each([
        ["401 Unauthorized", "not-authenticated"],
        ["no GitLab hosts configured", "not-authenticated"],
        ["403 Forbidden", "forbidden"],
        ["404 Not Found", "not-found"],
        ["429 Too Many Requests", "rate-limited"],
        ["500 Internal Server Error", "failed"],
    ])("classifies %s", async (stderr, code) => {
        const error = await failing(stderr).api("todos").catch((reason: unknown) => reason);
        expect(error).toBeInstanceOf(GlabError);
        expect((error as GlabError).code).toBe(code);
    });

    it("reports a non-JSON body instead of pretending it parsed", async () => {
        const client = new GlabClient(async () => ({ stdout: "not json", stderr: "", exitCode: 0 }));
        await expect(client.api("todos")).rejects.toMatchObject({ code: "failed" });
    });

    it("checks login per instance", async () => {
        const fake = createFakeGlab();
        const client = new GlabClient(fake.run);
        await expect(client.isAuthenticated("gitlab.com")).resolves.toBe(true);
        await expect(client.isAuthenticated("gitlab.example.com")).resolves.toBe(false);
    });
});

describe("git helpers", () => {
    it("remembers whether git could start, so 'not a repo' is not confused with 'no git'", async () => {
        const fake = createFakeGlab();
        fake.remotes["/code/proj"] = "origin\tgit@gitlab.com:group/proj.git (fetch)\n";
        const client = new GlabClient(fake.run);
        await client.git(["remote", "-v"], "/code/proj");
        expect(client.didGitStart("/code/proj")).toBe(true);

        const broken = new GlabClient(async () => {
            throw Object.assign(new Error("spawn git ENOENT"), { code: "ENOENT" });
        });
        await broken.git(["remote", "-v"], "/code/plain");
        expect(broken.didGitStart("/code/plain")).toBe(false);
    });

    it("tells a missing folder apart from a missing git", async () => {
        const fake = createFakeGlab();
        fake.remotes["/code/proj"] = "x";
        const client = new GlabClient(fake.run);
        await expect(client.directoryExists("/code/proj")).resolves.toBe(true);
        await expect(client.directoryExists("/code/missing")).resolves.toBe(false);

        const noGit = new GlabClient(vi.fn(async () => {
            throw Object.assign(new Error("spawn git ENOENT"), { code: "ENOENT" });
        }) as never);
        await expect(noGit.directoryExists("/code/proj")).rejects.toMatchObject({ code: "failed" });
    });
});

describe("HTTP method", () => {
    it("never lets glab turn a filtered read into a POST", async () => {
        const fake = createFakeGlab();
        fake.projects["gitlab.com:group/proj"] = { todos: [], mergeRequests: [] };
        const client = new GlabClient(fake.run);
        await client.api("projects/group%2Fproj/merge_requests", { fields: { state: "opened" } });
        const args = fake.calls.at(-1)!.args;
        expect(args[args.indexOf("--method") + 1]).toBe("GET");
    });
});

describe("project ids", () => {
    it("falls back to a numeric id when the instance rejects encoded paths", async () => {
        const fake = createFakeGlab();
        fake.rejectPathStyleIds = true;
        fake.projects["gitlab.com:group/sub/proj"] = { todos: [], mergeRequests: [] };
        const client = new GlabClient(fake.run);

        const ref = await client.projectRef("gitlab.com", "group/sub/proj");
        expect(ref).toMatch(/^\d+$/);
        // 第二次走缓存，不再多打一次搜索请求。
        fake.calls.length = 0;
        await expect(client.projectRef("gitlab.com", "group/sub/proj")).resolves.toBe(ref);
        expect(fake.calls).toHaveLength(0);
    });

    it("keeps the encoded path when the project cannot be found", async () => {
        const fake = createFakeGlab();
        fake.rejectPathStyleIds = true;
        const client = new GlabClient(fake.run);
        await expect(client.projectRef("gitlab.com", "group/missing")).resolves.toBe("group%2Fmissing");
    });
});

describe("query fields", () => {
    it("never sends an empty field, which this instance answers with 404", async () => {
        const fake = createFakeGlab();
        fake.projects["gitlab.com:group/proj"] = { todos: [], mergeRequests: [] };
        const client = new GlabClient(fake.run);
        await client.api("projects/1/repository/tree", { fields: { path: undefined, ref: "", per_page: 100 } }).catch(() => null);
        const args = fake.calls.at(-1)!.args.join(" ");
        expect(args).not.toContain("ref=");
        expect(args).not.toContain("path=");
        expect(args).toContain("per_page=100");
    });
});
