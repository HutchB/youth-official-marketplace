import { describe, expect, it } from "vitest";
import { GlabClient } from "../domain/glab-client";
import { fetchCommit } from "../domain/project-extras";
import { createFakeGlab } from "./fake-glab";

describe("commit detail", () => {
    it("reads the changed files from the diff endpoint", async () => {
        const fake = createFakeGlab();
        fake.projects["gitlab.com:group/proj"] = {
            todos: [],
            mergeRequests: [],
            commitDetail: { id: "abc123", title: "fix: one thing", message: "fix: one thing\n\nbody", parent_ids: ["p1"], stats: { additions: 3, deletions: 1 } },
            commitDiff: [{ new_path: "src/a.ts", old_path: "src/a.ts", diff: "@@ -1 +1 @@" }],
        };
        const client = new GlabClient(fake.run);

        const detail = await fetchCommit(client, "gitlab.com", "group/proj", "abc123");
        expect(detail.message).toContain("one thing");
        expect(detail.files).toHaveLength(1);
        expect(detail.files[0]!.newPath).toBe("src/a.ts");
        // 提交详情本身不带 diff：不额外打 `/diff` 时文件永远是空的。
        expect(fake.calls.some((call) => call.args.some((arg) => String(arg).endsWith("/commits/abc123/diff")))).toBe(true);
    });
});
