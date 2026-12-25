import { describe, expect, it } from "vitest";
import { GlabClient } from "../domain/glab-client";
import { readRepositoryFile } from "../domain/repository";
import { createFakeGlab } from "./fake-glab";

describe("reading a file", () => {
    it("reads by blob id, which works when the path cannot be encoded", async () => {
        const fake = createFakeGlab();
        // 路径式读取在反向代理拒绝 %2F 的实例上恒为 404；blob 读取必须优先。
        fake.projects["gitlab.com:group/proj"] = { todos: [], mergeRequests: [], blobRaw: "# 文档\n正文" };
        const client = new GlabClient(fake.run);

        const text = await readRepositoryFile(client, "gitlab.com", "group/proj", "docs/agents/domain.md", "main", "2f224055");
        expect(text.content).toContain("正文");
        expect(fake.calls.some((call) => call.args.some((arg) => String(arg).includes("/repository/blobs/2f224055/raw")))).toBe(true);
    });

    it("falls back to the path form when the blob read fails", async () => {
        const fake = createFakeGlab();
        fake.projects["gitlab.com:group/proj"] = { todos: [], mergeRequests: [], fileRaw: "plain" };
        const client = new GlabClient(fake.run);

        const text = await readRepositoryFile(client, "gitlab.com", "group/proj", "README.md", undefined, "deadbeef");
        expect(text.content).toBe("plain");
        expect(fake.calls.some((call) => call.args.some((arg) => String(arg).includes("/repository/files/README.md/raw")))).toBe(true);
    });
});
