/**
 * iframe 登录态：后端下发 SameSite=Lax，跨站 iframe 里不会被带上。
 *
 * 这条规则一次写错就回到「系统浏览器能登录、插件侧登不上」，所以单独钉住：
 * 保留其余属性（Path/HttpOnly/Max-Age），只调整 SameSite 与 Secure。
 */
import { describe, expect, it } from "vitest";
import { embeddableResponseHeaders, embeddableSetCookie } from "../../server/src/http/cookie-headers.ts";

describe("embeddableSetCookie", () => {
	it("turns Lax into None and adds Secure", () => {
		const [cookie] = embeddableSetCookie([
			"open_ai_canvas_session=abc; Path=/; Max-Age=2592000; HttpOnly; SameSite=Lax",
		]);
		expect(cookie).toContain("SameSite=None");
		expect(cookie).toContain("Secure");
		expect(cookie).toContain("Path=/");
		expect(cookie).toContain("HttpOnly");
		expect(cookie).not.toContain("SameSite=Lax");
	});

	it("adds SameSite=None when the backend omitted it", () => {
		const [cookie] = embeddableSetCookie(["a=b; Path=/"]);
		expect(cookie).toContain("SameSite=None");
		expect(cookie).toContain("Secure");
	});

	it("does not duplicate Secure", () => {
		const [cookie] = embeddableSetCookie(["a=b; SameSite=Strict; Secure"]);
		expect(cookie.match(/Secure/gi)?.length).toBe(1);
	});
});

describe("embeddableResponseHeaders", () => {
	it("rewrites set-cookie and leaves other headers untouched", () => {
		const headers = embeddableResponseHeaders({
			"content-type": "application/json",
			"set-cookie": ["a=b; SameSite=Lax", "c=d; SameSite=Lax"],
		});
		expect(headers["content-type"]).toBe("application/json");
		expect(headers["set-cookie"]).toHaveLength(2);
		for (const cookie of headers["set-cookie"] as string[]) expect(cookie).toContain("SameSite=None");
	});
});
