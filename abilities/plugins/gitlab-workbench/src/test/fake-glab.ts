import type { CommandRunner } from "../domain/glab-client";

type Json = unknown;

export interface FakeGlab {
    run: CommandRunner;
    calls: Array<{ file: string; args: string[]; cwd?: string }>;
    /** `host:path`（小写）→ 该项目的假数据；没有的项目按 404 处理。 */
    projects: Record<string, FakeProject>;
    /** 每个实例的登录状态。 */
    authenticated: Record<string, boolean>;
    /** 让下一次 API 调用以这个 stderr 失败（模拟 401 / 403 / 429 / 500）。 */
    fail?: { stderr: string };
    /** 只让某一个实例失败：stderr 可以直接写 `401 Unauthorized` 这类状态行。 */
    failByHost?: Record<string, string>;
    /** `git remote -v` 的输出，按目录。 */
    remotes: Record<string, string>;
    /** 提交详情与它的 diff，供 `/repository/commits/:sha[/diff]` 使用。 */
    projectCommitFixtures?: never;
    /** `host:path` → 数字 id（首次访问时分配）。 */
    projectIds: Record<string, number>;
    /** 模拟老版本：不认 `%2F` 编码的路径式 id，只认数字 id。 */
    rejectPathStyleIds?: boolean;
}

/** 每个 `host:path` 一个稳定的数字 id，模拟真实实例里「路径→id」的对应关系。 */
function idFor(fake: FakeGlab, key: string): number {
    fake.projectIds[key] ??= Object.keys(fake.projectIds).length + 1;
    return fake.projectIds[key]!;
}

export interface FakeProject {
    /** `/todos` 返回的待办。 */
    todos: Json[];
    /** `/merge_requests` 的条目，按 `state` / `scope` / `source_branch` 过滤。 */
    mergeRequests: Json[];
    /** `/merge_requests/:iid` 的详情，缺省用列表里的那条。 */
    details?: Record<number, Json>;
    /** `/issues` 的条目，按 `state` / `scope` 过滤。 */
    issues?: Json[];
    /** `/labels` 的返回体：筛选下拉与详情栏标签选择器的数据源。 */
    labels?: Json[];
    /** `/pipelines` 列表（项目级）。 */
    pipelineList?: Json[];
    /** `/merge_requests/:iid/pipelines`。 */
    pipelines?: Record<number, Json[]>;
    /** `/merge_requests/:iid/diffs`：不提供即模拟老实例（该端点 404）。 */
    diffs?: Json[];
    /** `/merge_requests/:iid/changes` 的 `changes` 数组。 */
    changesOnly?: Json[];
    /** `/pipelines/:id/jobs`。 */
    jobs?: Record<number, Json[]>;
    /** `/repository/blobs/:sha/raw` 的正文。 */
    blobRaw?: string;
    /** `/repository/files/:path/raw` 的正文。 */
    fileRaw?: string;
    /** `/repository/commits/:sha` 的返回体。 */
    commitDetail?: Json;
    /** `/repository/commits/:sha/diff` 的返回体。 */
    commitDiff?: Json[];
    /** `/pipelines/:id` 的详情。 */
    pipelineDetail?: Record<number, Json>;
    /** `gitlab_inbox` 等需要项目自身统计时用。 */
    project?: Json;
}

const ok = (stdout: unknown) => ({ stdout: JSON.stringify(stdout), stderr: "", exitCode: 0 });

/** `glab api -i` 的输出形状：状态行 + 响应头 + 空行 + JSON 正文。 */
function withHeaders(page: unknown[], total: number, args: string[]) {
    const perPage = Number(value(args, "per_page") ?? 20);
    const pageNumber = Number(value(args, "page") ?? 1);
    const next = page.length >= perPage ? pageNumber + 1 : "";
    const head = ["HTTP/1.1 200 OK", `x-total: ${total}`, `x-next-page: ${next}`, "", ""].join("\r\n");
    return { stdout: head + JSON.stringify(page), stderr: "", exitCode: 0 };
}

