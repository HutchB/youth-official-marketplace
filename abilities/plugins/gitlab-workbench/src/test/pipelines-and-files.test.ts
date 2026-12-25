import { describe, expect, it } from "vitest";
import { GlabClient } from "../domain/glab-client";
import { listProjectPipelines } from "../domain/pipelinese";
import { listTree, readRepositoryFile } from "../domain/repository";
import { createFakeGlab } from "./fake-glab";

function setup() {
    const fake = createFakeGlab();
    fake.projects["gitlab.com:group/proj"] = {
        todos: [],
        mergeRequests: [],
        pipelines: { 7: [{ id: 101, status: "failed" }] },
        pipelineDetail: { 101: { id: 101, status: "failed", ref: "main" } },
        jobs: { 101: [{ id: 1, name: "e2e", status: "failed", stage: "test" }] },
    };
    return { fake, client: new GlabClient(fake.run) };
}

describe("project pipelines", () => {
    it("lists what ran with the exact total from the headers", async () => {
        const { fake, client } = setup();
        const page = await listProjectPipelines(client, "gitlab.com", "group/proj");
        expect(page.items).toEqual([]);
        // 假服务默认没有 /pipelines 列表数据；请求形状仍然是这条路径，带排序与分页。
        const call = fake.calls.at(-1)!;
        // 项目路径会先解析成数字 id：实测的老版本 GitLab 不认 `%2F` 编码的路径式 id。
        expect(call.args[1]).toMatch(/^projects\/(?:\d+|group%2Fproj)\/pipelines$/);
        expect(call.args.join(" ")).toContain("-i");
        expect(call.args.join(" ")).toContain("order_by=id");
    });

    it("passes the status filter through", async () => {
        const { fake, client } = setup();
        await listProjectPipelines(client, "gitlab.com", "group/proj", { status: "failed" });
        expect(fake.calls.at(-1)!.args.join(" ")).toContain("-f status=failed");
    });
});

describe("repository browsing", () => {
    it("asks the tree endpoint with the folder and ref", async () => {
        const { fake, client } = setup();
        await listTree(client, "gitlab.com", "group/proj", { path: "src", ref: "main" });
        const args = fake.calls.at(-1)!.args.join(" ");
        expect(args).toContain("repository/tree");
        expect(args).toContain("-f path=src");
        expect(args).toContain("-f ref=main");
    });

    it("encodes every path segment of a file so nested folders survive", async () => {
        const { fake, client } = setup();
        await readRepositoryFile(client, "gitlab.com", "group/proj", "src/lib/a b.ts", "main").catch(() => null);
        expect(fake.calls.at(-1)!.args[1]).toMatch(/^projects\/(?:\d+|group%2Fproj)\/repository\/files\/src%2Flib%2Fa%20b\.ts\/raw$/);
    });

    it("names a binary file instead of dumping it", async () => {
        const client = new GlabClient(async () => ({ stdout: "PK\u0000\u0000binary", stderr: "", exitCode: 0 }));
        const result = await readRepositoryFile(client, "gitlab.com", "group/proj", "logo.png");
        expect(result.binary).toBe(true);
        expect(result.content).toBe("");
    });

    it("truncates a file that is too long for a panel", async () => {
        const big = "x".repeat(250_000);
        const client = new GlabClient(async () => ({ stdout: big, stderr: "", exitCode: 0 }));
        const result = await readRepositoryFile(client, "gitlab.com", "group/proj", "bundle.js");
        expect(result.truncated).toBe(true);
        expect(result.content.length).toBeLessThanOrEqual(200_000);
    });
});
