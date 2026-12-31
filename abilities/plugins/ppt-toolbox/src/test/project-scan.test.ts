import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PluginFsApi } from "@vetta-org/plugin-sdk";
import {
	listPptProjects,
	readPptProjectDetail,
	renderSlideDataUrl,
	writeSlideNotes,
} from "../domain/project-scan";
import {
	deriveProjectStage,
	parseConfirmState,
	parseDesignSpecFacts,
	parseServiceLock,
	parseSpecLockFacts,
} from "../domain/project";
import { inlineSvgAssets, slideTitleFromSvg, svgToDataUrl } from "../domain/svg-slide";
import { confirmResultMatchesStage, waitForPptConfirmStage } from "../domain/confirm-wait";
import { clearPptToolboxRuntime, setPptToolboxRuntime, type PptToolboxRuntime } from "../runtime";
import { createPptBrowserServiceTool } from "../tools/ppt-browser-service";
import { createPptWaitConfirmationTool } from "../tools/ppt-wait-confirmation";
import { createPptShowWorkspaceTool } from "../tools/ppt-show-workspace";
import {
	announcePptToolboxRefresh,
	subscribePptToolboxRefresh,
	takePendingPptFocusRoot,
} from "../shared/events/ppt-toolbox-refresh";

interface MemFile {
	content?: string;
	base64?: string;
	modifiedAt?: number;
}

function memoryFs(files: Record<string, MemFile>): PluginFsApi {
	const normalized = new Map(Object.entries(files).map(([path, file]) => [path, file]));
	const children = (dir: string) => {
		const prefix = dir.endsWith("/") ? dir : `${dir}/`;
		const names = new Map<string, boolean>();
		for (const path of normalized.keys()) {
			if (!path.startsWith(prefix)) continue;
			const rest = path.slice(prefix.length);
			if (!rest) continue;
			const [first, ...others] = rest.split("/");
			if (!first) continue;
			names.set(first, names.get(first) || others.length > 0);
		}
		return [...names.entries()].map(([name, isDirectory]) => ({
			name,
			path: `${prefix}${name}`,
			isDirectory,
			size: isDirectory ? 0 : (normalized.get(`${prefix}${name}`)?.content?.length ?? 0),
			modifiedAt: normalized.get(`${prefix}${name}`)?.modifiedAt ?? 1000,
		}));
	};
	const api = {
		readDir: vi.fn(async (dir: string) => children(dir)),
		readFile: vi.fn(async (path: string) => {
			const file = normalized.get(path);
			if (!file || file.content === undefined) throw new Error(`missing ${path}`);
			return { content: file.content, encoding: "utf8" };
		}),
		readBinaryFile: vi.fn(async (path: string) => {
			const file = normalized.get(path);
			if (!file) throw new Error(`missing ${path}`);
			const data = file.base64 ?? Buffer.from(file.content ?? "", "utf8").toString("base64");
			return { data, mimeType: "image/png", size: data.length };
		}),
		stat: vi.fn(async (path: string) => {
			const file = normalized.get(path);
			if (file) return { size: file.content?.length ?? 0, modifiedAt: file.modifiedAt ?? 1000, createdAt: 1000 };
			if (children(path).length > 0) return { size: 0, modifiedAt: 1000, createdAt: 1000 };
			return null;
		}),
		listFilesRecursive: vi.fn(async (root: string, options?: { names?: string[] }) => {
			const wanted = new Set(options?.names ?? []);
			return [...normalized.keys()]
				.filter((path) => path.startsWith(`${root}/`))
				.map((path) => ({ name: path.split("/").pop()!, path, relPath: path.slice(root.length + 1) }))
				.filter((file) => wanted.size === 0 || wanted.has(file.name));
		}),
		writeFile: vi.fn(async (path: string, content: string) => {
			normalized.set(path, { content, modifiedAt: 9000 });
		}),
		createDirectory: vi.fn(async (dir: string) => {
			normalized.set(`${dir}/`, { modifiedAt: 9000 });
		}),
	};
	return api as unknown as PluginFsApi;
}

