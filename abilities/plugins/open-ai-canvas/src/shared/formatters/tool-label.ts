/**
 * 工具名的界面文案。
 *
 * 工具名是稳定标识（`add_node`），中文/英文标签在语言目录里（`card.tool.<name>`）。
 * 缺译时回落到工具名本身——那比显示一个 `card.tool.foo` 的 key 更能说明发生了什么。
 */
export function toolLabel(t: (key: string) => string, tool: string): string {
	const key = `card.tool.${tool}`;
	const value = t(key);
	return value === key ? tool : value;
}