function value(args: string[], name: string): string | undefined {
    const index = args.findIndex((arg) => arg === `-f` || arg === `-F`);
    for (let i = index; i >= 0 && i < args.length; i += 1) {
        const arg = args[i];
        if (arg !== "-f" && arg !== "-F") continue;
        const pair = args[i + 1] ?? "";
        const [key, ...rest] = pair.split("=");
        if (key === name) return rest.join("=");
    }
    // 后面的 -f 覆盖前面的：倒着找更接近 glab 的行为。
    const fields: Record<string, string> = {};
    for (let i = 0; i < args.length - 1; i += 1) {
        if (args[i] !== "-f" && args[i] !== "-F") continue;
        const [key, ...rest] = (args[i + 1] ?? "").split("=");
        if (key) fields[key] = rest.join("=");
    }
    return fields[name];
}

function flag(args: string[], name: string): string | undefined {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : undefined;
}

/** 按 `state` / `scope` / `source_branch` 过滤列表，与 GitLab 语义一致的最小实现。 */
function filterMergeRequests(items: Json[], args: string[], viewer: string): Json[] {
    const state = value(args, "state");
    const scope = value(args, "scope");
    const sourceBranch = value(args, "source_branch");
    return items.filter((item) => {
        const mr = item as Record<string, unknown>;
        if (state && mr.state !== state) return false;
        if (sourceBranch && mr.source_branch !== sourceBranch) return false;
        if (scope === "assigned_to_me" && (mr.assignees as Array<{ username: string }> | undefined)?.every((a) => a.username !== viewer)) return false;
        if (scope === "reviews_for_me" && (mr.reviewers as Array<{ username: string }> | undefined)?.every((r) => r.username !== viewer)) return false;
        if (scope === "created_by_me" && (mr.author as { username?: string } | undefined)?.username !== viewer) return false;
        return true;
    });
}

function paginate(items: Json[], args: string[]): Json[] {
    const perPage = Number(value(args, "per_page") ?? 20);
    const page = Number(value(args, "page") ?? 1);
    const start = (page - 1) * perPage;
    return items.slice(start, start + perPage);
}

/**
 * A scripted `glab` that answers the endpoints this plugin uses.
 *
 * 存在的理由：`domain/` 那十几个文件全部是对 GitLab 的方言映射，没有这一层，任何端点的
 * 改动都只能靠真机验证。它按真实 REST 的形状返回（分页、状态过滤、404），所以「忘了传
 * `scope` 却以为过滤生效了」这类错误会在这里红。
 */
