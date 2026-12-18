import { useEffect, useState, type RefObject } from "react";
import { themeMessage, type HostPalette } from "../../../domain/html-document";

/**
 * 首次拿到的调色板决定 srcDoc 的构建输入；之后的主题切换用 postMessage 推进已有
 * iframe，不重载、不丢视图内部状态。会话内 HtmlView 与右侧活动面板共用。
 */
export function useSandboxTheme(
	frameRef: RefObject<HTMLIFrameElement | null>,
	palette: HostPalette | null,
): HostPalette | null {
	const [basePalette, setBasePalette] = useState(palette);
	useEffect(() => {
		if (!palette) return;
		if (!basePalette) setBasePalette(palette);
		else frameRef.current?.contentWindow?.postMessage(themeMessage(palette), "*");
	}, [frameRef, palette, basePalette]);
	return basePalette;
}
