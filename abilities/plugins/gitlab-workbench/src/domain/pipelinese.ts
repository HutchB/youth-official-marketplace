import type { GlabClient } from "./glab-client";
import { headerNumber } from "./glab-client";

/** Project-level pipeline list: what ran, on which ref, and how it ended. */
export interface ProjectPipeline {
    id: number;
    status: string;
    ref?: string;
    sha?: string;
    source?: string;
    web_url?: string;
    created_at?: string;
    updated_at?: string;
}

export interface PipelinePage {
    items: ProjectPipeline[];
    total: number | null;
    hasMore: boolean;
    page: number;
}

function toPipeline(raw: Record<string, unknown>): ProjectPipeline {
    return {
        id: Number(raw.id ?? 0),
        status: String(raw.status ?? "unknown"),
        ref: typeof raw.ref === "string" ? raw.ref : undefined,
        sha: typeof raw.sha === "string" ? raw.sha : undefined,
        source: typeof raw.source === "string" ? raw.source : undefined,
        web_url: typeof raw.web_url === "string" ? raw.web_url : undefined,
        created_at: typeof raw.created_at === "string" ? raw.created_at : undefined,
        updated_at: typeof raw.updated_at === "string" ? raw.updated_at : undefined,
    };
}

export async function listProjectPipelines(
    client: GlabClient,
    host: string,
    path: string,
    options: { ref?: string; status?: string; page?: number; perPage?: number } = {},
): Promise<PipelinePage> {
    const perPage = options.perPage ?? 25;
    const page = options.page ?? 1;
    const { body, headers } = await client.apiWithHeaders<Record<string, unknown>[]>(`projects/${await client.projectRef(host, path)}/pipelines`, {
        host,
        fields: { ref: options.ref || undefined, status: options.status || undefined, per_page: perPage, page, order_by: "id", sort: "desc" },
    });
    const items = Array.isArray(body) ? body.map(toPipeline) : [];
    const next = headerNumber(headers, "x-next-page");
    return { items, total: headerNumber(headers, "x-total"), hasMore: next !== null && next > page, page };
}
