import type { GlabClient } from "./glab-client";
import { headerNumber } from "./glab-client";

/** A merge request list page, with the facts the list needs to explain itself. */
export interface MergeRequestList {
    items: MergeRequestRow[];
    /** Whether GitLab says there is another page (`X-Next-Page`, not "the page looked full"). */
    hasMore: boolean;
    /** Exactly how many match, from `X-Total`. `null` when the header is missing. */
    total: number | null;
    page: number;
}

export type MergeRequestScope = "reviews_for_me" | "assigned_to_me" | "created_by_me" | "all";

export interface MergeRequestRow {
    iid: number;
    title: string;
    state: string;
    draft?: boolean;
    source_branch: string;
    target_branch: string;
    updated_at?: string;
    web_url?: string;
    author?: { username?: string; name?: string; avatar_url?: string | null };
    labels?: string[];
    head_pipeline?: { id: number; status: string; web_url?: string } | null;
}

function toRow(raw: Record<string, unknown>): MergeRequestRow {
    const pipeline = (raw.head_pipeline ?? raw.pipeline ?? null) as MergeRequestRow["head_pipeline"];
    return {
        iid: Number(raw.iid ?? 0),
        title: String(raw.title ?? ""),
        state: String(raw.state ?? "opened"),
        draft: Boolean(raw.draft ?? raw.work_in_progress),
        source_branch: String(raw.source_branch ?? ""),
        target_branch: String(raw.target_branch ?? ""),
        updated_at: typeof raw.updated_at === "string" ? raw.updated_at : undefined,
        web_url: typeof raw.web_url === "string" ? raw.web_url : undefined,
        author: (raw.author ?? undefined) as MergeRequestRow["author"],
        labels: Array.isArray(raw.labels) ? (raw.labels as string[]) : [],
        head_pipeline: pipeline && typeof pipeline === "object" ? pipeline : null,
    };
}

/** List a project's merge requests. Counts and paging come from the response headers. */
export async function listMergeRequests(
    client: GlabClient,
    host: string,
    path: string,
    options: {
        scope?: MergeRequestScope;
        state?: "opened" | "closed" | "merged" | "all";
        search?: string;
        /** The branch the merge request comes from — how the activity tab finds "my branch's MR". */
        sourceBranch?: string;
        labels?: string;
        assigneeUsername?: string;
        /** `None` = 没人负责（GitLab 的原生写法）。 */
        assigneeId?: string;
        authorUsername?: string;
        orderBy?: "created_at" | "updated_at";
        sort?: "asc" | "desc";
        page?: number;
        perPage?: number;
    } = {},
): Promise<MergeRequestList> {
    const perPage = options.perPage ?? 25;
    const page = options.page ?? 1;
    const { body, headers } = await client.apiWithHeaders<Record<string, unknown>[]>(`projects/${await client.projectRef(host, path)}/merge_requests`, {
        host,
        fields: {
            state: options.state ?? "opened",
            scope: options.scope ?? "all",
            search: options.search || undefined,
            source_branch: options.sourceBranch || undefined,
            labels: options.labels || undefined,
            assignee_username: options.assigneeUsername || undefined,
            assignee_id: options.assigneeId || undefined,
            author_username: options.authorUsername || undefined,
            order_by: options.orderBy ?? "updated_at",
            sort: options.sort ?? "desc",
            per_page: perPage,
            page,
        },
    });
    const items = Array.isArray(body) ? body.map(toRow) : [];
    const nextPage = headerNumber(headers, "x-next-page");
    return { items, hasMore: nextPage !== null && nextPage > page, total: headerNumber(headers, "x-total"), page };
}

/** One merge request with the pieces the detail pane shows. */
export async function fetchMergeRequest(client: GlabClient, host: string, path: string, iid: number): Promise<MergeRequestRow> {
    const raw = await client.api<Record<string, unknown>>(`projects/${await client.projectRef(host, path)}/merge_requests/${iid}`, { host });
    return toRow(raw);
}

export interface MergeRequestDetail extends MergeRequestRow {
    description?: string | null;
    has_conflicts?: boolean;
    detailed_merge_status?: string;
    merge_status?: string;
    user_notes_count?: number;
    diff_refs?: { base_sha?: string; head_sha?: string; start_sha?: string } | null;
    approvals?: { approved_by?: Array<{ user?: { username?: string; name?: string } }>; approvals_required?: number } | null;
    /** `null` = this instance does not expose approval rules (Free without Premium). */
    approvalRules: boolean;
}

