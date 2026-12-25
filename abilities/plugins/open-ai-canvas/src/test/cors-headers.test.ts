import { describe, expect, it } from "vitest";
import {
	corsHeadersFor,
	isAllowedPluginOrigin,
	isPluginServicePath,
} from "../../server/src/http/cors-headers.ts";

describe("plugin shim CORS rules", () => {
	it("allows loopback dev renderer, localhost, file origin and null", () => {
		for (const origin of [
			"http://127.0.0.1:3020",
			"http://localhost:5173",
			"http://[::1]:8080",
			"file://",
			"app://youth",
			"null",
		]) {
			expect(isAllowedPluginOrigin(origin)).toBe(true);
			expect(corsHeadersFor(origin)?.["Access-Control-Allow-Origin"]).toBe(origin);
		}
	});

	it("rejects external web origins", () => {
		for (const origin of ["https://evil.example", "http://127.0.0.1.evil.example", "chrome-extension://abc", ""]) {
			expect(isAllowedPluginOrigin(origin)).toBe(false);
			expect(corsHeadersFor(origin)).toBeNull();
		}
		expect(corsHeadersFor(undefined)).toBeNull();
	});

	it("returns preflight-related headers for the allowed origin", () => {
		const headers = corsHeadersFor("http://127.0.0.1:3020");
		expect(headers).toMatchObject({
			"Access-Control-Allow-Origin": "http://127.0.0.1:3020",
			"Access-Control-Allow-Methods": "GET, POST, OPTIONS",
			"Access-Control-Allow-Headers": "Authorization, Content-Type",
			Vary: "Origin",
		});
	});

	it("only needs CORS middleware for bridge and canvas service paths", () => {
		expect(isPluginServicePath("/bridge/media/jobs")).toBe(true);
		expect(isPluginServicePath("/__canvas/agent/events")).toBe(true);
		expect(isPluginServicePath("/__canvas/state")).toBe(true);
		expect(isPluginServicePath("/api/projects")).toBe(false);
		expect(isPluginServicePath("/assets/app.js")).toBe(false);
	});
});
