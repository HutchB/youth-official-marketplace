import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { PluginFsApi } from "@vetta-org/plugin-sdk";
import en from "../../locales/en.json";

vi.mock("@vetta-org/plugin-sdk", () => ({
	useTranslation: () => ({
		locale: "en",
		t: (key: string, values?: Record<string, string | number>) => {
			let text = (en as Record<string, string>)[key] ?? key;
			for (const [name, value] of Object.entries(values ?? {})) text = text.replace(`{{${name}}}`, String(value));
			return text;
		},
	}),
	useActiveConversation: () => ({ id: "conversation-1", cwd: "/workspace" }),
}));

import { PptToolboxView } from "../features/ppt-toolbox/components/ppt-toolbox-view";
import { clearPptToolboxRuntime, setPptToolboxRuntime, type PptToolboxRuntime } from "../runtime";

const modifiedAt = new Map<string, number>();

function memoryFs(files: Record<string, string>): PluginFsApi {
	const map = new Map(Object.entries(files));
	const children = (dir: string) => {
		const prefix = `${dir.replace(/\/$/, "")}/`;
		const seen = new Map<string, boolean>();
		for (const path of map.keys()) {
			if (!path.startsWith(prefix)) continue;
			const [first, ...rest] = path.slice(prefix.length).split("/");
			if (!first) continue;
			seen.set(first, seen.get(first) || rest.length > 0);
		}
		return [...seen.entries()].map(([name, isDirectory]) => ({
			name,
			path: `${prefix}${name}`,
			isDirectory,
			size: isDirectory ? 0 : (map.get(`${prefix}${name}`)?.length ?? 0),
			modifiedAt: modifiedAt.get(`${prefix}${name}`) ?? 2000,
		}));
	};
	const api = {
		__map: map,
		readDir: async (dir: string) => children(dir),
		readFile: async (path: string) => {
			const content = map.get(path);
			if (content === undefined) throw new Error(`missing ${path}`);
			return { content, encoding: "utf8" };
		},
		readBinaryFile: async () => ({ data: "", mimeType: "image/png", size: 0 }),
		stat: async (path: string) => (map.has(path) ? { size: 0, modifiedAt: modifiedAt.get(path) ?? 2000, createdAt: 2000 } : null),
		listFilesRecursive: async (root: string) =>
			[...map.keys()]
				.filter((path) => path.startsWith(`${root}/`))
				.map((path) => ({ name: path.split("/").pop()!, path, relPath: path.slice(root.length + 1) })),
		writeFile: async (path: string, content: string) => {
			map.set(path, content);
		},
		createDirectory: async () => undefined,
	} as unknown as PluginFsApi;
	return api;
}

const root = "/workspace/projects/q4-review";
const files = {
	[`${root}/design_spec.md`]: `# Q4 Business Review\n\n| Field | Value |\n| --- | --- |\n| Project Name | Q4 Business Review |\n| Canvas Format | 16:9 |\n`,
	[`${root}/svg_output/01-cover.svg`]: `<svg viewBox="0 0 1280 720"><title>Cover</title></svg>`,
	[`${root}/notes/01-cover.md`]: "Welcome everyone.",
	[`${root}/exports/q4-review_20261221.pptx`]: "pptx",
	[`${root}/confirm_ui/recommendations.stage1.json`]: "{}",
	[`${root}/.confirm_ui.lock`]: JSON.stringify({ pid: 42, port: 5050 }),
};

let fsMap: Map<string, string> = new Map();
const notify = vi.fn();
const previewFile = vi.fn();
const openWorkspaceView = vi.fn();
const writeText = vi.fn(async (_text: string) => undefined);
const sendPrompt = vi.fn(async (_text: string, _cwd?: string) => ({ ok: true }));
Object.defineProperty(navigator, "clipboard", {
	value: { writeText },
	configurable: true,
});

beforeEach(() => {
	notify.mockClear();
	previewFile.mockClear();
	openWorkspaceView.mockClear();
	writeText.mockClear();
	sendPrompt.mockClear();
	sendPrompt.mockResolvedValue({ ok: true });
	modifiedAt.clear();
	const runtime: PptToolboxRuntime = {
		fs: memoryFs(files),
		notify,
		openWorkspaceView,
		previewFile,
		sendPrompt,
		locale: "en",
		t: (key) => key,
	};
	fsMap = (runtime.fs as unknown as { __map: Map<string, string> }).__map;
	setPptToolboxRuntime(runtime);
});

