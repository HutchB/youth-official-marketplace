import type { GlabClient } from "./glab-client";
import { headerNumber } from "./glab-client";

export type GlobalKind = "mr" | "issue";
export type GlobalState = "opened" | "merged" | "closed" | "all";

export interface GlobalRow {
    iid: number;
    title: string;
    state: string;
    /** `group/sub/project` — 从 `references.full` 或 `web_url` 里取。 */
    project: string;
    web_url?: string;
    updated_at?: string;
    author?: string;
    pipeline?: { id: number; status: string } | null;
    labels?: string[];
}

export interface GlobalPage {
    items: GlobalRow[];
    total: number | null;
}

/**
 * 跨项目列表。
 *
 * GitHub 插件的「看板」按仓库分组列出所有待你处理的 PR/Issue；GitLab 有对应的**实例级**端点
 * （`/merge_requests`、`/issues` 不带 project 前缀），一次就能拿到所有项目里与我相关的条目。
 */
export async function listGlobal(
    client: GlabClient,
    host: string,
    kind: GlobalKind,
    options: { scope?: "assigned_to_me" | "created_by_me" | "all"; state?: GlobalState; search?: string; perPage?: number; page?: number } = {},
): Promise<GlobalPage> {
    const perPage = options.perPage ?? 30;
    const page = options.page ?? 1;
    const endpoint = kind === "mr" ? "merge_requests" : "issues";
    const state = kind === "issue" && options.state === "merged" ? "closed" : (options.state ?? "opened");
    const { body, headers } = await client.apiWithHeaders<Array<Record<string, unknown>>>(endpoint, {
        host,
        fields: {
            scope: options.scope ?? "assigned_to_me",
            state,
            search: options.search?.trim() || undefined,
            order_by: "updated_at",
            sort: "desc",
            per_page: perPage,
            page,
        },
    });
    const items = (Array.isArray(body) ? body : []).map((raw) => toGlobalRow(raw)).filter((row): row is GlobalRow => row !== null);
    return { items, total: headerNumber(headers, "x-total") };
}

function toGlobalRow(raw: Record<string, unknown>): GlobalRow | null {
    const iid = typeof raw.iid === "number" ? raw.iid : null;
    if (iid === null) return null;
    const references = raw.references as { full?: string } | undefined;
    const webUrl = typeof raw.web_url === "string" ? raw.web_url : undefined;
    const project = projectPathOf(references?.full, webUrl);
    if (!project) return null;
    const pipeline = (raw.head_pipeline ?? null) as { id?: number; status?: string } | null;
    return {
        iid,
        title: typeof raw.title === "string" ? raw.title : "",
        state: typeof raw.state === "string" ? raw.state : "opened",
        project,
        web_url: webUrl,
        updated_at: typeof raw.updated_at === "string" ? raw.updated_at : undefined,
        author: (raw.author as { username?: string } | undefined)?.username,
        pipeline: pipeline && typeof pipeline.id === "number" && typeof pipeline.status === "string" ? { id: pipeline.id, status: pipeline.status } : null,
        labels: Array.isArray(raw.labels) ? (raw.labels as unknown[]).filter((entry): entry is string => typeof entry === "string") : undefined,
    };
}

/** `group/proj!9` 取 `group/proj`；没有 references 就从 web_url 里剥。 */
function projectPathOf(reference: string | undefined, webUrl: string | undefined): string | null {
    if (reference) {
        const cut = reference.lastIndexOf("!");
        if (cut > 0) return reference.slice(0, cut);
        const hash = reference.lastIndexOf("#");
        if (hash > 0) return reference.slice(0, hash);
    }
    if (!webUrl) return null;
    const match = /^https?:\/\/[^/]+\/(.+?)\/-\//.exec(webUrl);
    return match ? match[1]! : null;
}
