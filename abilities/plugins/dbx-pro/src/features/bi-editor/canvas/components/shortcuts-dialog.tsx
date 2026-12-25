/**
 * shortcuts-dialog.tsx — 画布快捷键速查表（顶栏 ⌘/ 打开）。
 *
 * 这里只列**已经实现**的按键：node-graph.tsx 的 window keydown（框选/删除/复制粘贴/
 * 停用/网格/适配视图/取消选中）+ editor-toolbar.tsx 的 ⌘S / ⌘R / ⌘[ / 撤销重做。
 * 不给规划中的功能占位，免得用户按了没反应。
 *
 * 对齐设计稿 frames/editor.tsx 的浮层形态：scrim + 居中卡片，Esc / 点遮罩关闭。
 */

import { type JSX } from "react";
import { Icon } from "../../shared/components/ui/icon";
import { DbxDialog } from "../../../../shared/components/dbx-dialog";

interface ShortcutRow {
	keys: string[];
	label: string;
}

interface ShortcutGroup {
	title: string;
	icon: string;
	rows: ShortcutRow[];
}

const GROUPS: ShortcutGroup[] = [
	{
		title: "画布",
		icon: "icon-[lucide--move]",
		rows: [
			{ keys: ["拖拽节点"], label: "移动节点（按网格步长吸附）" },
			{ keys: ["Alt", "拖拽"], label: "从原节点克隆一份新的" },
			{ keys: ["拖拽插槽"], label: "从输出圆点连到输入圆点" },
			{ keys: ["空白拖拽"], label: "框选多个节点" },
			{ keys: ["滚轮"], label: "平移画布" },
			{ keys: ["⌘", "滚轮"], label: "以指针为中心缩放（25%–250%）" },
			{ keys: ["双击空白"], label: "在落点添加节点" },
		],
	},
	{
		title: "编辑",
		icon: "icon-[lucide--copy]",
		rows: [
			{ keys: ["⌘", "Z"], label: "撤销" },
			{ keys: ["⇧⌘", "Z"], label: "重做（Windows 也可用 ⌘Y）" },
			{ keys: ["⌘", "C"], label: "复制选中节点（含两者之间的连线）" },
			{ keys: ["⌘", "V"], label: "粘贴到原位偏移 24px 处" },
			{ keys: ["⌘", "D"], label: "原地复制选中节点" },
			{ keys: ["⌘", "M"], label: "停用 / 启用选中节点" },
			{ keys: ["⌘", "A"], label: "全选节点" },
			{ keys: ["Delete"], label: "删除选中节点及其连线" },
		],
	},
	{
		title: "运行与视图",
		icon: "icon-[lucide--circle-play]",
		rows: [
			{ keys: ["⌘", "R"], label: "运行全部节点（跳过节）" },
			{ keys: ["⌘", "S"], label: "保存画布" },
			{ keys: ["G"], label: "网格吸附开 / 关" },
			{ keys: ["Home"], label: "适配视图（有选中则聚焦选中节点）" },
			{ keys: ["Esc"], label: "取消选中 / 关闭右键菜单与浮层" },
			{ keys: ["⌘", "["], label: "返回 BI 数据资产" },
		],
	},
];

export function ShortcutsDialog({ onClose }: { onClose: () => void }): JSX.Element {
	return (
		<DbxDialog
			title="画布快捷键"
			icon="keyboard"
			size="wide"
			onClose={onClose}
		>
			<div
				className="grid gap-4"
				style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 190px), 1fr))" }}
			>
				{GROUPS.map((group) => (
					<div key={group.title} className="flex flex-col gap-1.5">
						<div className="flex items-center gap-1.5">
							<Icon name={group.icon} className="size-3 text-muted" />
							<span className="text-[11px] font-medium text-muted">{group.title}</span>
						</div>
						{group.rows.map((row) => (
							<div key={row.label} className="flex flex-col gap-0.5">
								<span className="flex flex-wrap items-center gap-0.5">
									{row.keys.map((k, i) => (
										<span key={`${k}-${i}`} className="flex items-center gap-0.5">
											<span className="rounded-[4px] border border-border bg-surface px-1 py-px font-mono text-[10px] leading-4 text-surface-foreground">
												{k}
											</span>
											{i < row.keys.length - 1 ? (
												<span className="font-mono text-[10px] text-faint">+</span>
											) : null}
										</span>
									))}
								</span>
								<span className="text-[11px] text-faint">{row.label}</span>
							</div>
						))}
					</div>
				))}
			</div>

			<div className="mt-3 flex items-center gap-1 border-t border-border pt-2">
				<Icon name="icon-[lucide--keyboard]" className="size-3 shrink-0 text-faint" />
				<span className="text-[10px] text-faint">
					Windows / Linux 上 ⌘ 即 Ctrl；文本框聚焦时 ⌘Z 交给输入框自己处理。
				</span>
			</div>
		</DbxDialog>
	);
}
