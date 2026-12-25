import { describe, expect, it } from "vitest";
import {
	canvasConnectionsOf,
	canvasGraphOf,
	canvasNodesOf,
	canvasRevisionOf,
} from "../../server/src/canvas/canvas-document.ts";
import { normalizeNodeMetadata } from "../../server/src/canvas/canvas-node-contract.ts";

/**
 * 这三种形状全部来自真实响应，不是编的：
 *  - live-1.9.0：跑起来的画布 `GET /api/canvas-projects/:id` 的实测返回；
 *  - legacy-payload：本插件早期代码假设的结构；
 *  - bare：测试与旧端点直接给的裸图。
 *
 * 都钉住的原因：解析错的表现是"读出 0 个节点"，不报错，agent 会以为画布是空的。
 */
const live190 = {
	code: 0,
	data: {
		project: {
			id: "UcrLwh3LVpRM2kK0YfeqZ",
			title: "hi",
			revision: 12,
			nodes: [
				{ id: "n-1", type: "image", title: "Hero", position: { x: 100, y: 200 } },
				{ id: "n-2", type: "text", title: "Copy" },
			],
			connections: [{ id: "e-1", from: "n-1", to: "n-2" }],
		},
	},
};

const legacyPayload = {
	project: {
		revision: 3,
		payload: {
			revision: 3,
			nodes: [{ id: "a", type: "video" }],
			connections: [],
		},
	},
};

const bare = { revision: 1, nodes: [{ id: "z", type: "config" }], connections: [] };

describe("canvasGraphOf", () => {
	it("认出 1.9.0 的 data.project 形状", () => {
		const { project, graph } = canvasGraphOf(live190);
		expect(project.title).toBe("hi");
		// 这一条是回归点：修之前 graph 落到裸 doc 上，nodes 读出 0
		expect(graph.nodes).toHaveLength(2);
		expect(graph).toBe(project);
	});

	it("仍然认旧的 project.payload 形状", () => {
		const { graph } = canvasGraphOf(legacyPayload);
		expect(graph.nodes).toHaveLength(1);
		expect(graph.nodes[0].type).toBe("video");
	});

	it("认裸图", () => {
		expect(canvasGraphOf(bare).graph.nodes).toHaveLength(1);
	});

	it("空输入不抛，给出空图", () => {
		const { graph } = canvasGraphOf(undefined);
		expect(graph).toEqual({});
		expect(canvasNodesOf(undefined)).toEqual([]);
	});

	it("payload 不是对象时不误判", () => {
		const { graph } = canvasGraphOf({ project: { payload: "text", nodes: [{ id: "k" }] } });
		expect(graph.nodes).toHaveLength(1);
	});
});

describe("取值助手", () => {
	it("节点与连线都从图那层取", () => {
		expect(canvasNodesOf(live190)).toHaveLength(2);
		expect(canvasConnectionsOf(live190)).toHaveLength(1);
	});

	it("nodes 不是数组时给空数组而不是抛", () => {
		expect(canvasNodesOf({ nodes: "nope" })).toEqual([]);
	});

	it("revision 取图那层，图没有就退回项目层", () => {
		expect(canvasRevisionOf(live190)).toBe(12);
		expect(canvasRevisionOf({ project: { revision: 9, payload: {} } })).toBe(9);
		expect(canvasRevisionOf({})).toBeNull();
	});
});

describe("normalizeNodeMetadata", () => {
	it("script 的正文落到 composerContent（不是 content）", () => {
		const md = normalizeNodeMetadata("script", { content: "镜头 1：雨夜" });
		expect(md.composerContent).toBe("镜头 1：雨夜");
		expect(md.content).toBe("镜头 1：雨夜");
	});

	it("text 写 content 并镜像到 prompt", () => {
		const md = normalizeNodeMetadata("text", { text: "故事梗概" });
		expect(md.content).toBe("故事梗概");
		expect(md.prompt).toBe("故事梗概");
	});

	it("image 只补 prompt，不动产物字段", () => {
		const md = normalizeNodeMetadata("image", { prompt: "汴京夜市", content: "https://r/1.png" });
		expect(md.prompt).toBe("汴京夜市");
		expect(md.content).toBe("https://r/1.png");
	});

	it("已有字段不被覆盖", () => {
		const md = normalizeNodeMetadata("script", { content: "新", composerContent: "旧" });
		expect(md.composerContent).toBe("旧");
	});

	it("空元数据不炸", () => {
		expect(normalizeNodeMetadata("text", undefined)).toEqual({});
	});
});
