import { describe, expect, it } from "vitest";
import { isIpLiteral, isPrivateHost, publicHost, rewriteWebUrl, webBase } from "../domain/web-links";

describe("web links", () => {
    it("recognises the addresses that cannot be opened from another machine", () => {
        expect(isPrivateHost("192.168.1.20")).toBe(true);
        expect(isPrivateHost("localhost:3000")).toBe(true);
        expect(isPrivateHost("git.example.com")).toBe(false);
        // 裸 IP 不一定私有，但它不是用户登录的域名，链接要换掉。
        expect(isPrivateHost("120.24.36.236:8080")).toBe(false);
        expect(isIpLiteral("120.24.36.236:8080")).toBe(true);
        expect(publicHost("120.24.36.236:8080", ["git.example.com"])).toBe("git.example.com");
    });

    it("prefers a public instance over the internal address the API reports", () => {
        expect(publicHost("10.0.0.9:8080", ["https://git.example.com"])).toBe("git.example.com");
        expect(publicHost("git.example.com", ["10.0.0.9:8080"])).toBe("git.example.com");
    });

    it("rewrites the origin but keeps the path and query", () => {
        expect(rewriteWebUrl("http://120.24.36.236:8080/group/proj/-/merge_requests/7?x=1", "git.example.com")).toBe(
            "https://git.example.com/group/proj/-/merge_requests/7?x=1",
        );
        expect(rewriteWebUrl("https://gitlab.com/a/b", "git.example.com")).toBe("https://git.example.com/a/b");
        expect(rewriteWebUrl(undefined, "git.example.com")).toBeUndefined();
        expect(rewriteWebUrl("/uploads/avatar.png", "git.example.com")).toBe("/uploads/avatar.png");
    });

    it("builds a base without a trailing slash", () => {
        expect(webBase("https://git.example.com/")).toBe("https://git.example.com");
    });
});
