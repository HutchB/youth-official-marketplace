import type { GlabClient } from "./glab-client";
import { headerNumber } from "./glab-client";
import { rewriteWebUrl } from "./web-links";

/** Commits of a ref. */
export interface CommitRow {
    id: string;
    shortId: string;
    title: string;
    message?: string;
    authorName?: string;
    authoredAt?: string;
    webUrl?: string;
}

export async function listCommits(
    client: GlabClient,
    host: string,
    path: string,
    options: { ref?: string; page?: number; perPage?: number } = {},
): Promise<{ items: CommitRow[]; total: number | null; hasMore: boolean; page: number }> {
    const perPage = options.perPage ?? 30;
    const page = options.page ?? 1;
    const { body, headers } = await client.apiWithHeaders<Array<Record<string, unknown>>>(`projects/${await client.projectRef(host, path)}/repository/commits`, {
        host,
        fields: { ref_name: options.ref || undefined, per_page: perPage, page },
    });
    const items = Array.isArray(body)
        ? body.map((entry) => ({
              id: String(entry.id ?? ""),
              shortId: String(entry.short_id ?? ""),
              title: String(entry.title ?? ""),
              message: typeof entry.message === "string" ? entry.message : undefined,
              authorName: typeof entry.author_name === "string" ? entry.author_name : undefined,
              authoredAt: typeof entry.authored_date === "string" ? entry.authored_date : typeof entry.created_at === "string" ? entry.created_at : undefined,
              webUrl: rewriteWebUrl(typeof entry.web_url === "string" ? entry.web_url : undefined, host),
          }))
        : [];
    const next = headerNumber(headers, "x-next-page");
    return { items, total: headerNumber(headers, "x-total"), hasMore: next !== null && next > page, page };
}

/** One commit with the files it touched. */
export interface CommitDetail {
    id: string;
    title: string;
    message?: string;
    authorName?: string;
    authoredAt?: string;
    parentIds: string[];
    stats?: { additions?: number; deletions?: number; total?: number };
    files: Array<{ newPath: string; oldPath: string; newFile: boolean; deletedFile: boolean; renamedFile: boolean; diff: string }>;
}

export async function fetchCommit(client: GlabClient, host: string, path: string, sha: string): Promise<CommitDetail> {
    const ref = await client.projectRef(host, path);
    // 提交自身不带 diff：`/repository/commits/:sha` 只回 message 与 stats，文件要另取 `/diff`
    // （实测这个实例上 `files` 恒为空，界面上就成了「点开什么都没变」）。
    const [raw, diff] = await Promise.all([
        client.api<Record<string, unknown>>(`projects/${ref}/repository/commits/${sha}`, { host }),
        client.api<Array<Record<string, unknown>>>(`projects/${ref}/repository/commits/${sha}/diff`, { host, fields: { per_page: 100 } }).catch(() => []),
    ]);
    const files = Array.isArray(diff) ? diff : Array.isArray(raw.files) ? (raw.files as Array<Record<string, unknown>>) : [];
    const parents = Array.isArray(raw.parent_ids) ? (raw.parent_ids as string[]) : [];
    return {
        id: String(raw.id ?? sha),
        title: String(raw.title ?? ""),
        message: typeof raw.message === "string" ? raw.message : undefined,
        authorName: typeof raw.author_name === "string" ? raw.author_name : undefined,
        authoredAt: typeof raw.authored_date === "string" ? raw.authored_date : undefined,
        parentIds: parents,
        stats: (raw.stats ?? undefined) as CommitDetail["stats"],
        files: files.map((file) => ({
            newPath: String(file.new_path ?? ""),
            oldPath: String(file.old_path ?? ""),
            newFile: Boolean(file.new_file),
            deletedFile: Boolean(file.deleted_file),
            renamedFile: Boolean(file.renamed_file),
            diff: typeof file.diff === "string" ? file.diff : "",
        })),
    };
}

export interface MemberRow {
    id: number;
    username: string;
    name?: string;
    avatarUrl?: string | null;
    accessLevel?: number;
    state?: string;
    email?: string;
    createdAt?: string;
    expiresAt?: string | null;
    lastActivityOn?: string;
    /** Profile page on the instance the user configured (not whatever the API reports). */
    profileUrl: string;
}

