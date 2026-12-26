/**
 * 激活冒烟：用真实的 activate 跑一遍，断言每个 UI 贡献都真的注册了。
 *
 * 组件级测试 mock 掉了 `@vetta-org/plugin-sdk`，所以「插件装上却什么都不出现」这类
 * 问题在那层是看不见的——activate 里任何一处抛错，宿主会回滚全部贡献，但测试照样绿。
 * 这里换成一个记录式 ctx：权限全给、`t()` 缺键直接抛、每个 register* 必须真被调到。
 *
 * `@vetta-org/plugin-sdk/logger` 在非 plugin-vite 构建下是「一用就抛」的 fallback，
 * 所以它在 activate 里唯一被调用的一处（缺权限的 warn）不该触发；这里仍然把它换成空实现，
 * 免得测试被构建期注入的东西绊住。
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../locales/en.json";

const calls: string[] = [];

vi.mock("@vetta-org/plugin-sdk/logger", () => {
	const noop = { debug() {}, info() {}, warn() {}, error() {}, child: () => noop };
	return { logger: noop };
});

const CATALOG = en as Record<string, string>;

function translate(key: string, params?: Record<string, string | number>): string {
	const text = CATALOG[key];
	if (text === undefined) throw new Error(`Missing locale key: ${key}`);
	return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(params?.[name] ?? ""));
}

interface Registered {
	workspaceViews: Array<Record<string, unknown>>;
	abilityDetailSlots: Array<Record<string, unknown>>;
	activityTabs: Array<Record<string, unknown>>;
	globalSlots: Array<Record<string, unknown>>;
	tools: Array<Record<string, unknown>>;
	tabVisibility: Array<{ tabId: string; visible: boolean }>;
	badges: Array<{ viewId: string; badge: unknown }>;
}

function createContext(registered: Registered) {
	const disposable = { dispose() {} };
	return {
		plugin: { id: "gh-workbench", version: "0.0.1" },
		permissions: { has: () => true },
		// gh 一律失败：注册路径必须先于任何网络调用得到验证。
		command: { run: async () => ({ stdout: "", stderr: "not signed in", exitCode: 1 }) },
		storage: { readFile: async () => null, writeFile: async () => {} },
		i18n: { locale: "en", t: translate, onChange: () => disposable },
		agent: {
			registerTool: (tool: Record<string, unknown>) => {
				calls.push("agent.registerTool");
				registered.tools.push(tool);
				return disposable;
			},
		},
		conversation: {
			insertText: () => {},
			sendPrompt: async () => ({ status: "sent" }),
			createSession: async () => ({ id: "s", cwd: "/tmp/repo", sessionPath: null, model: null, isStreaming: false }),
			abort: async () => {},
			// 真实宿主里 `on()` 会 require("agent.session.read")，缺这个权限就直接抛。
			// 这里故意也抛：插件一旦重新订阅会话，这条测试立刻红。
			on: () => {
				throw new Error("Plugin permission denied: agent.session.read");
			},
		},
		ui: {
			registerWorkspaceView: (contribution: Record<string, unknown>) => {
				calls.push("ui.registerWorkspaceView");
				registered.workspaceViews.push(contribution);
				return disposable;
			},
			registerAbilityDetailSlot: (contribution: Record<string, unknown>) => {
				calls.push("ui.registerAbilityDetailSlot");
				registered.abilityDetailSlots.push(contribution);
				return disposable;
			},
			registerActivityTab: (contribution: Record<string, unknown>) => {
				calls.push("ui.registerActivityTab");
				registered.activityTabs.push(contribution);
				return disposable;
			},
			registerGlobalSlot: (contribution: Record<string, unknown>) => {
				calls.push("ui.registerGlobalSlot");
				registered.globalSlots.push(contribution);
				return disposable;
			},
			setActivityTabVisible: (tabId: string, visible: boolean) => {
				calls.push("ui.setActivityTabVisible");
				registered.tabVisibility.push({ tabId, visible });
			},
			setWorkspaceViewBadge: (viewId: string, badge: unknown) => {
				registered.badges.push({ viewId, badge });
			},
			setWorkspaceViewHeader: () => {},
			openWorkspaceView: () => {},
			openExternal: async () => {},
			notify: () => {},
		},
	};
}

function freshRegistered(): Registered {
	return { workspaceViews: [], abilityDetailSlots: [], activityTabs: [], globalSlots: [], tools: [], tabVisibility: [], badges: [] };
}

afterEach(() => {
	calls.length = 0;
});

describe("activation", () => {
	it("registers the workspace view, the activity tab and the agent tool", async () => {
		const registered = freshRegistered();
		const { default: plugin } = await import("../index");

		const dispose = (plugin as { activate: (ctx: unknown) => () => void }).activate(createContext(registered));
		// 让 store.load / conversation 回放跑完
		await new Promise((resolve) => setTimeout(resolve, 20));

		expect(registered.workspaceViews).toHaveLength(1);
		expect(registered.workspaceViews[0]).toMatchObject({
			id: "workbench",
			label: "%view.label%",
		});
		// 侧栏导航由宿主渲染，图标必须回落到 plugin.json#icon（品牌位图），
		// 不能是 iconify class——插件 CSS 是 scoped 的，管不到宿主侧栏。
		expect("icon" in registered.workspaceViews[0]).toBe(false);
		expect(registered.abilityDetailSlots).toEqual([
			expect.objectContaining({ id: "gh-workbench-workbench-entry", abilityId: "gh-workbench" }),
		]);
		expect(registered.activityTabs).toHaveLength(1);
		expect(registered.activityTabs[0]).toMatchObject({
			id: "repo",
			label: "%tab.repo.label%",
			scope_use: ["project", "conversation"],
			// 注册只入池；上栏由常驻的 RepoPresenceHost 推给宿主。
			initiallyVisible: false,
		});
		// 两个无头/预览 slot：repo-presence 跟随会话目录，item-preview 承载对话框。
		expect(registered.globalSlots).toHaveLength(2);
		expect(registered.globalSlots.map((slot) => slot.id)).toEqual(["repo-presence", "item-preview"]);
		expect(registered.tools).toHaveLength(1);
		expect(registered.tools[0]).toMatchObject({ id: "github_inbox" });

		// 激活不得再碰 ctx.conversation.on：它要 agent.session.read，缺权限会回滚整次激活。
		expect(calls).not.toContain("conversation.on");

		dispose();
	});

	it("has no capability missing from the manifest it declares", () => {
		// 用 createRequire 代替 new URL：vitest 里 import.meta.url 不是 file: 协议。
		const manifest = JSON.parse(
			readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../plugin.json"), "utf8"),
		);
		const permissions: string[] = manifest.permissions;

		// 漏声明 = 宿主 warn+noop，UI 静默消失且没有任何报错。
		for (const needed of [
			"ui.slot.workspace-view",
			"ui.slot.activity-tab",
			"ui.slot.global",
			"agent.command.run",
			"agent.session.write",
			"agent.tools.register",
			"agent.toolHandler.execute",
			"storage.read",
			"storage.write",
			"shell.openExternal",
		]) {
			expect(permissions, `${needed} missing from plugin.json`).toContain(needed);
		}
	});
});
