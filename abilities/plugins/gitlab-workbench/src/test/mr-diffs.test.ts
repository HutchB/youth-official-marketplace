import { describe, expect, it } from "vitest";
import { GlabClient } from "../domain/glab-client";
import { fetchMergeRequestDiffs } from "../domain/merge-requests";
import { createFakeGlab } from "./fake-glab";

describe("merge request diffs", () => {
    it("falls back to /changes when the instance has no /diffs endpoint", async () => {
        const fake = createFakeGlab();
        // 老实例：`/diffs` 404，`/changes` 还在。
        fake.projects["gitlab.com:group/proj"] = {
            todos: [],
            mergeRequests: [],
            changesOnly: [{ old_path: "a.py", new_path: "a.py", diff: "@@ -1 +1 @@\n-1\n+2" }],
        };
        const client = new GlabClient(fake.run);

        const files = await fetchMergeRequestDiffs(client, "gitlab.com", "group/proj", 9);
        expect(files).toHaveLength(1);
        expect(files[0]!.new_path).toBe("a.py");
        expect(fake.calls.some((call) => call.args.some((arg) => String(arg).endsWith("/changes")))).toBe(true);
    });

    it("prefers /diffs when it answers", async () => {
        const fake = createFakeGlab();
        fake.projects["gitlab.com:group/proj"] = {
            todos: [],
            mergeRequests: [],
            diffs: [{ old_path: "b.ts", new_path: "b.ts", diff: "@@ -1 +1 @@\n-x\n+y" }],
        };
        const client = new GlabClient(fake.run);
        const files = await fetchMergeRequestDiffs(client, "gitlab.com", "group/proj", 9);
        expect(files[0]!.new_path).toBe("b.ts");
    });
});
