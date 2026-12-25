import { describe, expect, it, vi } from "vitest";
import { GlabClient } from "../domain/glab-client";
import { WorkbenchStore } from "../domain/workbench-store";

/**
 * 真机验证过的两个事实（gitlab.com + 本机 glab 1.135.0）：
 *  1. `glab api -i` 的输出是「状态行 + 响应头 + 空行 + JSON」，且对大的集合**没有 X-Total**，
 *     只有 X-Next-Page / X-Page / X-Per-Page；
 *  2. 被撤销的 token 会让 `auth status` 与 API 都返回 401，并带上 `invalid_token … Token was revoked`。
 *
 * 这两条以前都会把「能用」误报成「不能用」：缺 X-Total 时项目数算成 0，401 时只说「未登录」。
 */
const memory = () => {
    const files: Record<string, string> = {};
    return {
        readFile: async (path: string) => files[path] ?? null,
        writeFile: async (path: string, data: string) => {
            files[path] = data;
        },
    };
};

/** 一段真实的 `glab api -i` 输出：没有 X-Total。 */
const NO_TOTAL = [
    "HTTP/2.0 200 OK",
    "Content-Type: application/json",
    "X-Next-Page: 2",
    "X-Page: 1",
    "X-Per-Page: 1",
    "X-Prev-Page: ",
    "",
    "",
    '[{"id":1,"path_with_namespace":"group/a"},',
].join("\n");

describe("verifyAccess without X-Total", () => {
    it("counts what came back instead of reporting zero", async () => {
        const run = vi.fn(async () => ({ stdout: NO_TOTAL + '{"id":2}]', stderr: "", exitCode: 0 }));
        const client = new GlabClient(run as never);
        const result = await client.verifyAccess("gitlab.com");
        expect(result.exact).toBe(false);
        expect(result.projects).toBeGreaterThan(0);
        expect(result.error).toBeUndefined();
    });

    it("still reports an exact total when the instance sends X-Total", async () => {
        const out = ["HTTP/1.1 200 OK", "x-total: 42", "x-next-page: 2", "", "", "[]"].join("\r\n");
        const client = new GlabClient(async () => ({ stdout: out, stderr: "", exitCode: 0 }));
        const result = await client.verifyAccess("gitlab.com");
        expect(result).toEqual({ projects: 42, exact: true });
    });
});

describe("a revoked token", () => {
    const REVOKED = "GET https://gitlab.example.com/api/v4/user: 401 {error: invalid_token}, {error_description: Token was revoked}";

    it("is classified as an expired token, not as 'never signed in'", async () => {
        const client = new GlabClient(async () => ({ stdout: "", stderr: REVOKED, exitCode: 1 }));
        const result = await client.verifyAccess("gitlab.example.com");
        expect(result.error?.code).toBe("token-invalid");
    });

    it("turns the panel into 'sign in again' rather than 'install the CLI'", async () => {
        const client = new GlabClient(async () => ({ stdout: "", stderr: REVOKED, exitCode: 1 }));
        const store = new WorkbenchStore(client, memory());
        await store.load();
        await store.refresh();
        const connection = store.getState().connection;
        expect(connection.kind).toBe("token-invalid");
        expect(await store.checkHost("gitlab.example.com")).toMatchObject({ status: "token-invalid" });
    });
});
