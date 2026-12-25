import { describe, expect, it } from "vitest";
import { GlabClient } from "../domain/glab-client";
import { createFakeGlab } from "./fake-glab";

/**
 * 登录之后能不能真的读到项目。
 *
 * `glab auth status` 只看本地凭据，看不到 token 是否还有效、网络是否通（自建实例常在 VPN 后）、
 * 账号有没有项目权限。这一步把三种失败分开，设置页据此给不同的下一句。
 */
describe("verifyAccess", () => {
    it("reports how many projects the login can see", async () => {
        const fake = createFakeGlab();
        fake.projects["gitlab.com:group/proj"] = { todos: [], mergeRequests: [] };
        const client = new GlabClient(fake.run);
        const result = await client.verifyAccess("gitlab.com");
        expect(result.projects).toBe(1);
        expect(result.error).toBeUndefined();
        const call = fake.calls.at(-1)!;
        expect(call.args.join(" ")).toContain("membership=true");
        expect(call.args.join(" ")).toContain("--hostname");
    });

    it("keeps the failure instead of reporting zero projects", async () => {
        const fake = createFakeGlab();
        fake.failByHost = { "gitlab.example.com": "403 Forbidden" };
        const client = new GlabClient(fake.run);
        const result = await client.verifyAccess("gitlab.example.com");
        expect(result.projects).toBe(0);
        expect(result.error?.code).toBe("forbidden");
    });

    it("separates a dead network from an expired token", async () => {
        const offline = new GlabClient(async () => {
            throw Object.assign(new Error("Command failed to start: glab (ENOENT)"), { code: "ENOENT" });
        });
        const result = await offline.verifyAccess("gitlab.example.com");
        expect(result.error?.code).toBe("not-installed");
    });
});
