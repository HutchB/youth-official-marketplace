import type { JSX } from "react";
import { BRAND_ICON_DATA_URL, BRAND_MARK_DATA_URL } from "../../brand-icon";

/**
 * 宿主插槽里用的插件小图标（16px）。
 *
 * 为什么要内联 data: URL，而不是让宿主回落到 `plugin.json#icon`：
 * 那条路径要经 `vetta-plugin://` 去取包内 png。在会话气泡、顶栏这类由宿主渲染的
 * 位置，取不到时只会得到一张碎图（用户截图里那个破图标），且不会报错。
 * data: URL 没有网络这一步，渲染即可见。
 *
 * 为什么两个形态：
 *   · 彩色（chip / 顶栏按钮）用 `icon.svg` 的彩色版，直接 <img>；
 *   · 需要跟随主题色时用 `mark.svg` 做 mask（透明底单色）。
 */
export function PluginChipIcon({ tone = "color" }: { tone?: "color" | "mono" }): JSX.Element {
	if (tone === "color") {
		return <img src={BRAND_ICON_DATA_URL} alt="" className="size-4 shrink-0" draggable={false} />;
	}
	return (
		<span
			className="block size-4 bg-current"
			style={{
				maskImage: `url("${BRAND_MARK_DATA_URL}")`,
				maskSize: "contain",
				maskRepeat: "no-repeat",
				maskPosition: "center",
				WebkitMaskImage: `url("${BRAND_MARK_DATA_URL}")`,
				WebkitMaskSize: "contain",
				WebkitMaskRepeat: "no-repeat",
				WebkitMaskPosition: "center",
			}}
		/>
	);
}
