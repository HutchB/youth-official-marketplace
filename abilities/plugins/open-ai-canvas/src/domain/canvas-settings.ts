/**
 * 画布面板的布局记忆：上次打开的宽度、用户是否用过这张 tab。
 *
 * 模块作用域而不是 React 状态：输入栏开关在组件树之外触发打开，读的是同一个值。
 * 持久化在插件自己的 `settings.json`；读不到就用宿主默认值，不阻断激活。
 *
 * 这里没有「打开到系统浏览器」的开关：0.1.49 移除了自动打开外部浏览器的行为，
 * 字段留在磁盘格式里只是为了让旧文件继续能读（见 `CanvasSettings.externalBrowser`）。
 */
import type { PluginContext } from "@vetta-org/plugin-sdk";

const FILE = "settings.json";

interface CanvasSettings {
	/**
	 * 已废弃：自动打开外部浏览器的行为在 0.1.49 移除（它会和活动栏面板抢焦点）。
	 * 字段保留只是为了读写旧 settings.json 时不至于报错；不再有 UI 入口。
	 */
	externalBrowser: boolean;
	/** 活动面板宽度（像素）；undefined 表示用宿主的默认值。 */
	panelWidth?: number;
	/** 用户是否已经用过画布 tab：用过就保持上栏，不再每次激活都撤下。 */
	tabPinned?: boolean;
	/** 是否允许智能体同时操控活动栏内嵌页与外部浏览器页面（默认开）。 */
	controlBoth?: boolean;
}

let settings: CanvasSettings = { externalBrowser: false, controlBoth: true };
let storage: Pick<PluginContext["storage"], "readFile" | "writeFile"> | null = null;

/** 激活时接线一次：读回上次的选择。失败不抛——开关回落默认值即可用。 */
export async function loadCanvasSettings(ctx: PluginContext): Promise<void> {
	storage = ctx.storage;
	try {
		const raw = await ctx.storage.readFile(FILE, "utf8");
		if (!raw) return;
		const parsed = JSON.parse(raw) as Partial<CanvasSettings>;
		settings = {
			externalBrowser: parsed.externalBrowser === true,
			...(typeof parsed.panelWidth === "number" && parsed.panelWidth > 0
				? { panelWidth: parsed.panelWidth }
				: {}),
			...(parsed.tabPinned === true ? { tabPinned: true } : {}),
			controlBoth: parsed.controlBoth !== false,
		};
	} catch {
		// 存储不可用或文件损坏：保持默认，不阻断激活。
	}
}

export function getCanvasSettings(): CanvasSettings {
	return settings;
}

/** 记住「智能体是否同时操控内嵌页与外部浏览器」并落盘；返回新值。 */
export function rememberAgentControlBoth(value: boolean): boolean {
	settings = { ...settings, controlBoth: value };
	void storage?.writeFile(FILE, JSON.stringify(settings), "utf8").catch(() => undefined);
	return value;
}

// 设置只有一个读者：打开面板时同步读一次（getCanvasSettings）。没有订阅者，
// 所以这里不保留监听器与广播——留着的监听集合永远为空，只是看起来还能响应。
/**
 * 记住活动面板宽度与「用户用过 tab」。
 *
 * 宽度只在插件自己的开面板动作里生效（宿主的拖拽不会通知我们），所以它是"上次打开的
 * 位置"，不是实时同步——用户手拖之后我们记不到，下一次恢复的仍是上一次记下的值。
 */
export function rememberPanelLayout(next: { panelWidth?: number; tabPinned?: boolean }): void {
	const merged: CanvasSettings = {
		...settings,
		...(typeof next.panelWidth === "number" && next.panelWidth > 0 ? { panelWidth: next.panelWidth } : {}),
		...(next.tabPinned === true ? { tabPinned: true } : {}),
	};
	if (merged.panelWidth === settings.panelWidth && merged.tabPinned === settings.tabPinned) return;
	settings = merged;
	void storage?.writeFile(FILE, JSON.stringify(settings), "utf8").catch(() => undefined);
}

