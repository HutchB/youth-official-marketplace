import { describe, expect, it } from "vitest";
import { isAllowedServiceOrigin, serviceCorsHeaders } from "../src/service/cors-headers";

describe("strix bridge CORS", () => {
	it("allows the local renderer, loopback hosts and host schemes", () => {
		for (const origin of [
			"http://127.0.0.1:3020",
			"http://localhost:5173",
			"http://[::1]:8080",
			"file://",
			"app://youth",
			"vetta://",
			"null",
		]) {
			expect(isAllowedServiceOrigin(origin)).toBe(true);
			expect(serviceCorsHeaders(origin)?.["Access-Control-Allow-Origin"]).toBe(origin);
		}
	});

	it("rejects external web origins", () => {
		for (const origin of ["https://evil.example", "http://127.0.0.1.evil.example", "chrome-extension://abc", ""]) {
			expect(isAllowedServiceOrigin(origin)).toBe(false);
			expect(serviceCorsHeaders(origin)).toBeNull();
		}
		expect(serviceCorsHeaders(undefined)).toBeNull();
	});

	it("advertises methods and preflight headers for allowed callers", () => {
		expect(serviceCorsHeaders("http://127.0.0.1:3020")).toMatchObject({
			"Access-Control-Allow-Methods": "GET, POST, OPTIONS",
			"Access-Control-Allow-Headers": "Content-Type, Authorization",
			"Access-Control-Max-Age": "600",
			Vary: "Origin",
		});
	});
});