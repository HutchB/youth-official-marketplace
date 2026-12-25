import { useTranslation, type PluginHeaderActionContext, type PluginHeaderActionState } from "@vetta-org/plugin-sdk";
import { GitLabMark } from "../../../shared/components/gitlab-mark";
import type { ProjectProbeCache } from "../services/project-probe-cache";
import { useProjectProbe } from "./use-project-probe";

/**
 * 会话页顶栏右侧的「GitLab 面板」动作。
 *
 * 只在当前会话目录是一个 GitLab 克隆时出现：它的语义就是「回到这个项目的活动面板」，
 * 没有项目时按下去只会弹出一个空面板。点击后由宿主恢复该工作区上一次选中的面板标签
 * （`openActivityTab` 会 attach 并激活 `project`，宿主按 cwd 记住最近一张卡）。
 *
 * 图标用内联 SVG：宿主把 `icon` 渲染在自己的按钮格里，那一层**没有**插件的
 * `data-vetta-plugin-root` 包装，iconify 类名解析不到，会一直显示空白方框。
 */
export function createPanelHeaderAction(probes: ProjectProbeCache, openPanel: (cwd: string | null) => void) {
    return function usePanelHeaderAction(context: PluginHeaderActionContext): PluginHeaderActionState | null {
        const { t } = useTranslation();
        const probe = useProjectProbe(probes, context.cwd);
        if (!context.cwd || probe?.kind !== "project") return null;
        return {
            title: t("header.openPanel"),
            icon: (
                <span aria-hidden="true">
                    <GitLabMark className="size-4" />
                </span>
            ),
            onClick: () => openPanel(context.cwd),
        };
    };
}