type Approvals = NonNullable<MergeRequestDetail["approvals"]>;

async function optional<T>(work: Promise<T>): Promise<T | null> {
    try {
        return await work;
    } catch {
        // Approvals are tiered: a missing one must not blank the page.
        return null;
    }
}

export async function fetchMergeRequestDetail(client: GlabClient, host: string, path: string, iid: number): Promise<MergeRequestDetail> {
    const base = `projects/${await client.projectRef(host, path)}/merge_requests/${iid}`;
    const [detail, approvals] = await Promise.all([
        client.api<Record<string, unknown>>(base, { host }),
        optional(client.api<Approvals>(`${base}/approvals`, { host })),
    ]);
    const row = toRow(detail);
    return {
        ...row,
        description: typeof detail.description === "string" ? detail.description : null,
        has_conflicts: Boolean(detail.has_conflicts),
        detailed_merge_status: typeof detail.detailed_merge_status === "string" ? detail.detailed_merge_status : undefined,
        merge_status: typeof detail.merge_status === "string" ? detail.merge_status : undefined,
        user_notes_count: typeof detail.user_notes_count === "number" ? detail.user_notes_count : 0,
        diff_refs: (detail.diff_refs ?? null) as MergeRequestDetail["diff_refs"],
        approvals,
        approvalRules: Boolean(approvals && typeof approvals.approvals_required === "number"),
    };
}

/** One changed file, with the unified diff text GitLab renders for it. */
export interface FileDiff {
    old_path: string;
    new_path: string;
    new_file: boolean;
    deleted_file: boolean;
    renamed_file: boolean;
    diff: string;
}

export async function fetchMergeRequestDiffs(client: GlabClient, host: string, path: string, iid: number): Promise<FileDiff[]> {
    const base = `projects/${await client.projectRef(host, path)}/merge_requests/${iid}`;
    // `/diffs` 是较新的端点：实测有实例直接 404。退回 `/changes`（老端点，内容是同一份 diff）。
    try {
        const body = await client.api<Array<Record<string, unknown>>>(`${base}/diffs`, { host, fields: { per_page: 100 } });
        if (Array.isArray(body) && body.length) return body.map(toFileDiff);
    } catch {
        // 继续用 /changes
    }
    try {
        const changes = await client.api<{ changes?: Array<Record<string, unknown>> }>(`${base}/changes`, { host });
        return Array.isArray(changes?.changes) ? changes.changes.map(toFileDiff) : [];
    } catch {
        return [];
    }
}

function toFileDiff(raw: Record<string, unknown>): FileDiff {
    return {
        old_path: String(raw.old_path ?? ""),
        new_path: String(raw.new_path ?? ""),
        new_file: Boolean(raw.new_file),
        deleted_file: Boolean(raw.deleted_file),
        renamed_file: Boolean(raw.renamed_file),
        diff: typeof raw.diff === "string" ? raw.diff : "",
    };
}

export interface DiscussionNote {
    id: number;
    body?: string;
    author?: { username?: string };
    created_at?: string;
    system?: boolean;
}

export async function fetchMergeRequestDiscussions(client: GlabClient, host: string, path: string, iid: number): Promise<DiscussionNote[]> {
    const discussions = await optional(
        client.api<Array<{ notes?: DiscussionNote[] }>>(`projects/${await client.projectRef(host, path)}/merge_requests/${iid}/discussions`, { host, fields: { per_page: 50 } }),
    );
    return Array.isArray(discussions) ? discussions.flatMap((discussion) => discussion.notes ?? []) : [];
}

/** Pipelines of a branch, newest first. */
export async function listPipelines(client: GlabClient, host: string, path: string, ref: string, limit = 5): Promise<Array<{ id: number; status: string; ref?: string; web_url?: string }>> {
    const body = await client.api<Array<Record<string, unknown>>>(`projects/${await client.projectRef(host, path)}/pipelines`, {
        host,
        fields: { ref, per_page: limit, order_by: "id", sort: "desc" },
    });
    if (!Array.isArray(body)) return [];
    return body.map((entry) => ({
        id: Number(entry.id ?? 0),
        status: String(entry.status ?? "unknown"),
        ref: typeof entry.ref === "string" ? entry.ref : undefined,
        web_url: typeof entry.web_url === "string" ? entry.web_url : undefined,
    }));
}