const designSpec = `# Q4 Review

| Field | Value |
| --- | --- |
| Project Name | Q4 Business Review |
| Canvas Format | 16:9 |
| Target Audience | Executive team |
| Core Message / Ask / Action | Growth is durable |
`;

const specLock = `## Canvas
- format: 16:9

## Mode
- mode: narrative

## visual_style
- visual_style: swiss-grid
`;

const cwd = "/workspace";
const projectRoot = "/workspace/projects/q4-review";

function sampleFiles(withResult = false, withPreview = true, withExport = true): Record<string, MemFile> {
	return {
		[`${projectRoot}/design_spec.md`]: { content: designSpec, modifiedAt: 2000 },
		[`${projectRoot}/spec_lock.md`]: { content: specLock, modifiedAt: 2100 },
		[`${projectRoot}/svg_output/01-cover.svg`]: {
			content: `<svg viewBox="0 0 1280 720"><title>Q4 Review Cover</title></svg>`,
			modifiedAt: 3000,
		},
		[`${projectRoot}/svg_output/02-chart.svg`]: {
			content: `<svg viewBox="0 0 1280 720"><text>Revenue chart</text></svg>`,
			modifiedAt: 3100,
		},
		[`${projectRoot}/notes.json`]: { content: JSON.stringify({ "01-cover.svg": "Welcome everyone.", "02-chart.svg": "Chart notes." }) },
		...((withExport
			? { [`${projectRoot}/exports/q4-review_20261221.pptx`]: { content: "pptx", modifiedAt: 4000 } }
			: {})),
		[`${projectRoot}/confirm_ui/recommendations.stage1.json`]: { content: "{}" },
		...((withResult
			? {
					[`${projectRoot}/confirm_ui/result.json`]: {
						content: JSON.stringify({
							stage: "final",
							status: "confirmed",
							audience: { value: "Executive team" },
							core_message: { value: "Growth is durable" },
							page_count: { value: "6" },
							mode: "narrative",
							visual_style: "swiss-grid",
							canvas: "16:9",
							delivery_purpose: "live-present",
							image_usage: ["AI-generated", "Product screenshot"],
							color: { palette: { background: "#F8F7F2", primary: "#1A3D6D", accent: "#F2A900" } },
							typography: { name: "Inter", heading: { latin: "Inter" }, body: { latin: "Inter" }, body_size: 24 },
						}),
					},
				}
			: {})),
		[`${projectRoot}/.confirm_ui.lock`]: { content: JSON.stringify({ pid: 42, port: 5050 }) },
		...((withPreview
			? {
					[`${projectRoot}/live_preview/lock.json`]: {
						content: JSON.stringify({ pid: 43, port: 5051, url: "http://127.0.0.1:5051" }),
					},
				}
			: {})),
	};
}