export function createFakeGlab(viewer = "octo"): FakeGlab {
    const fake: FakeGlab = {
        calls: [],
        projects: {},
        authenticated: { "gitlab.com": true },
        remotes: {},
        projectIds: {},
        run: async (file, args, options) => {
            fake.calls.push({ file, args, cwd: options?.cwd });

            if (file === "git") {
                if (args[0] === "--version") {
                    const cwd = options?.cwd;
                    if (cwd && !fake.remotes[cwd]) throw Object.assign(new Error("spawn git ENOENT"), { code: "ENOENT" });
                    return ok("git version 2.47.0\n".trim());
                }
                if (args[0] === "remote") {
                    const remotes = options?.cwd ? fake.remotes[options.cwd] : undefined;
                    return remotes
                        ? { stdout: remotes, stderr: "", exitCode: 0 }
                        : { stdout: "", stderr: "not a git repo", exitCode: 128 };
                }
                return { stdout: "", stderr: "", exitCode: 0 };
            }

            if (file !== "glab") return { stdout: "", stderr: "", exitCode: 1 };

            if (args[0] === "auth" && args[1] === "status") {
                const host = flag(args, "--hostname") ?? "gitlab.com";
                return fake.authenticated[host]
                    ? { stdout: `${host}\n  ✓ Logged in\n`, stderr: "", exitCode: 0 }
                    : { stdout: "", stderr: "not logged in to this host", exitCode: 1 };
            }

            if (args[0] === "repo" && args[1] === "clone") return { stdout: "", stderr: "", exitCode: 0 };

            if (args[0] === "api" && args[1] === "graphql") {
                const query = args.find((arg) => arg.startsWith("query=")) ?? "";
                if (query.includes("mergeRequests")) {
                    const project = Object.values(fake.projects)[0];
                    return ok({ data: { project: { mergeRequests: { count: project?.mergeRequests.length ?? 0 } } } });
                }
                return ok({ data: {} });
            }

            if (args[0] !== "api") return { stdout: "", stderr: "", exitCode: 1 };

            const host = flag(args, "--hostname") ?? "gitlab.com";
            // 单个实例挂在（未登录 / 403 / 429），其余实例照常——这是多实例下最常见的一种失败。
            const hostFailure = fake.failByHost?.[host];
            if (hostFailure) return { stdout: "", stderr: hostFailure, exitCode: 1 };
            if (fake.fail) return { stdout: "", stderr: fake.fail.stderr, exitCode: 1 };

            const rawPath = (args[1] ?? "").split("?")[0] ?? "";
            const segments = rawPath.split("/").filter(Boolean).map((segment) => decodeURIComponent(segment));

            // `POST /todos/:id/mark_as_done`：把那条从待办里去掉。
            if (segments[0] === "todos" && segments[1] !== undefined && segments[2] === "mark_as_done") {
                const id = Number(segments[1]);
                let removed = false;
                for (const project of Object.values(fake.projects)) {
                    const before = project.todos.length;
                    project.todos = project.todos.filter((todo) => (todo as { id?: number }).id !== id);
                    removed = removed || project.todos.length !== before;
                }
                return removed ? ok({ id }) : { stdout: "", stderr: "404 Not Found", exitCode: 1 };
            }

            // `/projects?membership=true`：账号能看到的项目。`-i` 时才带响应头，
            // 与真实 glab 的输出形状一致（状态行 + 头 + 空行 + JSON）。
            if (segments.length === 1 && segments[0] === "projects") {
                const visible = Object.entries(fake.projects)
                    .filter(([key]) => key.startsWith(`${host}:`))
                    .map(([key]) => ({ id: idFor(fake, key), path_with_namespace: key.slice(host.length + 1) }));
                const page = paginate(visible, args);
                const body = JSON.stringify(page);
                if (!args.includes("-i")) return ok(page);
                const headers = [
                    "HTTP/1.1 200 OK",
                    `x-total: ${visible.length}`,
                    `x-next-page: ${page.length >= Number(value(args, "per_page") ?? 20) ? Number(value(args, "page") ?? 1) + 1 : ""}`,
                    "",
                    "",
                ].join("\r\n");
                return { stdout: headers + body, stderr: "", exitCode: 0 };
            }

            // `/todos`：跨项目，但**按实例**——不同 host 的凭据看到的是不同的待办。
            if (segments[0] === "todos") {
                const all = Object.entries(fake.projects)
                    .filter(([key]) => key.startsWith(`${host}:`))
                    .flatMap(([, project]) => project.todos);
                const page = paginate(all, args);
                return args.includes("-i") ? withHeaders(page, all.length, args) : ok(page);
            }

            // `/projects/<id>/...`
            if (segments[0] !== "projects") return { stdout: "", stderr: "404 Not Found", exitCode: 1 };
            const projectPath = (segments[1] ?? "").toLowerCase();
            if (fake.rejectPathStyleIds && !/^\d+$/.test(projectPath)) return { stdout: "", stderr: "404 Not Found", exitCode: 1 };
            // 插件会先用 `encodeURIComponent(path)` 试路径式 id，命中就用数字 id；
            // 这里两种都认，并把「数字 id」映射回对应项目。
            const byPath = fake.projects[`${host}:${projectPath}`];
            const byId = Object.entries(fake.projects).find(([key]) => key.startsWith(`${host}:`) && String(idFor(fake, key)) === projectPath)?.[1];
            const project = byPath ?? byId;
            if (!project) return { stdout: "", stderr: `404 Not Found`, exitCode: 1 };

            if (segments[2] === undefined) {
                return ok(project.project ?? { id: idFor(fake, `${host}:${projectPath}`), path_with_namespace: projectPath, default_branch: "main" });
            }

            if (segments[2] === "issues" && segments[3] === undefined) {
                const all = project.issues ?? [];
                const state = value(args, "state");
                const scope = value(args, "scope");
                const filtered = all.filter((item) => {
                    const issue = item as Record<string, unknown>;
                    if (state && state !== "all" && issue.state !== state) return false;
                    if (scope === "assigned_to_me") {
                        const assignees = Array.isArray(issue.assignees) ? (issue.assignees as Array<{ username?: string }>) : [];
                        if (!assignees.some((who) => who.username === viewer)) return false;
                    }
                    return true;
                });
                const issuePage = paginate(filtered, args);
                return args.includes("-i") ? withHeaders(issuePage, filtered.length, args) : ok(issuePage);
            }
            if (segments[2] === "issues" && segments[3] !== undefined && segments[4] === "notes") {
                return ok([]);
            }

            if (segments[2] === "labels" && segments[3] === undefined) {
                return ok(paginate(project.labels ?? [], args));
            }

            if (segments[2] === "merge_requests" && segments[3] === undefined) {
                const filtered = filterMergeRequests(project.mergeRequests, args, viewer);
                const mrPage = paginate(filtered, args);
                return args.includes("-i") ? withHeaders(mrPage, filtered.length, args) : ok(mrPage);
            }
            if (segments[2] === "merge_requests" && segments[3] !== undefined) {
                const iid = Number(segments[3]);
                const base = project.mergeRequests.find((item) => (item as { iid?: number }).iid === iid);
                if (segments[4] === "pipelines") return ok(project.pipelines?.[iid] ?? []);
                // 实测有实例没有 `/diffs`：不配置 diffs 就返回 404，让调用方走 `/changes`。
                if (segments[4] === "diffs") {
                    return project.diffs ? ok(project.diffs) : { stdout: "", stderr: "404 Not Found", exitCode: 1 };
                }
                if (segments[4] === "changes") {
                    const detail = (project.details?.[iid] ?? project.mergeRequests.find((row) => Number((row as Record<string, unknown>).iid) === iid) ?? {}) as Record<string, unknown>;
                    return ok({ ...detail, changes: project.changesOnly ?? [] });
                }
                const detail = project.details?.[iid] ?? base;
                return detail ? ok(detail) : { stdout: "", stderr: "404 Not Found", exitCode: 1 };
            }
            if (segments[2] === "pipelines" && segments[3] === undefined) {
                return ok(paginate(project.pipelineList ?? [], args));
            }
            if (segments[2] === "pipelines" && segments[3] !== undefined) {
                const id = Number(segments[3]);
                if (segments[4] === "jobs") return ok(project.jobs?.[id] ?? []);
                return ok(project.pipelineDetail?.[id] ?? { id, status: "success" });
            }

            // 文件正文：`blobs/<sha>/raw` 不带路径，反向代理拦截 `%2F` 的实例只能用这一条。
            if (segments[2] === "repository" && segments[3] === "blobs" && segments[5] === "raw") {
                return project.blobRaw === undefined ? { stdout: "", stderr: "404 Not Found", exitCode: 1 } : { stdout: project.blobRaw, stderr: "", exitCode: 0 };
            }
            if (segments[2] === "repository" && segments[3] === "files" && segments[5] === "raw") {
                return project.fileRaw === undefined ? { stdout: "", stderr: "404 Not Found", exitCode: 1 } : { stdout: project.fileRaw, stderr: "", exitCode: 0 };
            }

            // 提交详情与它的 diff 是两个端点（`/commits/:sha` 与 `/commits/:sha/diff`）。
            if (segments[2] === "repository" && segments[3] === "commits" && segments[4] !== undefined) {
                if (segments[5] === "diff") return ok(project.commitDiff ?? []);
                if (segments[5] === undefined) {
                    return ok(project.commitDetail ?? { id: segments[4], title: "commit", message: "commit", parent_ids: [] });
                }
            }

            return ok([]);
        },
    };
    return fake;
}