export interface PipelineJob {
    id: number;
    name: string;
    stage?: string;
    status: string;
    duration?: number | null;
    web_url?: string;
    failure_reason?: string | null;
}

export interface PipelineSnapshot {
    pipeline: { id: number; status: string; ref?: string; web_url?: string } | null;
    jobs: PipelineJob[];
    /** True while the pipeline can still change, which is the only time polling helps. */
    active: boolean;
}

const ACTIVE_STATUSES = new Set(["created", "waiting_for_resource", "preparing", "pending", "running", "scheduled"]);

export async function fetchPipeline(client: GlabClient, host: string, path: string, pipelineId: number): Promise<PipelineSnapshot> {
    const base = `projects/${await client.projectRef(host, path)}/pipelines/${pipelineId}`;
    const [pipeline, jobs] = await Promise.all([
        client.api<Record<string, unknown>>(base, { host }),
        client.api<Array<Record<string, unknown>>>(`${base}/jobs`, { host, fields: { per_page: 100 } }),
    ]);
    const status = String(pipeline.status ?? "unknown");
    return {
        pipeline: {
            id: Number(pipeline.id ?? pipelineId),
            status,
            ref: typeof pipeline.ref === "string" ? pipeline.ref : undefined,
            web_url: typeof pipeline.web_url === "string" ? pipeline.web_url : undefined,
        },
        jobs: Array.isArray(jobs)
            ? jobs.map((job) => ({
                  id: Number(job.id ?? 0),
                  name: String(job.name ?? ""),
                  stage: typeof job.stage === "string" ? job.stage : undefined,
                  status: String(job.status ?? "unknown"),
                  duration: typeof job.duration === "number" ? job.duration : null,
                  web_url: typeof job.web_url === "string" ? job.web_url : undefined,
                  failure_reason: typeof job.failure_reason === "string" ? job.failure_reason : null,
              }))
            : [],
        active: ACTIVE_STATUSES.has(status),
    };
}

/**
 * The tail of a job's log.
 *
 * `trace` answers with plain text, not JSON; a long log is mostly noise before the failure, and
 * the tail is the part worth showing.
 */
export async function fetchJobTrace(client: GlabClient, host: string, path: string, jobId: number, lines = 80): Promise<string> {
    const text = await client.raw(`projects/${await client.projectRef(host, path)}/jobs/${jobId}/trace`, { host });
    const all = text.split(/\r?\n/);
    return all.slice(Math.max(0, all.length - lines)).join("\n").trim();
}

export interface ProjectFacts {
    id: number;
    name: string;
    description?: string | null;
    path_with_namespace: string;
    web_url: string;
    default_branch?: string | null;
    star_count?: number;
    forks_count?: number;
    open_issues_count?: number;
    last_activity_at?: string;
    /** 主语言；GitLab 用 `null` 表示没识别出来。 */
    language?: string | null;
    /** 许可证是对象形态（`{ key, name, nickname }`），也可能没有。 */
    license?: { key?: string; name?: string; nickname?: string } | null;
    /** `?statistics=true` 才有：提交数、仓库大小。 */
    statistics?: { commit_count?: number; repository_size?: number } | null;
}

export async function fetchProject(client: GlabClient, host: string, path: string): Promise<ProjectFacts> {
    // `statistics` 要显式要，否则提交数永远缺席。
    return client.api<ProjectFacts>(`projects/${await client.projectRef(host, path)}`, { host, fields: { statistics: "true" } });
}

/** How many merge requests of each state a project has, from `X-Total` on a one-item request. */
export async function fetchMergeRequestCounts(client: GlabClient, host: string, path: string): Promise<{ opened: number; merged: number; closed: number }> {
    const base = `projects/${await client.projectRef(host, path)}/merge_requests`;
    const count = async (state: string): Promise<number> => {
        const { body, headers } = await client.apiWithHeaders<unknown[]>(base, { host, fields: { state, per_page: 1 } });
        return headerNumber(headers, "x-total") ?? (Array.isArray(body) ? body.length : 0);
    };
    const [opened, merged, closed] = await Promise.all([count("opened"), count("merged"), count("closed")]);
    return { opened, merged, closed };
}
