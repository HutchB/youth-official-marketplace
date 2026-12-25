/**
 * 标签上栏的唯一入口是 `RepoPresenceHost`：它把「当前目录是不是 GitHub 克隆」
 * 翻成 `setActivityTabVisible`。这里用真实组件 + 假探测缓存跑一遍。
 *
 * 为什么单独测它：`ctx.conversation.on` 要 `agent.session.read` 权限，缺权限会让整次
 * 激活回滚（0.0.1/0.0.2 就是那样整个人消失的）。这条路径改由纯 hook 驱动后，必须有
 * 测试钉住「它确实会推」和「探测未落地时不乱推」。
 */
import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProbeResult } from "../features/current-repo/services/repo-probe-cache";

let currentCwd: string | null = "/code/app";

vi.mock("@vetta-org/plugin-sdk", () => ({
	useActiveConversation: () => ({
		id: "s",
		cwd: currentCwd,
		sessionPath: null,
		model: null,
		isStreaming: false,
	}),
}));

const { RepoPresenceHost } = await import("../features/current-repo/components/repo-presence-host");
const { createRepoTabVisibility } = await import("../features/current-repo/services/repo-tab-presence");

interface Call {
	cwd: string;
	probe: ProbeResult;
}

/** 只实现组件用到的那几个成员。 */
function fakeProbes(peek: (cwd: string) => ProbeResult | undefined) {
	return {
		subscribe: () => () => {},
		getVersion: () => 1,
		peek,
		probe: () => {},
		retry: () => {},
	} as unknown as import("../features/current-repo/services/repo-probe-cache").RepoProbeCache;
}

afterEach(() => {
	currentCwd = "/code/app";
});

describe("RepoPresenceHost", () => {
	it("reports the clone it finds for the active folder", () => {
		const calls: Call[] = [];
		render(<RepoPresenceHost probes={fakeProbes(() => ({ kind: "repo", repo: "acme/app" }))} apply={(cwd, probe) => calls.push({ cwd, probe })} />);
		expect(calls).toEqual([{ cwd: "/code/app", probe: { kind: "repo", repo: "acme/app" } }]);
	});

	it("reports a folder that is not a clone, so the tab never appears there", () => {
		const calls: Call[] = [];
		render(<RepoPresenceHost probes={fakeProbes(() => ({ kind: "none" }))} apply={(cwd, probe) => calls.push({ cwd, probe })} />);
		expect(calls).toEqual([{ cwd: "/code/app", probe: { kind: "none" } }]);
	});

	it("reports a folder it could not read, so the panel can explain why", () => {
		// git 跑不起来：这不是「不是仓库」，面板要据此显示准确的原因。
		const calls: Call[] = [];
		render(<RepoPresenceHost probes={fakeProbes(() => ({ kind: "git-unavailable" }))} apply={(cwd, probe) => calls.push({ cwd, probe })} />);
		expect(calls).toEqual([{ cwd: "/code/app", probe: { kind: "git-unavailable" } }]);
	});

	it("stays quiet while the probe is still running", () => {
		const calls: Call[] = [];
		render(<RepoPresenceHost probes={fakeProbes(() => undefined)} apply={(cwd, probe) => calls.push({ cwd, probe })} />);
		expect(calls).toEqual([]);
	});

	it("says nothing when no conversation is open", () => {
		currentCwd = null;
		const calls: Call[] = [];
		render(<RepoPresenceHost probes={fakeProbes(() => ({ kind: "repo", repo: "acme/app" }))} apply={(cwd, probe) => calls.push({ cwd, probe })} />);
		expect(calls).toEqual([]);
	});
});

describe("repo tab visibility", () => {
	const fakeContext = () => {
		const setActivityTabVisible = vi.fn();
		return { ctx: { ui: { setActivityTabVisible } } as unknown as Parameters<typeof createRepoTabVisibility>[0], setActivityTabVisible };
	};

	it("promotes the tab once per clone folder", () => {
		const { ctx, setActivityTabVisible } = fakeContext();
		const apply = createRepoTabVisibility(ctx);
		apply("/code/app", { kind: "repo", repo: "acme/app" });
		apply("/code/app", { kind: "repo", repo: "acme/app" });
		expect(setActivityTabVisible).toHaveBeenCalledTimes(1);
		expect(setActivityTabVisible).toHaveBeenCalledWith("repo", true, { cwd: "/code/app" });
	});

	it("never promotes a folder it could not read", () => {
		const { ctx, setActivityTabVisible } = fakeContext();
		const apply = createRepoTabVisibility(ctx);
		apply("/code/app", { kind: "git-unavailable" });
		apply("/code/app", { kind: "none" });
		expect(setActivityTabVisible).not.toHaveBeenCalled();
	});
});
