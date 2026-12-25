import type { PluginContext } from "@vetta-org/plugin-sdk";
import type { ProbeResult } from "../services/repo-probe-cache";

/**
 * 决定 `repo` 活动标签何时进标签栏。
 *
 * 标签注册时不带 `initiallyVisible`（false = 只入池），出现条件由插件掌握：当前会话
 * 目录是一个 GitHub 克隆时上栏。
 *
 * **只写「上栏」，从不写「下栏」。** 这条规则来自宿主的记录粒度：
 * `setActivityTabVisible` 的写入键是**活动工作区**（`resolveActivityWorkspaceKey`），
 * 不是会话——同一个项目下的多个会话共用一个键。早先的实现按会话目录写 true/false，
 * 于是一个克隆会话说 true、同项目里另一个非克隆会话说 false，同一个键被反复翻转，
 * 标签就跟着一进一出地闪。
 *
 * 现在只做单向提升：见过克隆就把这条工作区记录成上栏，之后不再撤销。非克隆目录本来
 * 就没有记录（`initiallyVisible: false` 让它留在「+」池里），所以不会因此冒出来；
 * 真正想让它消失的用户可以按减号——宿主会尊重那次手动隐藏。
 *
 * `git-unavailable` 也不推广：那不是「不是克隆」，只是此刻读不出来，等用户授权/装好再推。
 */
export function createRepoTabVisibility(ctx: PluginContext): (cwd: string, probe: ProbeResult) => void {
	/** 已经提升过的目录：同一目录重复调用是纯噪音。 */
	const promoted = new Set<string>();

	return (cwd, probe) => {
		if (probe.kind !== "repo") return;
		if (promoted.has(cwd)) return;
		promoted.add(cwd);
		ctx.ui.setActivityTabVisible("repo", true, { cwd });
	};
}
