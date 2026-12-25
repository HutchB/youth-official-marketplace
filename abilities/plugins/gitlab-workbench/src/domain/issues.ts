import type { GlabClient } from "./glab-client";
import { headerNumber } from "./glab-client";
import type { GitlabUser } from "./gitlab-types";

/** Issues, and the one scope that matters most on a workbench: what is assigned to me. */

export interface IssueRow {
    iid: number;
    title: string;
    state: "opened" | "closed";
    web_url?: string;
    updated_at?: string;
    labels: string[];
    author?: GitlabUser;
    assignees: GitlabUser[];
    user_notes_count?: number;
    references?: { full?: string; short?: string };
}

export interface IssueList {
    items: IssueRow[];
    /** Exact match count from `X-Total`. */
    total: number | null;
    hasMore: boolean;
    page: number;
}

function toIssue(raw: Record<string, unknown>): IssueRow {
    const assignees = Array.isArray(raw.assignees) ? (raw.assignees as GitlabUser[]) : [];
    return {
        iid: Number(raw.iid ?? 0),
        title: String(raw.title ?? ""),
        state: raw.state === "closed" ? "closed" : "opened",
        web_url: typeof raw.web_url === "string" ? raw.web_url : undefined,
        updated_at: typeof raw.updated_at === "string" ? raw.updated_at : undefined,
        labels: Array.isArray(raw.labels) ? (raw.labels as string[]).filter((label): label is string => typeof label === "string") : [],
        author: (raw.author ?? undefined) as IssueRow["author"],
        assignees,
        user_notes_count: typeof raw.user_notes_count === "number" ? raw.user_notes_count : 0,
        references: (raw.references ?? undefined) as IssueRow["references"],
    };
}

export async function listIssues(
    client: GlabClient,
    host: string,
    path: string,
    options: {
        scope?: "assigned_to_me" | "created_by_me" | "all";
        state?: "opened" | "closed" | "all";
        search?: string;
        page?: number;
        perPage?: number;
        labels?: string;
        assigneeUsername?: string;
        /** `None` = 没人负责。 */
        assigneeId?: string;
        authorUsername?: string;
        orderBy?: "created_at" | "updated_at";
        sort?: "asc" | "desc";
    } = {},
): Promise<IssueList> {
    const perPage = options.perPage ?? 25;
    const page = options.page ?? 1;
    const { body, headers } = await client.apiWithHeaders<Record<string, unknown>[]>(`projects/${await client.projectRef(host, path)}/issues`, {
        host,
        fields: {
            state: options.state ?? "opened",
            scope: options.scope ?? "all",
            search: options.search || undefined,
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
    const items = Array.isArray(body) ? body.map(toIssue) : [];
    const next = headerNumber(headers, "x-next-page");
    return { items, total: headerNumber(headers, "x-total"), hasMore: next !== null && next > page, page };
}

/** How many issues are open in the project, and how many of those are assigned to me. */
export async function fetchIssueCounts(client: GlabClient, host: string, path: string): Promise<{ opened: number; assignedToMe: number }> {
    const base = `projects/${await client.projectRef(host, path)}/issues`;
    const count = async (fields: Record<string, string>): Promise<number> => {
        const { body, headers } = await client.apiWithHeaders<unknown[]>(base, { host, fields: { ...fields, per_page: 1 } });
        return headerNumber(headers, "x-total") ?? (Array.isArray(body) ? body.length : 0);
    };
    const [opened, assignedToMe] = await Promise.all([count({ state: "opened" }), count({ state: "opened", scope: "assigned_to_me" })]);
    return { opened, assignedToMe };
}

/** Notes on an issue, oldest first — the order they were written in. */
/** One issue with its description and the discussion around it. */
export async function fetchIssue(
    client: GlabClient,
    host: string,
    path: string,
    iid: number,
): Promise<{
    description?: string | null;
    webUrl?: string;
    state?: string;
    labels?: string[];
    notesCount?: number;
    notes: Array<{ id: number; body?: string; author?: { username?: string }; created_at?: string; system?: boolean }>;
}> {
    const project = await client.projectRef(host, path);
    const [issue, notes] = await Promise.all([
        client.api<Record<string, unknown>>(`projects/${project}/issues/${iid}`, { host }).catch(() => null),
        fetchIssueNotes(client, host, path, iid).catch(() => []),
    ]);
    return {
        description: issue && typeof issue.description === "string" ? issue.description : null,
        webUrl: issue && typeof issue.web_url === "string" ? issue.web_url : undefined,
        state: issue && typeof issue.state === "string" ? issue.state : undefined,
        labels: issue && Array.isArray(issue.labels) ? (issue.labels as unknown[]).filter((entry): entry is string => typeof entry === "string") : undefined,
        notesCount: issue && typeof issue.user_notes_count === "number" ? issue.user_notes_count : undefined,
        notes: Array.isArray(notes) ? notes.filter((note) => !note.system) : [],
    };
}

export async function fetchIssueNotes(client: GlabClient, host: string, path: string, iid: number): Promise<Array<{ id: number; body?: string; author?: { username?: string }; created_at?: string; system?: boolean }>> {
    const notes = await client
        .api<Array<{ id: number; body?: string; author?: { username?: string }; created_at?: string; system?: boolean }>>(`projects/${await client.projectRef(host, path)}/issues/${iid}/notes`, {
            host,
            fields: { per_page: 100, sort: "asc", order_by: "created_at" },
        })
        .catch(() => []);
    return Array.isArray(notes) ? notes : [];
}
