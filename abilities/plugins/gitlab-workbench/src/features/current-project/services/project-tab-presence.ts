import type { PluginContext } from "@vetta-org/plugin-sdk";
import type { ProjectProbeResult } from "../services/project-probe-cache";

/**
 * 决定 `project` 活动标签何时进标签栏。
 *
 * 标签注册时 `initiallyVisible: false`（只入池），出现条件由插件掌握：当前会话目录是
 * 一个 GitLab 项目克隆时上栏——与 GitHub 插件的 `repo` 标签同一条规则。
 *
 * **只写「上栏」，从不写「下栏」。** 宿主按活动工作区记录可见性（`setActivityTabVisible`
 * 以 cwd 为键），同一项目下的多个会话共用一个键；按会话写 true/false 会让标签反复翻转。
 * 非项目目录本来就没有记录，所以不会因此冒出来；用户仍可用减号手动隐藏。
 */
export function createProjectTabVisibility(ctx: PluginContext): (cwd: string, probe: ProjectProbeResult) => void {
    const promoted = new Set<string>();

    return (cwd, probe) => {
        if (probe.kind !== "project") return;
        if (promoted.has(cwd)) return;
        promoted.add(cwd);
        ctx.ui.setActivityTabVisible("project", true, { cwd });
    };
}
