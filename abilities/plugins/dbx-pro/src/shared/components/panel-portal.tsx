/**
 * 面板内浮层 portal — 把模态遮罩挂到本插件根（.dbx-root）而不是局部滚动容器。
 *
 * 弹窗/遮罩如果渲染在结果网格等带 `relative` 的局部容器里，absolute 遮罩只会盖住
 * 那一小块区域，dialog 也会在小容器里被裁切。portal 到 .dbx-root 后：
 * - 遮罩覆盖整个插件面板（不越出到宿主窗口）；
 * - 浮层能继承 .dbx-root 上的主题变量（--dbx-*）。
 * 找不到 .dbx-root（组件单测独立渲染）时回退为原地渲染，保持测试可查询。
 */

import { useLayoutEffect, useRef, useState, type JSX, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function PanelPortal({ children }: { children: ReactNode }): JSX.Element {
	const anchorRef = useRef<HTMLSpanElement>(null);
	const [target, setTarget] = useState<HTMLElement | null>(null);

	// 用 layout effect 同步挂载目标，避免首帧在局部容器里闪一下再跳走。
	useLayoutEffect(() => {
		const root = anchorRef.current?.closest<HTMLElement>(".dbx-root") ?? null;
		setTarget(root);
	}, []);

	return (
		<>
			<span ref={anchorRef} style={{ display: "none" }} aria-hidden="true" />
			{target ? createPortal(children, target) : children}
		</>
	);
}