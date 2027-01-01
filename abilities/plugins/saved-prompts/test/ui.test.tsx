import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LibraryView } from "../src/LibraryView";
import { PromptPanel } from "../src/PromptPanel";
import { PromptPicker } from "../src/PromptPicker";
import { fileWith, startHost } from "./host";

const FILE = fileWith({ title: "Plan", content: "Plan first" }, { title: "Tests", content: "Add tests" });
const library = (params = {}) => <LibraryView pluginId="saved-prompts" viewId="library" params={params} />;

describe("composer button", () => {
	it("inserts the prompt chosen with the keyboard below the draft", async () => {
		const { host } = await startHost({ file: FILE, draft: "Fix login" });
		const close = vi.fn();
		render(<PromptPicker close={close} />);
		await userEvent.type(screen.getByRole("combobox"), "{ArrowDown}{Enter}");
		expect(host.draft).toBe("Fix login\n\nAdd tests");
		expect(close).toHaveBeenCalledOnce();
	});

	it("saves the draft once", async () => {
		const { store } = await startHost({ draft: "Check the logs" });
		for (let time = 0; time < 2; time++) {
			const view = render(<PromptPicker close={() => {}} />);
			await userEvent.click(screen.getByRole("button", { name: "Save current draft" }));
			view.unmount();
		}
		expect(store.getState().prompts.map((prompt) => prompt.title)).toEqual(["Check the logs"]);
	});
});

describe("side panel", () => {
	it("inserts on click, and copies when no composer is open", async () => {
		const user = userEvent.setup();
		const { host } = await startHost({ file: FILE });
		const view = render(<PromptPanel />);
		await user.click(screen.getByRole("button", { name: /Plan first/ }));
		expect(host.draft).toBe("Plan first");
		view.unmount();

		const other = await startHost({ file: FILE, composer: false });
		render(<PromptPanel />);
		await user.click(screen.getByRole("button", { name: /Add tests/ }));
		await waitFor(() => expect(other.host.notify).toHaveBeenCalledOnce());
		expect(await navigator.clipboard.readText()).toBe("Add tests");
	});
});

describe("library page", () => {
	it("creates, edits and deletes a prompt", async () => {
		const user = userEvent.setup();
		const { saved } = await startHost({ file: FILE });
		render(library());
		await user.click(screen.getByRole("button", { name: "New prompt" }));
		await user.type(screen.getByLabelText("Prompt"), "Be brief");
		await user.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(saved()[0]).toMatchObject({ title: "Be brief", content: "Be brief" }));

		await user.click(screen.getByRole("button", { name: "Edit Be brief" }));
		await user.clear(screen.getByLabelText("Name"));
		await user.type(screen.getByLabelText("Name"), "Short");
		await user.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(saved()[0].title).toBe("Short"));

		const card = screen.getByText("Short").closest("li") as HTMLElement;
		await user.click(within(card).getByRole("button", { name: "More" }));
		await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
		await user.click(screen.getByRole("button", { name: "Delete" }));
		await waitFor(() => expect(saved()).toHaveLength(2));
	});

	it("lets several suggestions be added in a row", async () => {
		const { store } = await startHost();
		render(library());
		await userEvent.click(screen.getByRole("button", { name: "Add Plan first" }));
		await userEvent.click(screen.getByRole("button", { name: "Add Add tests" }));
		expect(store.getState().prompts).toHaveLength(2);
		expect(screen.queryByRole("button", { name: "Add Plan first" })).toBeNull();
	});

	it("opens the prompt another surface asked for", async () => {
		await startHost({ file: FILE });
		render(library({ edit: "Tests" }));
		expect(await screen.findByLabelText("Prompt")).toHaveProperty("value", "Add tests");
	});
});
