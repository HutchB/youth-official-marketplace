/**
 * 能力详情页的「打开工作台」入口回归。
 * - 已安装且启用时，点击按钮调用 onOpen（宿主注册时接到 openWorkspaceView）；
 * - 文案明确给出左侧菜单、输入栏与顶栏三个入口位置；
 * - 插件未启用时按钮禁用且不触发导航。
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@vetta-org/plugin-sdk", () => ({
	useTranslation: () => ({ t: (key: string) => key, locale: "zh" }),
}));

vi.mock("@vetta-org/ui", () => ({
	cn: (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(" "),
	Button: ({ children, ...props }: Record<string, unknown>) => (
		<button type="button" {...props}>
			{children as never}
		</button>
	),
}));

const { AbilityWorkbenchEntry } = await import("../features/ability-detail/ability-workbench-entry");

afterEach(cleanup);

describe("AbilityWorkbenchEntry", () => {
	it("renders entry hints and opens the workspace view on click", () => {
		const onOpen = vi.fn();
		render(<AbilityWorkbenchEntry installed enabled onOpen={onOpen} />);
		expect(screen.getByText("abilityEntry.title")).toBeTruthy();
		expect(screen.getByText("abilityEntry.hint")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: /abilityEntry\.open/ }));
		expect(onOpen).toHaveBeenCalledTimes(1);
	});

	it("disables the button when the plugin is not enabled", () => {
		const onOpen = vi.fn();
		render(<AbilityWorkbenchEntry installed enabled={false} onOpen={onOpen} />);
		const button = screen.getByRole("button", { name: /abilityEntry\.disabled/ }) as HTMLButtonElement;
		expect(button.disabled).toBe(true);
		fireEvent.click(button);
		expect(onOpen).not.toHaveBeenCalled();
	});
});