/** Human name for GitLab access levels (30 = developer, 40 = maintainer, 50 = owner). */
export function accessLabel(level: number | undefined, locale: string): string {
    const table: Record<number, [string, string]> = {
        5: ["Minimal access", "最小权限"],
        10: ["Guest", "访客"],
        20: ["Reporter", "报告者"],
        30: ["Developer", "开发者"],
        40: ["Maintainer", "维护者"],
        50: ["Owner", "所有者"],
    };
    const entry = level === undefined ? undefined : table[level];
    if (!entry) return "—";
    return locale === "zh" ? entry[1] : entry[0];
}

export async function listMembers(
    client: GlabClient,
    host: string,
    path: string,
    options: { page?: number; perPage?: number; query?: string } = {},
): Promise<{ items: MemberRow[]; hasMore: boolean; page: number }> {
    const perPage = options.perPage ?? 50;
    const page = options.page ?? 1;
    const { body, headers } = await client.apiWithHeaders<Array<Record<string, unknown>>>(`projects/${await client.projectRef(host, path)}/members/all`, {
        host,
        fields: { per_page: perPage, page, query: options.query || undefined },
    });
    const items = Array.isArray(body)
        ? body.map((entry) => ({
              id: Number(entry.id ?? 0),
              username: String(entry.username ?? ""),
              name: typeof entry.name === "string" ? entry.name : undefined,
              avatarUrl: rewriteWebUrl(typeof entry.avatar_url === "string" ? entry.avatar_url : null, host) ?? null,
              accessLevel: typeof entry.access_level === "number" ? entry.access_level : undefined,
              state: typeof entry.state === "string" ? entry.state : undefined,
              email: typeof entry.email === "string" ? entry.email : undefined,
              createdAt: typeof entry.created_at === "string" ? entry.created_at : undefined,
              expiresAt: typeof entry.expires_at === "string" ? entry.expires_at : null,
              lastActivityOn: typeof entry.last_activity_on === "string" ? entry.last_activity_on : undefined,
              profileUrl: rewriteWebUrl(typeof entry.web_url === "string" ? entry.web_url : null, host) ?? `${webBaseOf(host)}/${encodeURIComponent(String(entry.username ?? ""))}`,
          }))
        : [];
    const next = headerNumber(headers, "x-next-page");
    return { items, hasMore: next !== null && next > page, page };
}

function webBaseOf(host: string): string {
    return `https://${host.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`;
}

export interface ProjectTotals {
    members: number | null;
    milestones: number | null;
    commits: number | null;
}

/**
 * 侧栏统计卡需要的几个总数。
 *
 * 每个都用 `per_page=1` 读 `X-Total`；实例不发这个头时保持 `null`（界面显示「—」），
 * 不要用「这一页有几条」冒充总数。
 */
export async function fetchProjectTotals(client: GlabClient, host: string, path: string, ref?: string): Promise<ProjectTotals> {
    const project = await client.projectRef(host, path);
    const count = async (endpoint: string, fields: Record<string, string | number | undefined> = {}): Promise<number | null> => {
        try {
            const { headers } = await client.apiWithHeaders<unknown[]>(`projects/${project}/${endpoint}`, { host, fields: { per_page: 1, ...fields } });
            return headerNumber(headers, "x-total");
        } catch {
            return null;
        }
    };
    const [members, milestones, commits] = await Promise.all([
        count("members/all"),
        count("milestones", { state: "active" }),
        count("repository/commits", ref ? { ref_name: ref } : {}),
    ]);
    return { members, milestones, commits };
}

export interface MilestoneRow {
    id: number;
    iid: number;
    title: string;
    state: string;
    dueDate?: string | null;
    startDate?: string | null;
    webUrl?: string;
    description?: string;
}

export async function listMilestones(
    client: GlabClient,
    host: string,
    path: string,
    options: { state?: "active" | "closed" | "all"; page?: number } = {},
): Promise<{ items: MilestoneRow[]; page: number }> {
    const page = options.page ?? 1;
    const body = await client.api<Array<Record<string, unknown>>>(`projects/${await client.projectRef(host, path)}/milestones`, {
        host,
        fields: { state: options.state ?? "active", per_page: 30, page },
    });
    const items = Array.isArray(body)
        ? body.map((entry) => ({
              id: Number(entry.id ?? 0),
              iid: Number(entry.iid ?? 0),
              title: String(entry.title ?? ""),
              state: String(entry.state ?? "active"),
              dueDate: typeof entry.due_date === "string" ? entry.due_date : null,
              startDate: typeof entry.start_date === "string" ? entry.start_date : null,
              webUrl: typeof entry.web_url === "string" ? entry.web_url : undefined,
              description: typeof entry.description === "string" ? entry.description : undefined,
          }))
        : [];
    return { items, page };
}
