import { useActiveConversation } from "@vetta-org/plugin-sdk";
import { useEffect, type ReactElement } from "react";
import { useRepoProbe } from "../hooks/use-repo-probe";
import type { ProbeResult, RepoProbeCache } from "../services/repo-probe-cache";

/**
 * 常驻的 global slot：只做一件事——把「当前会话目录是不是 GitHub 克隆」告诉标签栏。
 *
 * 它必须常驻才能跟上用户切换会话，而 global slot 正是宿主一直挂在根布局里的那一类
 * 贡献（`PluginGlobalSlotHost` 会渲染所有 slot，不看内容）。
 *
 * 数据来源是 `useActiveConversation()` 而不是 `ctx.conversation.on`：后者要
 * `agent.session.read` 权限，缺权限时抛错会让整次激活回滚（见 repo-tab-presence）。
 * 探测结果来自 `RepoProbeCache`，跨会话缓存，切回同一个目录不会重复跑 `git remote`。
 */
export function RepoPresenceHost({
	probes,
	apply,
}: {
	probes: RepoProbeCache;
	apply: (cwd: string, probe: ProbeResult) => void;
}): ReactElement | null {
	const { cwd } = useActiveConversation();
	const probe = useRepoProbe(probes, cwd);

	useEffect(() => {
		// 未知（undefined）不是「不是仓库」：等探测落地再说，免得标签闪一下又消失。
		if (!cwd || probe === undefined) return;
		apply(cwd, probe);
	}, [cwd, probe, apply]);

	return null;
}
