import { describe, expect, it, vi } from "vitest";
import { fetchBranchStatus, parseStatusV2, suggestForBranch } from "../domain/local-branch";
import { GlabClient } from "../domain/glab-client";
import { branchStepPrompt } from "../domain/handoff-prompts";

const STATUS = `# branch.oid abc123
# branch.head feature/offline
# branch.upstream origin/feature/offline
# branch.ab +2 -1
1 .M N... 100644 100644 100644 a b src/a.ts
? notes.md
`;

describe("branch status", () => {
    it("reads the branch, its upstream, the divergence and the changed files", () => {
        expect(parseStatusV2(STATUS)).toEqual({
            name: "feature/offline",
            upstream: "origin/feature/offline",
            ahead: 2,
            behind: 1,
            changed: 2,
        });
    });

    it("refuses to invent a branch for a detached HEAD", () => {
        expect(parseStatusV2("# branch.head (detached)\n")).toBeNull();
    });

    it("asks git for the status and the last commit in one go", async () => {
        const run = vi.fn(async (_file: string, args: string[]) => {
            if (args[0] === "status") return { stdout: STATUS, stderr: "", exitCode: 0 };
            if (args[0] === "log") return { stdout: "Add offline mode\x1f2026-12-01T10:00:00Z", stderr: "", exitCode: 0 };
            return { stdout: "", stderr: "", exitCode: 1 };
        });
        const client = new GlabClient(run as never);
        const status = await fetchBranchStatus(client, "/code/proj");
        expect(status?.lastCommit).toEqual({ subject: "Add offline mode", at: "2026-12-01T10:00:00Z" });
        expect(run.mock.calls.map((call) => call[1][0])).toEqual(["status", "log"]);
    });
});

describe("next step on a branch", () => {
    const base = { name: "feature/x", upstream: "origin/feature/x", ahead: 0, behind: 0, changed: 0, lastCommit: null };

    it("prefers committing uncommitted work", () => {
        expect(suggestForBranch({ ...base, changed: 3 }, "main")).toBe("commit-and-mr");
    });

    it("pulls before anything else when behind", () => {
        expect(suggestForBranch({ ...base, behind: 2 }, "main")).toBe("pull");
    });

    it("pushes a branch with no upstream, and opens a merge request once it has one", () => {
        expect(suggestForBranch({ ...base, upstream: null }, "main")).toBe("push-and-mr");
        expect(suggestForBranch({ ...base, ahead: 1 }, "main")).toBe("create-mr");
    });

    it("does nothing on a clean default branch", () => {
        expect(suggestForBranch({ ...base, name: "main" }, "main")).toBe("clean");
    });

    it("writes a prompt that names the project, the branch and the guard rails", () => {
        const prompt = branchStepPrompt({
            step: "commit-and-mr",
            target: { host: "gitlab.com", path: "group/proj" },
            branch: "feature/x",
            defaultBranch: "main",
            changed: 3,
            ahead: 0,
            behind: 0,
        });
        expect(prompt).toContain("feature/x");
        expect(prompt).toContain("group/proj");
        expect(prompt).toContain("先给我看一遍要执行的动作");
    });
});

describe("CRLF status output", () => {
    it("does not count the trailing carriage return as a changed file", () => {
        // Windows 的 `git status --porcelain=v2` 输出是 CRLF；按 "\n" 切会留下结尾的 "\r"，
        // 于是干净的工作区也永远显示「1 个未提交」。
        const output = ["# branch.oid abc", "# branch.head main", "# branch.upstream origin/main", "# branch.ab +0 -0", ""].join("\r\n");
        expect(parseStatusV2(output)?.changed).toBe(0);
    });

    it("still counts real changes with CRLF line endings", () => {
        const output = ["# branch.head main", "1 .M N... 100644 100644 100644 aaa bbb src/a.ts", "? notes.txt", ""].join("\r\n");
        expect(parseStatusV2(output)?.changed).toBe(2);
    });
});