describe("domain parsing", () => {
	it("parses service locks into loopback URLs", () => {
		expect(parseServiceLock('{"pid":7,"port":5050}', "confirm")).toEqual({
			kind: "confirm",
			url: "http://127.0.0.1:5050",
			port: 5050,
			pid: 7,
			source: "confirm_ui",
		});
		expect(parseServiceLock('{"port":5052,"url":"http://127.0.0.1:5052"}', "preview")?.source).toBe("svg_editor");
		expect(parseServiceLock("not json", "confirm")).toBeUndefined();
		expect(
			parseServiceLock('{"port":5050,"url":"http://127.0.0.1:5050.evil.com/"}', "confirm")?.url,
		).toBe("http://127.0.0.1:5050");
		expect(parseServiceLock('{"port":5050,"url":"http://example.com:5050"}', "confirm")?.url).toBe(
			"http://127.0.0.1:5050",
		);
		expect(parseServiceLock('{"port":5050,"url":"http://127.0.0.1:9090"}', "confirm")?.url).toBe(
			"http://127.0.0.1:5050",
		);
	});

	it("derives confirmation phase from result/session/stage files", () => {
		expect(parseConfirmState({ stage1Text: "{}" }).phase).toBe("awaiting-stage1");
		expect(parseConfirmState({ stage1Text: "{}", stage2Text: "{}", stage3Text: "{}" }).phase).toBe("awaiting-stage3");
		expect(parseConfirmState({ resultText: '{"stage":"stage1"}' }).phase).toBe("awaiting-stage2");
		expect(parseConfirmState({ resultText: '{"stage":"stage2"}' }).phase).toBe("awaiting-stage3");
		expect(parseConfirmState({ resultText: '{"stage":"stage3"}' }).phase).toBe("awaiting-final");
		const confirmed = parseConfirmState({
			resultText: JSON.stringify({
				stage: "final",
				status: "confirmed",
				page_count: { value: "8" },
				color: { palette: { primary: "1A3D6D" } },
			}),
		});
		expect(confirmed.phase).toBe("confirmed");
		expect(confirmed.summary?.pageCount).toBe("8");
		expect(confirmed.summary?.palette).toEqual([{ role: "primary", hex: "#1A3D6D" }]);
	});

	it("parses design spec and spec lock facts and derives stages", () => {
		expect(parseDesignSpecFacts(designSpec)).toMatchObject({
			title: "Q4 Business Review",
			canvas: "16:9",
			audience: "Executive team",
		});
		expect(parseSpecLockFacts(specLock)).toMatchObject({ canvas: "16:9", mode: "narrative", visualStyle: "swiss-grid" });
		expect(
			deriveProjectStage({ hasDesignSpec: true, hasSpecLock: false, confirmPhase: "awaiting-stage1", slideCount: 0, exportCount: 0 }),
		).toBe("confirming");
		expect(
			deriveProjectStage({ hasDesignSpec: true, hasSpecLock: true, confirmPhase: "confirmed", slideCount: 2, exportCount: 0 }),
		).toBe("authoring");
		expect(
			deriveProjectStage({ hasDesignSpec: true, hasSpecLock: true, confirmPhase: "confirmed", slideCount: 2, exportCount: 1 }),
		).toBe("exported");
	});

	it("inlines relative SVG assets and extracts titles", async () => {
		const svg = `<svg viewBox="0 0 100 50"><image href="images/hero.png"/><image href="https://example.com/a.png"/><title>Hello <tspan>World</tspan></title></svg>`;
		const inlined = await inlineSvgAssets(svg, {
			resolve: async (ref: string) => (ref === "images/hero.png" ? "data:image/png;base64,AAA" : null),
		});
		expect(inlined).toContain('href="data:image/png;base64,AAA"');
		expect(inlined).toContain('href="https://example.com/a.png"');
		expect(slideTitleFromSvg(svg, "01.svg")).toBe("Hello World");
		expect(svgToDataUrl("<svg/>")).toMatch(/^data:image\/svg\+xml;base64,/);
	});
});

