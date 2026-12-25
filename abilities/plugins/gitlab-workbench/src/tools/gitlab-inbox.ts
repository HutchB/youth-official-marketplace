import type { PluginAgentToolRegistration } from "@vetta-org/plugin-sdk";
import type { InboxItem } from "../domain/inbox";
import type { WorkbenchStore } from "../domain/workbench-store";

const DESCRIPTION = `List the merge requests and issues waiting on the user across their GitLab instances, most urgent first.

Reads the user's own GitLab to-do list through the glab CLI; the plugin stores no credential. Use it when asked "what needs me on GitLab", for a morning digest, or before suggesting what to work on. Returns a compact list: project!iid, title, why it is waiting, and the web address.`;

interface InboxInput {
    /** How many items to return; defaults to 20. */
    limit?: number;
}

/** `group/project!12` for merge requests, `group/project#12` for issues. */
function refOf(item: InboxItem): string {
    if (item.iid === null) return item.project;
    return `${item.project}${item.kind === "mr" ? "!" : "#"}${item.iid}`;
}

export function gitlabInboxTool(store: WorkbenchStore): PluginAgentToolRegistration<InboxInput> {
    return {
        id: "gitlab-inbox",
        name: "gitlab_inbox",
        label: "%tool.inbox.label%",
        description: DESCRIPTION,
        parameters: {
            type: "object",
            properties: {
                limit: { type: "number", description: "How many items to return. Defaults to 20." },
            },
            additionalProperties: false,
        },
        scope_use: ["conversation", "project"],
        timeoutMs: 30_000,
        handler: async ({ trigger }) => {
            const requested = Number(trigger.input?.limit ?? 20);
            const limit = Number.isFinite(requested) ? Math.max(1, Math.min(80, requested)) : 20;
            await store.load();
            await store.refresh();
            const state = store.getState();
            const snapshot = state.snapshot;
            if (!snapshot) {
                const connection = state.connection;
                return {
                    ok: false,
                    retryable: true,
                    error:
                        connection.kind === "not-installed"
                            ? "The GitLab CLI (glab) is not installed."
                            : connection.kind === "not-authenticated"
                                ? "The GitLab CLI is not logged in for the configured instances."
                                : connection.kind === "command-disabled"
                                    ? "Running glab is turned off for this plugin."
                                    : connection.kind === "error"
                                        ? connection.message
                                        : "GitLab has not answered yet.",
                };
            }
            return {
                ok: true,
                fetchedAt: new Date(snapshot.fetchedAt).toISOString(),
                total: snapshot.items.length,
                items: snapshot.items.slice(0, limit).map((item) => ({
                    ref: refOf(item),
                    title: item.title,
                    waitingFor: item.group,
                    action: item.action,
                    host: item.host,
                    project: item.project,
                    url: item.url,
                    reminders: item.reminders,
                })),
                failures: snapshot.failures.map((failure) => ({ host: failure.host, message: failure.message })),
            };
        },
    };
}
