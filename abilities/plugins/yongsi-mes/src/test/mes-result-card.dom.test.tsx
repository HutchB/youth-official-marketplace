// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CardDescriptor } from "@vetta-org/plugin-sdk";
import type { MesToolOutcome } from "../domain/tool-results.js";
import { MesResultCard } from "../features/message-card/components/mes-result-card.js";
import type { MesUiDeps } from "../shared/plugin-deps.js";

afterEach(cleanup);

const outcome = {
	ok: true,
	tool: "query_stock",
	action: "query",
	data: { rows: [{ id: 1 }, { id: 2 }] },
} as unknown as MesToolOutcome;

function renderCard() {
	const openWorkspaceView = vi.fn();
	const deps = {
		runtime: { results: { get: () => outcome } },
		t: (key: string, params?: Record<string, string | number>) => (params ? `${key}${JSON.stringify(params)}` : key),
		notify: vi.fn(),
		ui: { openWorkspaceView },
	} as unknown as MesUiDeps;
	const descriptor = { payload: { resultId: "result-1" } } as unknown as CardDescriptor;
	render(<MesResultCard descriptor={descriptor} pending={false} deps={deps} />);
	return { openWorkspaceView };
}

describe("MesResultCard", () => {
	it("puts the open-workbench action on the tool header row instead of a separate footer line", () => {
		renderCard();
		const button = screen.getByText("cards.open").closest("button") as HTMLButtonElement;
		expect(button).toBeTruthy();
		// 与工具名/徽标/行数同一行：最近的可点击父级就是 header 行
		const row = button.parentElement as HTMLElement;
		expect(row.textContent).toContain("query_stock");
		expect(row.textContent).toContain("cards.rows");
	});

	it("opens the MES workbench when the header action is clicked", () => {
		const { openWorkspaceView } = renderCard();
		fireEvent.click(screen.getByText("cards.open"));
		expect(openWorkspaceView).toHaveBeenCalledWith("workbench");
	});
});