describe("project scanning", () => {
	it("discovers a PPT Master project, its stage, services, slides and exports", async () => {
		const fs = memoryFs(sampleFiles(false, true));
		const projects = await listPptProjects(fs, cwd);
		expect(projects).toHaveLength(1);
		const project = projects[0]!;
		expect(project.name).toBe("q4-review");
		expect(project.title).toBe("Q4 Business Review");
		expect(project.relPath).toBe("projects/q4-review");
		expect(project.stage).toBe("exported");
		expect(project.confirm.phase).toBe("awaiting-stage1");
		expect(project.services.confirm?.url).toBe("http://127.0.0.1:5050");
		expect(project.services.preview).toMatchObject({ url: "http://127.0.0.1:5051", source: "svg_editor" });
		expect(project.slides.map((slide) => slide.name)).toEqual(["01-cover.svg", "02-chart.svg"]);
		expect(project.exports[0]?.name).toBe("q4-review_20261221.pptx");
		expect(project.canvas).toBe("16:9");
		expect(project.visualStyle).toBe("swiss-grid");
		expect(project.coreMessage).toBe("Growth is durable");
		expect(project.audience).toBe("Executive team");

		const detail = await readPptProjectDetail(fs, cwd, project.root);
		expect(detail.slides.map((slide) => slide.title)).toEqual(["Q4 Review Cover", "Revenue chart"]);
		expect(detail.notes["01-cover.svg"]).toBe("Welcome everyone.");
		expect(detail.slideSvgs["01-cover.svg"]).toContain("<svg");
		const dataUrl = await renderSlideDataUrl(fs, project.root, project.slideDir, detail.slideSvgs["01-cover.svg"]!);
		expect(dataUrl).toMatch(/^data:image\/svg\+xml;base64,/);
	});

	it("decodes SVG text that the host returns base64-encoded", async () => {
		const fs = memoryFs(sampleFiles(false, true, false));
		const originalReadFile = fs.readFile.bind(fs);
		fs.readFile = async (path: string) => {
			const result = await originalReadFile(path);
			if (!path.toLowerCase().endsWith(".svg")) return result;
			return { content: Buffer.from(result.content, "utf8").toString("base64"), encoding: "base64" as const };
		};
		const detail = await readPptProjectDetail(fs, cwd, projectRoot);
		expect(detail.slides.map((slide) => slide.title)).toEqual(["Q4 Review Cover", "Revenue chart"]);
		expect(detail.slideSvgs["01-cover.svg"]).toContain("<svg");
		expect(detail.slideSvgs["01-cover.svg"]).not.toMatch(/^[A-Za-z0-9+/=]+$/);
	});

	it("reports authoring while slides exist and no export has been produced yet", async () => {
		const fs = memoryFs(sampleFiles(false, true, false));
		const [project] = await listPptProjects(fs, cwd);
		expect(project?.stage).toBe("authoring");
		expect(project?.exports).toEqual([]);
	});

	it("picks the live preview once confirmation is finished", async () => {
		const fs = memoryFs(sampleFiles(true, true));
		const [project] = await listPptProjects(fs, cwd);
		expect(project?.confirm.phase).toBe("confirmed");
		expect(project?.confirm.summary?.palette.length).toBe(3);
		expect(project?.confirm.summary?.typography).toContain("Inter");
	});

	it("scans exports from the root and custom output folders while ignoring source decks", async () => {
		const files: Record<string, MemFile> = {
			...sampleFiles(false, false, false),
			[`${projectRoot}/q4-review.pptx`]: { content: "root deck", modifiedAt: 4500 },
			[`${projectRoot}/deliverables/q4-review-final.pptx`]: { content: "final deck", modifiedAt: 5000 },
			[`${projectRoot}/sources/imported-template.pptx`]: { content: "source", modifiedAt: 6000 },
		};
		const [project] = await listPptProjects(memoryFs(files), cwd);
		expect(project?.exports.map((entry) => entry.name)).toEqual(["q4-review-final.pptx", "q4-review.pptx"]);
	});

	it("discovers a project folder whose only artifact is a PPTX", async () => {
		const files: Record<string, MemFile> = {
			["/workspace/projects/deck-only/final.pptx"]: { content: "deck", modifiedAt: 4200 },
		};
		const projects = await listPptProjects(memoryFs(files), cwd);
		expect(projects.map((project) => project.relPath)).toEqual(["projects/deck-only"]);
		expect(projects[0]?.stage).toBe("exported");
	});

	it("keeps a project that is waiting for browser confirmation", async () => {
		const projects = await listPptProjects(
			memoryFs({ [`${projectRoot}/confirm_ui/recommendations.stage1.json`]: { content: "{}" } }),
			cwd,
		);
		expect(projects).toHaveLength(1);
		expect(projects[0]?.confirm.phase).toBe("awaiting-stage1");
		expect(projects[0]?.stage).toBe("confirming");
	});

	it("ignores bundled skill templates and schemas when discovering projects", async () => {
		const files: Record<string, MemFile> = {
			...sampleFiles(false, false),
			["/workspace/abilities/plugins/ppt-toolbox/agent/skills/ppt-master/templates/brands/anthropic/templates/design_spec.md"]: {
				content: "# Anthropic Brand Specification\n",
			},
			["/workspace/abilities/plugins/ppt-toolbox/agent/skills/ppt-master/templates/scaffolds/deck/exports/demo.pptx"]: {
				content: "template",
			},
			["/workspace/schemas/design_spec.md"]: { content: "# Schema sample\n" },
		};
		const projects = await listPptProjects(memoryFs(files), cwd);
		expect(projects.map((project) => project.root)).toEqual([projectRoot]);
	});

	it("writes speaker notes to the existing notes format", async () => {
		const jsonFs = memoryFs(sampleFiles(false, false));
		await writeSlideNotes(jsonFs, projectRoot, "01-cover.svg", "Updated welcome.");
		const jsonWritten = await jsonFs.readFile(`${projectRoot}/notes.json`);
		expect(JSON.parse(jsonWritten.content)["01-cover.svg"]).toBe("Updated welcome.");
		expect(JSON.parse(jsonWritten.content)["02-chart.svg"]).toBe("Chart notes.");

		const mdFiles: Record<string, MemFile> = {
			[`${projectRoot}/design_spec.md`]: { content: designSpec },
			[`${projectRoot}/svg_output/01-cover.svg`]: { content: `<svg viewBox="0 0 1280 720"><title>Cover</title></svg>` },
			[`${projectRoot}/notes/01-cover.md`]: { content: "Old notes." },
		};
		const mdFs = memoryFs(mdFiles);
		await writeSlideNotes(mdFs, projectRoot, "01-cover.svg", "New notes.");
		expect((await mdFs.readFile(`${projectRoot}/notes/01-cover.md`)).content).toBe("New notes.\n");
	});

	it("records each slide's intrinsic aspect ratio in the detail", async () => {
		const fs = memoryFs({
			...sampleFiles(false, false),
			[`${projectRoot}/svg_output/03-portrait.svg`]: {
				content: `<svg viewBox="0 0 720 1080"><title>Portrait</title></svg>`,
			},
		});
		const detail = await readPptProjectDetail(fs, cwd, projectRoot);
		expect(detail.slides.find((slide) => slide.name === "01-cover.svg")?.aspectRatio).toBeCloseTo(16 / 9);
		expect(detail.slides.find((slide) => slide.name === "03-portrait.svg")?.aspectRatio).toBeCloseTo(2 / 3);
	});
});

