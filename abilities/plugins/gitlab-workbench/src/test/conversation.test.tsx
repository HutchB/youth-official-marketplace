import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../locales/en.json";
import { parseUnifiedDiff, diffStat } from "../domain/unified-diff";
import { splitHeaders } from "../domain/glab-client";
import { InboxToolCall } from "../features/conversation/components/inbox-tool-call";
import type { WorkbenchDeps } from "../shared/state/workbench-deps";

vi.mock("@vetta-org/plugin-sdk", () => ({
    useTranslation: () => ({
        locale: "en",
        t: (key: string, params?: Record<string, string | number>) => {
            const text = (en as Record<string, string>)[key];
            if (text === undefined) throw new Error(`Missing locale key: ${key}`);
            return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(params?.[name] ?? ""));
        },
    }),
}));

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

const DIFF = `@@ -1,4 +1,5 @@
 import { start } from "./server";
-const port = 3000;
+const port = Number(process.env.PORT ?? 3000);
+const host = process.env.HOST ?? "127.0.0.1";
 start({ port });
 export default start;`;

const deps = {
    openWorkbench: vi.fn(),
    openProject: vi.fn(),
    openExternal: vi.fn(),
} as unknown as WorkbenchDeps;

const toolCall = (overrides: Record<string, unknown> = {}) => ({
    toolCallId: "call-1",
    toolName: "gitlab_inbox",
    args: {},
    status: "success" as const,
    ...overrides,
});

describe("unified diff", () => {
    it("numbers both sides and marks added and removed lines", () => {
        const hunks = parseUnifiedDiff(DIFF);
        expect(hunks).toHaveLength(1);
        const added = hunks[0]!.lines.filter((line) => line.kind === "add");
        const removed = hunks[0]!.lines.filter((line) => line.kind === "remove");
        expect(added.map((line) => line.newNumber)).toEqual([2, 3]);
        expect(removed.map((line) => line.oldNumber)).toEqual([2]);
        expect(diffStat(hunks)).toEqual({ added: 2, removed: 1 });
    });

    it("treats a removed line starting with -- as content, not a new file header", () => {
        const hunks = parseUnifiedDiff("@@ -1,2 +1,1 @@\n--- a comment\n keep");
        expect(hunks[0]!.lines[0]).toMatchObject({ kind: "remove", text: "-- a comment" });
    });

    it("returns nothing for a diff the API omitted", () => {
        expect(parseUnifiedDiff("")).toEqual([]);
    });
});

describe("inbox tool call in the conversation", () => {
    const payload = {
        ok: true,
        total: 2,
        items: [
            { ref: "group/proj!12", title: "Add offline mode", waitingFor: "review", action: "review_requested", host: "gitlab.com", project: "group/proj", url: "https://gitlab.com/group/proj/-/merge_requests/12", reminders: 1 },
            { ref: "group/proj!9", title: "Retry flaky spec", waitingFor: "failed", action: "build_failed", host: "gitlab.com", project: "group/proj", url: "https://gitlab.com/group/proj/-/merge_requests/9", reminders: 2 },
        ],
        failures: [],
    };

    it("renders the answer as a clickable list, not raw JSON", () => {
        render(<InboxToolCall toolCall={toolCall({ result: JSON.stringify(payload) })} deps={deps} />);
        expect(screen.getByLabelText(en["conversation.title"])).toBeTruthy();
        expect(screen.getByText("Add offline mode")).toBeTruthy();
        expect(screen.getByText("group/proj!9 · ×2")).toBeTruthy();
        expect(screen.getByText(en["conversation.count"].replace("{{count}}", "2"))).toBeTruthy();
    });

    it("opens the project in the workbench when a row is clicked", async () => {
        render(<InboxToolCall toolCall={toolCall({ result: JSON.stringify(payload) })} deps={deps} />);
        await userEvent.click(screen.getByText("Add offline mode"));
        expect(deps.openProject).toHaveBeenCalledWith({ host: "gitlab.com", path: "group/proj" });
    });

    it("keeps the external link separate from the row action", async () => {
        render(<InboxToolCall toolCall={toolCall({ result: JSON.stringify(payload) })} deps={deps} />);
        const links = screen.getAllByLabelText(en["common.openInGitlab"]);
        await userEvent.click(links[0]!);
        expect(deps.openExternal).toHaveBeenCalledWith("https://gitlab.com/group/proj/-/merge_requests/12");
        expect(deps.openProject).not.toHaveBeenCalled();
    });

    it("shows a progress line while the tool runs", () => {
        render(<InboxToolCall toolCall={toolCall({ status: "pending", result: undefined })} deps={deps} />);
        expect(screen.getByText(en["conversation.reading"])).toBeTruthy();
    });

    it("explains a failure with its reason", () => {
        const { container } = render(
            <InboxToolCall
                toolCall={toolCall({ status: "error", result: JSON.stringify({ ok: false, error: "The GitLab CLI (glab) is not installed." }) })}
                deps={deps}
            />,
        );
        expect(container.textContent).toContain("glab");
    });

    it("says nothing is waiting, and which instance did not answer", () => {
        render(<InboxToolCall toolCall={toolCall({ result: JSON.stringify({ ok: true, total: 0, items: [], failures: [{ host: "gitlab.example.com", message: "403" }] }) })} deps={deps} />);
        expect(screen.getByText(en["conversation.empty"])).toBeTruthy();
        expect(screen.getByText(/gitlab\.example\.com/)).toBeTruthy();
    });
});

describe("response headers", () => {
    it("splits status and headers from the JSON body", () => {
        const raw = "HTTP/1.1 200 OK\r\nx-total: 42\r\nx-next-page: 2\r\n\r\n[{\"iid\":1}]";
        const { headers, body } = splitHeaders(raw);
        expect(headers["x-total"]).toBe("42");
        expect(headers["x-next-page"]).toBe("2");
        expect(JSON.parse(body)).toEqual([{ iid: 1 }]);
    });

    it("passes a plain body through when there are no headers", () => {
        expect(splitHeaders('[{"iid":1}]')).toEqual({ headers: {}, body: '[{"iid":1}]' });
    });
});
