import { beforeEach, describe, expect, it } from "vitest";
import {
	activityTargetOf,
	agentActivityBacklog,
	publishAgentActivity,
	resetAgentActivityHub,
	subscribeAgentActivity,
	type AgentActivityEvent,
} from "../../server/src/agent/agent-activity-hub.ts";

/**
 * 活动流是「画布上能不能看到光标」的唯一输入。它错一位，页面就会把光标画到别的节点上，
 * 而这种错在界面上看起来完全合理——所以参数映射与积压裁剪都要单独钉住。
 */
describe("activityTargetOf", () => {
	it("读出画布、节点与标题", () => {
		expect(
			activityTargetOf({ canvas_id: "c-1", node_id: "n-1", title: "海报" }),
		).toEqual({ canvasId: "c-1", nodeId: "n-1", title: "海报" });
	});

	it("连线操作落在目标节点上", () => {
		expect(activityTargetOf({ canvas_id: "c-1", from_node_id: "a", to_node_id: "b" }).nodeId).toBe("b");
	});

	it("从批量 node_ids 里取第一个", () => {
		expect(activityTargetOf({ node_ids: ["", "n-2", "n-3"] }).nodeId).toBe("n-2");
	});

	it("从 apply_operations 的操作数组里取真实节点操作", () => {
		const target = activityTargetOf({
			canvas_id: "c-1",
			operations: [
				{ type: "create_canvas", id: "c-1" },
				{ type: "patch_node", id: "n-9" },
			],
		});
		// create_canvas 的 id 是画布 id，不能被当成节点
		expect(target.nodeId).toBe("n-9");
	});

	it("没有节点线索时如实留空，不猜", () => {
		expect(activityTargetOf({ canvas_id: "c-1" }).nodeId).toBeUndefined();
	});

	it("参数不是对象时不抛", () => {
		expect(activityTargetOf(undefined)).toEqual({ canvasId: undefined, nodeId: undefined, title: undefined });
	});
});

describe("publishAgentActivity", () => {
	beforeEach(() => resetAgentActivityHub());

	it("id 单调递增并进入积压", () => {
		const first = publishAgentActivity({ tool: "add_node", phase: "start", canvasId: "c-1" });
		const second = publishAgentActivity({ tool: "add_node", phase: "settle", canvasId: "c-1" });
		expect(first.id).toBe(1);
		expect(second.id).toBe(2);
		expect(agentActivityBacklog().map((event) => event.id)).toEqual([1, 2]);
	});

	it("settle 默认成功，失败要写明原因", () => {
		const ok = publishAgentActivity({ tool: "update_node", phase: "settle" });
		const bad = publishAgentActivity({ tool: "update_node", phase: "settle", ok: false, error: "revision_conflict" });
		expect(ok.ok).toBe(true);
		expect(bad.ok).toBe(false);
		expect(bad.error).toBe("revision_conflict");
	});

	it("start 不带 ok 字段，免得页面把起始帧当成结果", () => {
		const start = publishAgentActivity({ tool: "add_node", phase: "start" });
		expect("ok" in start).toBe(false);
	});

	it("积压只保留最近 24 条", () => {
		for (let index = 0; index < 40; index += 1) {
			publishAgentActivity({ tool: "add_node", phase: "start" });
		}
		const backlog = agentActivityBacklog();
		expect(backlog).toHaveLength(24);
		expect(backlog.at(-1)?.id).toBe(40);
		expect(backlog[0]?.id).toBe(17);
	});

	it("投递给所有订阅者", () => {
		const seen: AgentActivityEvent[] = [];
		const stop = subscribeAgentActivity((event) => seen.push(event));
		publishAgentActivity({ tool: "add_node", phase: "start" });
		stop();
		publishAgentActivity({ tool: "add_node", phase: "settle" });
		expect(seen).toHaveLength(1);
		expect(seen[0]?.phase).toBe("start");
	});

	it("一个订阅者抛错不影响其它订阅者与发布本身", () => {
		const seen: string[] = [];
		subscribeAgentActivity(() => {
			throw new Error("broken pipe");
		});
		subscribeAgentActivity((event) => seen.push(event.phase));
		expect(() => publishAgentActivity({ tool: "add_node", phase: "start" })).not.toThrow();
		expect(seen).toEqual(["start"]);
	});
});