describe("browser service and workspace tools", () => {
	const openWorkspaceView = vi.fn();
	const notify = vi.fn();
	const previewFile = vi.fn();

	function setRuntime(fs: PluginFsApi) {
		const runtime: PptToolboxRuntime = {
			fs,
			notify,
			openWorkspaceView,
			previewFile,
			locale: "en",
			t: (key) => key,
		};
		setPptToolboxRuntime(runtime);
		return runtime;
	}

	beforeEach(() => {
		openWorkspaceView.mockClear();
		notify.mockClear();
		previewFile.mockClear();
		setRuntime(memoryFs(sampleFiles(false, false)));
	});

	afterEach(() => {
		vi.useRealTimers();
		clearPptToolboxRuntime({
			fs: memoryFs({}),
			notify,
			openWorkspaceView,
			previewFile,
			locale: "en",
			t: (key) => key,
		});
	});

	it("reports the confirmation URL without opening the browser itself", async () => {
		const tool = createPptBrowserServiceTool();
		const result = (await tool.handler({
			session: { cwd },
			trigger: { input: { project: "q4-review" } },
		})) as Record<string, unknown> & { ok: boolean; url: string; service: string; userMessage: string; instructions: string };
		expect(result.ok).toBe(true);
		expect(result.service).toBe("confirm");
		expect(result.url).toBe("http://127.0.0.1:5050");
		expect(result.userMessage).toContain("http://127.0.0.1:5050");
		expect(result.instructions).toContain("ppt_wait_confirmation");
		expect(result.awaitingStage).toBe("stage1");
		expect(result).not.toHaveProperty("opened");
		expect(result).not.toHaveProperty("autoResume");
		expect(openWorkspaceView).not.toHaveBeenCalled();
		expect(notify).not.toHaveBeenCalled();
	});

	it("rejects with a clear error when no browser service is running", async () => {
		setRuntime(memoryFs({ [`${projectRoot}/design_spec.md`]: { content: designSpec } }));
		const tool = createPptBrowserServiceTool();
		await expect(
			tool.handler({
				session: { cwd },
				trigger: { input: { project: "q4-review" } },
			}),
		).rejects.toThrow(/No confirmation or live-preview browser service is running/);
	});

	it("keeps the session waiting inside the tool until the stage is confirmed", async () => {
		vi.useFakeTimers();
		const fs = memoryFs(sampleFiles(false, false));
		setRuntime(fs);
		const tool = createPptWaitConfirmationTool();
		const pending = tool.handler({
			session: { cwd },
			trigger: { input: { project: "q4-review" } },
		});
		await vi.advanceTimersByTimeAsync(0);
		await fs.writeFile(
			`${projectRoot}/confirm_ui/result.json`,
			JSON.stringify({ stage: "stage1", status: "stage1-confirmed" }),
		);
		await vi.advanceTimersByTimeAsync(1100);
		const result = (await pending) as {
			ok: boolean;
			status: string;
			stage: string;
			instructions: string;
		};
		expect(result.ok).toBe(true);
		expect(result.status).toBe("confirmed");
		expect(result.stage).toBe("stage1");
		expect(result.instructions).toContain("recommendations.stage2.json");
		expect(result.instructions).toContain("ppt_wait_confirmation");
		expect(result.instructions).toContain("Never use terminal --wait / --wait-only");
	});

	it("waits for the upstream v8 two-stage final result and returns final instructions", async () => {
		vi.useFakeTimers();
		const fs = memoryFs({
			...sampleFiles(false, false),
			[`${projectRoot}/confirm_ui/recommendations.stage2.json`]: { content: "{}" },
			[`${projectRoot}/confirm_ui/result.json`]: {
				content: JSON.stringify({ stage: "stage1", status: "stage1-confirmed" }),
			},
		});
		setRuntime(fs);
		const tool = createPptWaitConfirmationTool();
		const pending = tool.handler({
			session: { cwd },
			trigger: { input: { project: "q4-review" } },
		});
		await vi.advanceTimersByTimeAsync(0);
		await fs.writeFile(
			`${projectRoot}/confirm_ui/result.json`,
			JSON.stringify({ stage: "final", status: "confirmed" }),
		);
		await vi.advanceTimersByTimeAsync(1100);
		const result = (await pending) as {
			ok: boolean;
			status: string;
			stage: string;
			instructions: string;
		};
		expect(result.ok).toBe(true);
		expect(result.status).toBe("confirmed");
		expect(result.stage).toBe("final");
		expect(result.instructions).toContain("--shutdown");
	});

	it("returns a timeout result instead of blocking terminal hosts", async () => {
		vi.useFakeTimers();
		const fs = memoryFs(sampleFiles(false, false));
		setRuntime(fs);
		const tool = createPptWaitConfirmationTool();
		const pending = tool.handler({
			session: { cwd },
			trigger: { input: { project: "q4-review", timeoutSeconds: 30 } },
		});
		await vi.advanceTimersByTimeAsync(30_000);
		const result = (await pending) as { ok: boolean; status: string; stage: string; instructions: string };
		expect(result.ok).toBe(false);
		expect(result.status).toBe("timeout");
		expect(result.stage).toBe("stage1");
		expect(result.instructions).toContain("still open");
		expect(result.instructions).toContain("Do not switch to terminal --wait");
	});

	it("polls result.json again on the next interval when the first read is empty", async () => {
		let now = 0;
		const fs = memoryFs({});
		const outcome = waitForPptConfirmStage(fs, projectRoot, "stage1", {
			timeoutMs: 5000,
			pollIntervalMs: 1000,
			now: () => now,
			sleep: async (ms) => {
				now += ms;
				await fs.writeFile(
					`${projectRoot}/confirm_ui/result.json`,
					JSON.stringify({ stage: "stage1", status: "stage1-confirmed" }),
				);
			},
		});
		await expect(outcome).resolves.toEqual({ status: "confirmed" });
		expect(now).toBe(1000);
	});

	it("returns alreadyConfirmed when the final confirmation is already saved", async () => {
		setRuntime(memoryFs(sampleFiles(true, false)));
		const tool = createPptWaitConfirmationTool();
		const result = (await tool.handler({
			session: { cwd },
			trigger: { input: { project: "q4-review" } },
		})) as { ok: boolean; status: string; stage: string; alreadyConfirmed?: boolean; instructions: string };
		expect(result.ok).toBe(true);
		expect(result.status).toBe("confirmed");
		expect(result.stage).toBe("final");
		expect(result.alreadyConfirmed).toBe(true);
		expect(result.instructions).toContain("--shutdown");
	});

	it("rejects when the project has no active confirmation stage", async () => {
		setRuntime(memoryFs({ [`${projectRoot}/design_spec.md`]: { content: designSpec } }));
		const tool = createPptWaitConfirmationTool();
		await expect(
			tool.handler({
				session: { cwd },
				trigger: { input: { project: "q4-review" } },
			}),
		).rejects.toThrow(/No confirmation stage is awaiting submission/);
	});

	it("exposes planned drafts, stale exports and an interrupted materialize journal", async () => {
		const files: Record<string, MemFile> = {
			...sampleFiles(),
			[`${projectRoot}/.ppt-toolbox/page-drafts.json`]: {
				content: JSON.stringify({
					schemaVersion: 1,
					drafts: [
						{
							id: "pd_1",
							placement: { type: "after-page", page: "01-cover.svg" },
							kind: "compare",
							brief: "Add a comparison page",
							status: "requested",
							createdAt: 1000,
							updatedAt: 5000,
						},
					],
				}),
			},
			[`${projectRoot}/.ppt-toolbox/materialize-journal.json`]: { content: "{}" },
		};
		const [project] = await listPptProjects(memoryFs(files), cwd);
		expect(project!.drafts).toHaveLength(1);
		expect(project!.drafts[0]!.brief).toBe("Add a comparison page");
		expect(project!.exportStale).toBe(true);
		expect(project!.materializePending).toBe(true);
		expect(project!.slides).toHaveLength(2);
	});

	it("recognizes the final confirmation result", () => {
		expect(confirmResultMatchesStage('{"stage":"stage1","status":"stage1-confirmed"}', "stage1")).toBe(true);
		expect(confirmResultMatchesStage('{"stage":"stage2","status":"stage2-confirmed"}', "stage2")).toBe(true);
		expect(confirmResultMatchesStage('{"stage":"final","status":"confirmed"}', "final")).toBe(true);
		expect(confirmResultMatchesStage('{"stage":"final","status":"confirmed"}', "stage2")).toBe(true);
		expect(confirmResultMatchesStage('{"stage":"stage3","status":"confirmed"}', "final")).toBe(false);
		expect(confirmResultMatchesStage("not json", "stage1")).toBe(false);
	});

	it("opens the workspace view focused on the project", async () => {
		const tool = createPptShowWorkspaceTool();
		const result = (await tool.handler({
			session: { cwd },
			trigger: { input: {} },
		})) as { ok: boolean; viewId: string };
		expect(result.ok).toBe(true);
		expect(result.viewId).toBe("deckboard");
		expect(openWorkspaceView).toHaveBeenCalled();
		expect(takePendingPptFocusRoot()).toBe(projectRoot);
	});

	it("delivers a refresh announcement exactly once per subscriber", () => {
		let refreshes = 0;
		const unsubscribe = subscribePptToolboxRefresh(() => {
			refreshes += 1;
		});
		try {
			announcePptToolboxRefresh("test");
			expect(refreshes).toBe(1);
		} finally {
			unsubscribe();
		}
		announcePptToolboxRefresh("test");
		expect(refreshes).toBe(1);
	});
});
