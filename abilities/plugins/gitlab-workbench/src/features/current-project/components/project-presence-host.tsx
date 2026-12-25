import { useActiveConversation } from "@vetta-org/plugin-sdk";
import { useEffect, type ReactElement } from "react";
import { rememberPanelCwd } from "../../../shared/state/panel-return";
import { useProjectProbe } from "../hooks/use-project-probe";
import type { ProjectProbeCache, ProjectProbeResult } from "../services/project-probe-cache";

/**
 * 常驻的 global slot：只做一件事——把「当前会话目录是不是 GitLab 克隆」告诉标签栏。
 *
 * 它必须常驻才能跟上用户切换会话，而 global slot 正是宿主一直挂在根布局里的那一类贡献。
 * 数据来源是 `useActiveConversation()` 而不是 `ctx.conversation.on`：后者要
 * `agent.session.read` 权限，缺权限时抛错会让整次激活回滚（见 project-tab-presence）。
 *
 * 顺带记下最后一次真正在前台的会话目录（`rememberPanelCwd`）：工作台整页路由上
 * 「回到面板」就是这个坐标，没有它按钮按下去找不到目标工作区。
 */
export function ProjectPresenceHost({
    probes,
    apply,
}: {
    probes: ProjectProbeCache;
    apply: (cwd: string, probe: ProjectProbeResult) => void;
}): ReactElement | null {
    const { cwd } = useActiveConversation();
    const probe = useProjectProbe(probes, cwd);

    useEffect(() => {
        rememberPanelCwd(cwd);
        // 未知（undefined）不是「不是项目」：等探测落地再说，免得标签闪一下又消失。
        if (!cwd || probe === undefined) return;
        apply(cwd, probe);
    }, [cwd, probe, apply]);

    return null;
}
