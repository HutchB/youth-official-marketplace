import type { Disposable, PluginContext } from "@vetta-org/plugin-sdk";
import { createElement } from "react";
import { WorkbenchMount } from "./features/workbench/components/WorkbenchMount.js";
import { STUDIO_TAB_ID } from "./studio-ids.js";

export { STUDIO_TAB_ID };

/** 标签栏图标：iconify class 字符串，由插件自己的 CSS 生成（见 style.css）。 */
export const STUDIO_TAB_ICON = "icon-[solar--book-2-linear]";

/**
 * 工作台是**标签页**，不是侧边栏入口（ADR 0025 §2）。
 *
 * 默认**只入池不上栏**。以前这里是 `initiallyVisible: true`，理由是「面板的 + 菜单对插件标签
 * 是条件化的，入池就可能无处可加」——代价是每一条会话的标签栏里都先摆着一张写作台。
 * 现在改成按需出现，入口按可靠性排序：
 *
 * 1. 工具调用 / 章节卡片（`StudioTurnCard`）——`openActivityTab` 会 attach 并展开，这是主路径；
 * 2. 活动面板的「+ → 可添加」——`resolve-activity-tabs.ts` 把 `initiallyVisible: false`
 *    的插件标签放进 `available` 池；
 * 3. 用户自己加过一次之后，宿主按工作区记住，那个工作区以后就还在栏上。
 *
 * 宿主侧仍有两个已知限制（历史事实，不是本改动引入的）：`showTabPicker` 要求 `cwd !== null`；
 * `pluginScenario === undefined` 时插件标签整个不参与解析。所以没有 cwd 的纯对话页里，
 * 只能靠上面第 1 条把工作台带出来。另：`scope_use` 是 fail-closed 的（不声明 = 任何会话都不出现），
 * 这里写全本插件工具实际服务的两种场景（口径见 `src/scenarios.ts`）。
 *
 * 减号仍然有效：用户收起后留下显式 `false`，标签回到池子里。
 *
 * 凭证判断不在这里做：未激活时视图自己渲染激活页（ADR 0024 §6）。
 */
export function registerStudioTab(ctx: PluginContext): Disposable {
	return ctx.ui.registerActivityTab({
		id: STUDIO_TAB_ID,
		label: "%view.studio.label%",
		icon: createElement("span", {
			className: `${STUDIO_TAB_ICON} h-4 w-4 shrink-0`,
			"aria-hidden": true,
		}),
		component: WorkbenchMount,
		scope_use: ["conversation", "project"],
		initiallyVisible: false,
		// 切到别的标签再切回来，路由（看到哪本书、读到哪一章）要还在。
		retention: "warm",
	});
}
