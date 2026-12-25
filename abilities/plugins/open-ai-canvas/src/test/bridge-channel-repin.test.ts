/**
 * 渠道地址的钉住规则。
 *
 * 这条规则对应一个真实故障：插件把宿主随机端口的地址写进画布渠道，重启后地址指向
 * 死端口，画布只显示「网络异常」，而模型列表仍在，极难归因。所以既要在写入时钉住，
 * 也要能把旧渠道改回来 —— 两条都要有测试。
 *
 * 只 import 纯规则模块：server 侧的 IO 模块会拉进 mcp/service-config，在根 tsconfig 的
 * strict 下没有意义，也不该由渲染进程的测试去校验。
 */
import { describe, expect, it } from "vitest";
import {
	BRIDGE_CHANNEL_PREFIX,
	channelsToRepin,
	desiredChannelBaseUrl,
	pickBridgeChannels,
	pinChannelOrigin,
	repinPayload,
} from "../../server/src/bridge/bridge-channel-pin.ts";

const ORIGIN = "http://127.0.0.1:47811";

describe("pinChannelOrigin", () => {
	it("overrides whatever baseUrl the caller sent with the stable origin", () => {
		const body = pinChannelOrigin(
			{ name: "youth-bridge-host-text", baseUrl: "http://127.0.0.1:49616/bridge/v1", apiKey: "k" },
			ORIGIN,
		);
		expect(body.baseUrl).toBe(`${ORIGIN}/bridge/v1`);
		expect(body.apiKey).toBe("k");
	});

	it("leaves the body alone when no origin is known yet", () => {
		const body = { baseUrl: "http://127.0.0.1:1/bridge/v1" };
		expect(pinChannelOrigin(body, undefined)).toBe(body);
	});

	it("tolerates a trailing slash on the origin", () => {
		const pinned = pinChannelOrigin({} as Record<string, unknown>, `${ORIGIN}/`);
		expect(pinned.baseUrl).toBe(`${ORIGIN}/bridge/v1`);
	});
});

describe("channel repin rules", () => {
	const rows = [
		{
			id: "CHANNEL_000002",
			name: "youth-bridge-host-text",
			baseUrl: "http://127.0.0.1:49616/bridge/v1",
			websiteId: "site-1",
			updatedAt: "2026-12-05T17:09:04.7835292+08:00",
		},
		{ id: "CHANNEL_000003", name: "other-channel", baseUrl: "http://127.0.0.1:49616/bridge/v1" },
		{ id: "CHANNEL_000004", name: "youth-bridge-host-text", baseUrl: `${ORIGIN}/bridge/v1` },
	];

	it("only claims channels by the youth prefix", () => {
		const picked = pickBridgeChannels(rows);
		expect(picked.map((row) => row.id)).toEqual(["CHANNEL_000002", "CHANNEL_000004"]);
		expect(BRIDGE_CHANNEL_PREFIX).toBe("youth-bridge-");
	});

	it("flags only the channels pointing at another origin", () => {
		expect(channelsToRepin(rows, ORIGIN).map((row) => row.id)).toEqual(["CHANNEL_000002"]);
	});

	it("carries the edit-version guard and the website binding, never the redacted key", () => {
		const payload = repinPayload(rows[0], ORIGIN);
		expect(payload).toMatchObject({
			websiteId: "site-1",
			expectedUpdatedAt: "2026-12-05T17:09:04.7835292+08:00",
			name: "youth-bridge-host-text",
			baseUrl: `${ORIGIN}/bridge/v1`,
			apiFormat: "openai",
			enabled: true,
		});
		expect(payload).not.toHaveProperty("apiKey");
		expect(desiredChannelBaseUrl(`${ORIGIN}/`)).toBe(`${ORIGIN}/bridge/v1`);
	});
});