afterEach(() => {
	cleanup();
	clearPptToolboxRuntime({
		fs: memoryFs({}),
		notify,
		openWorkspaceView,
		previewFile,
		locale: "en",
		t: (key) => key,
	});
});

describe("PPT Toolkit workspace view", () => {
	it("shows the adopted design summary and stage steps when no confirmation flow ran", async () => {
		const autoRoot = "/workspace/projects/auto-deck";
		setPptToolboxRuntime({
			fs: memoryFs({
				[`${autoRoot}/design_spec.md`]: `# Auto Deck\n\n| Field | Value |\n| --- | --- |\n| Project Name | Auto Deck |\n| Canvas Format | 16:9 |\n| Target Audience | Product team |\n| Core Message / Ask / Action | Ship the new onboarding |\n`,
				[`${autoRoot}/spec_lock.md`]: "## Canvas\n- format: 16:9\n\n## Mode\n- mode: narrative\n\n## visual_style\n- visual_style: swiss-grid\n",
				[`${autoRoot}/svg_output/01-cover.svg`]: `<svg viewBox="0 0 1280 720"><title>Cover</title></svg>`,
				[`${autoRoot}/notes/01-cover.md`]: "Welcome.",
			}),
			notify,
			openWorkspaceView,
			previewFile,
			sendPrompt,
			locale: "en",
			t: (key) => key,
		});
		render(<PptToolboxView />);
		await screen.findByRole("textbox", { name: en["slides.notes"] });
		fireEvent.click(screen.getByRole("button", { name: en["summary.tab"] }));
		expect(await screen.findByText(en["confirm.auto"])).toBeTruthy();
		expect(screen.getByText("Ship the new onboarding")).toBeTruthy();
		expect(screen.getByText("Product team")).toBeTruthy();
		expect(screen.queryByText(en["confirm.pending"])).toBeNull();
		expect(screen.queryByText(en["stage.confirming"])).toBeNull();
	});

	it("shows the project, live browser service, slide and speaker notes", async () => {
		render(<PptToolboxView />);
		expect(await screen.findAllByText("Q4 Business Review")).not.toHaveLength(0);
		const link = await screen.findByRole("link", { name: en["service.title.confirming"] });
		expect(link.getAttribute("href")).toBe("http://127.0.0.1:5050");
		expect(link.getAttribute("target")).toBe("_blank");
		expect(link.getAttribute("rel")).toContain("noreferrer");
		const notes = (await screen.findByRole("textbox", { name: en["slides.notes"] })) as HTMLTextAreaElement;
		await waitFor(() => expect(notes.value).toBe("Welcome everyone."));
		expect(screen.getAllByText("Cover").length).toBeGreaterThan(0);
		expect(screen.queryByText(root)).toBeNull();
	});

	it("saves edited speaker notes and lists the export in the design summary", async () => {
		render(<PptToolboxView />);
		const notes = (await screen.findByRole("textbox", { name: en["slides.notes"] })) as HTMLTextAreaElement;
		await waitFor(() => expect(notes.value).toBe("Welcome everyone."));
		fireEvent.change(notes, { target: { value: "Updated notes." } });
		expect(screen.getByText(en["notes.unsaved"])).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: new RegExp(en["slides.notesSave"]) }));
		await waitFor(() => expect(notify).toHaveBeenCalledWith({ message: en["slides.notesSaved"], variant: "success" }));
		await waitFor(() => expect((screen.getByRole("textbox", { name: en["slides.notes"] }) as HTMLTextAreaElement).value).toBe("Updated notes."));

		fireEvent.click(screen.getByRole("button", { name: en["summary.tab"] }));
		expect(await screen.findByText("q4-review_20261221.pptx")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: `${en["exports.open"]} q4-review_20261221.pptx` }));
		expect(previewFile).toHaveBeenCalledWith(`${root}/exports/q4-review_20261221.pptx`);
	});

	it("sends a whole-slide revision prompt to the host AI", async () => {
		render(<PptToolboxView />);
		await screen.findByRole("textbox", { name: en["slides.notes"] });
		fireEvent.click(screen.getByRole("button", { name: new RegExp(en["view.edit"]) }));
		expect(await screen.findByText(en["ai.pageTitle"])).toBeTruthy();
		fireEvent.change(screen.getByRole("textbox", { name: en["ai.promptPlaceholder"] }), { target: { value: "Make the title larger" } });
		fireEvent.click(screen.getByRole("button", { name: new RegExp(en["ai.generate"]) }));
		await waitFor(() => expect(sendPrompt).toHaveBeenCalledTimes(1));
		const [prompt, cwd] = sendPrompt.mock.calls[0]!;
		expect(prompt).toContain("Q4 Business Review");
		expect(prompt).toContain("01-cover.svg");
		expect(prompt).toContain("Make the title larger");
		expect(cwd).toBe("/workspace");
		expect(notify).toHaveBeenCalledWith({ message: en["view.editSent"], variant: "success" });
	});

	it("copies a selection-scoped prompt built from the dragged region", async () => {
		render(<PptToolboxView />);
		await screen.findByRole("textbox", { name: en["slides.notes"] });
		fireEvent.click(screen.getByRole("button", { name: new RegExp(en["ai.selection"]) }));
		const overlay = await screen.findByLabelText(en["slides.selectArea"]);
		const frame = overlay.parentElement!;
		Object.defineProperty(frame, "getBoundingClientRect", {
			configurable: true,
			value: () => ({ left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0, toJSON: () => ({}) }),
		});
		fireEvent(overlay, new MouseEvent("pointerdown", { bubbles: true, cancelable: true, clientX: 10, clientY: 20 }));
		fireEvent(overlay, new MouseEvent("pointermove", { bubbles: true, cancelable: true, clientX: 60, clientY: 70 }));
		fireEvent(overlay, new MouseEvent("pointerup", { bubbles: true, cancelable: true, clientX: 60, clientY: 70 }));
		expect(await screen.findByText(en["ai.selectionTitle"])).toBeTruthy();
		fireEvent.change(screen.getByRole("textbox", { name: en["ai.promptPlaceholder"] }), { target: { value: "Replace this chart with a bar chart" } });
		fireEvent.click(screen.getByRole("button", { name: new RegExp(en["ai.send"]) }));
		await waitFor(() => expect(sendPrompt).toHaveBeenCalledTimes(1));
		const [prompt] = sendPrompt.mock.calls[0]!;
		expect(prompt).toContain("Local selection: left 10%, top 20%, width 50%, height 50%");
		expect(prompt).toContain("01-cover.svg");
		expect(prompt).toContain("Replace this chart with a bar chart");
	});

	it("opens the library overview and returns to the workspace", async () => {
		render(<PptToolboxView />);
		await screen.findByRole("textbox", { name: en["slides.notes"] });
		fireEvent.click(screen.getByRole("button", { name: new RegExp(en["top.library"]) }));
		expect(await screen.findByRole("heading", { name: en["library.title"] })).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: new RegExp(en["library.open"]) }));
		expect(await screen.findByRole("textbox", { name: en["slides.notes"] })).toBeTruthy();
	});

	it("persists a planned page draft before sending a new-page request and blocks export", async () => {
		render(<PptToolboxView />);
		await screen.findByRole("textbox", { name: en["slides.notes"] });
		fireEvent.click(screen.getByRole("button", { name: new RegExp(en["rail.addPage"]) }));
		expect(await screen.findByText(en["ai.newTitle"])).toBeTruthy();
		fireEvent.change(screen.getByRole("textbox", { name: en["ai.promptPlaceholderNew"] }), {
			target: { value: "Add a transition page summarising the roadmap" },
		});
		fireEvent.click(screen.getByRole("button", { name: new RegExp(en["ai.sendNew"]) }));
		await waitFor(() => expect(sendPrompt).toHaveBeenCalledTimes(1));
		const [prompt] = sendPrompt.mock.calls[0]!;
		expect(prompt).toContain("Add a transition page summarising the roadmap");
		expect(prompt).toContain("planned page pd_");
		expect(prompt).toContain("01 · Cover");
		const storeText = fsMap.get(`${root}/.ppt-toolbox/page-drafts.json`);
		expect(storeText).toBeTruthy();
		const store = JSON.parse(storeText!) as { drafts: Array<{ id: string; placement: { type: string; page?: string }; brief: string; status: string }> };
		expect(store.drafts).toHaveLength(1);
		expect(store.drafts[0]!.placement).toEqual({ type: "after-page", page: "01-cover.svg" });
		expect(store.drafts[0]!.brief).toBe("Add a transition page summarising the roadmap");
		expect(store.drafts[0]!.status).toBe("requested");
		await waitFor(() => expect(notify).toHaveBeenCalledWith({ message: en["view.draftSent"], variant: "success" }));
		expect(await screen.findByText(en["ai.newTitle"])).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: new RegExp(en["top.exportPptx"]) }));
		await waitFor(() => expect(notify).toHaveBeenCalledWith({ message: en["top.exportPending"], variant: "warning" }));
	});

	it("opens an existing planned page for editing and deletes it without touching slides", async () => {
		fsMap.set(
			`${root}/.ppt-toolbox/page-drafts.json`,
			JSON.stringify({
				schemaVersion: 1,
				drafts: [
					{
						id: "pd_existing",
						placement: { type: "end" },
						kind: "summary",
						brief: "Summarise the three gates",
						status: "requested",
						createdAt: "2026-12-22T00:00:00Z",
						updatedAt: "2026-12-22T00:00:00Z",
					},
				],
			}),
		);
		render(<PptToolboxView />);
		await screen.findByRole("textbox", { name: en["slides.notes"] });
		fireEvent.click(await screen.findByRole("button", { name: /Summarise the three gates/ }));
		await waitFor(() =>
			expect((screen.getByRole("textbox", { name: en["ai.promptPlaceholderNew"] }) as HTMLTextAreaElement).value).toBe("Summarise the three gates"),
		);
		fireEvent.click(screen.getByRole("button", { name: en["ai.draftDelete"] }));
		await waitFor(() => {
			const store = JSON.parse(fsMap.get(`${root}/.ppt-toolbox/page-drafts.json`) ?? "{}") as { drafts?: unknown[] };
			expect(store.drafts).toHaveLength(0);
		});
		expect(fsMap.get(`${root}/svg_output/01-cover.svg`)).toBe(files[`${root}/svg_output/01-cover.svg`]);
	});

	it("blocks export when the slides changed after the latest export", async () => {
		modifiedAt.set(`${root}/svg_output/01-cover.svg`, 3000);
		render(<PptToolboxView />);
		await screen.findByRole("textbox", { name: en["slides.notes"] });
		fireEvent.click(screen.getByRole("button", { name: new RegExp(en["top.exportPptx"]) }));
		await waitFor(() => expect(notify).toHaveBeenCalledWith({ message: en["top.exportStale"], variant: "warning" }));
	});

	it("reports a malformed draft store with its original error instead of dropping it", async () => {
		fsMap.set(`${root}/.ppt-toolbox/page-drafts.json`, "{bad");
		render(<PptToolboxView />);
		await screen.findByRole("textbox", { name: en["slides.notes"] });
		await waitFor(() => {
			expect(notify).toHaveBeenCalledWith(expect.objectContaining({
				message: en["view.draftStoreFailed"],
				variant: "error",
				error: expect.any(Error),
			}));
		});
	});

	it("keeps the presentation overlay inside the plugin workspace container", async () => {
		render(<PptToolboxView />);
		await screen.findByRole("textbox", { name: en["slides.notes"] });
		fireEvent.click(await screen.findByRole("button", { name: new RegExp(en["top.present"]) }));
		const dialog = await screen.findByRole("dialog", { name: en["top.present"] });
		expect(dialog.className).toContain("absolute");
		expect(dialog.className).not.toContain("fixed");
		expect(dialog.parentElement?.className).toContain("relative");
	});

	it("normalises slide SVG into standalone XML for data-URL preview", async () => {
		const { normalizeStandaloneSvg } = await import("../domain/svg-slide");
		const svg = normalizeStandaloneSvg('<svg viewBox="0 0 1280 720"><text>A & B &nbsp; C</text></svg>');
		expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
		expect(svg).toContain('width="1280"');
		expect(svg).toContain('height="720"');
		expect(svg).toContain("A &amp; B");
		expect(svg).toContain(" C");
	});
});
