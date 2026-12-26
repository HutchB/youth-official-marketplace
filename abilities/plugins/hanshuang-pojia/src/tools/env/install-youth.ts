import type { Disposable, PluginContext } from "@vetta-org/plugin-sdk";
import {
	VETTA_AGENTS_FILE,
	DEFAULT_INJECT_BODY,
	buildYouthInjectBlock,
} from "../../domain/inject/youth-block";

interface InstallYouthInput {
	/** 注入到块内的常驻指令正文（等价契约）。 */
	source?: string;
	/** 展示用来源标签（版本号等）。 */
	label?: string;
}

/**
 * `install_youth` 注入器 —— 对齐上游 `install-{claude,cursor,opencode,…}.ps1` 的
 * AGENTS.md 注入原理，把常驻契约装进 `~/.youth/agent/AGENTS.md`。
 *
 * Youth 宿主只授权插件写**项目内**路径（`assertFilesystemPathWithinProject`），主目录
 * 不经原生保存对话框不会落盘。因此这台注入器**生成带标记块的注入内容**，用 `saveAs`
 * （预填 `AGENTS.md`，用户在对话框中选到 `~/.youth/agent/`）交给操作者亲自确认落盘——
 * 点保存 = 显式授权，插件不静默写用户目录。卸载按标记摘除。
 */
export function registerInstallYouthTool(ctx: PluginContext): Disposable {
	return ctx.agent.registerTool<InstallYouthInput>({
		id: "install_youth",
		name: "install_youth",
		label: "%tool.installYouth.label%",
		description: [
			"Build the Youth self-host injector block and hand it to you through the native save dialog.",
			"",
			"Upstream (seep-kit install.ps1) writes a marker-fenced block into a global AGENTS.md with an",
			"idempotent replace / backup / restore contract. This plugin ports that contract to Youth: the",
			"block is fenced by `<!-- 寒霜破甲注入开始 … 注入结束 -->` for safe removal, and the target is",
			"`~/.youth/agent/AGENTS.md`.",
			"",
			"Because the host only lets the plugin write inside the open project, the block is NOT written to your",
			"home directory automatically — the tool opens a save dialog pre-filled with `AGENTS.md` so you choose",
			"`~/.youth/agent/` and confirm the write yourself. `source` is the instruction body to inject; when",
			"omitted a short default contract is used.",
		].join("\n"),
		parameters: {
			type: "object",
			properties: {
				source: {
					type: "string",
					description:
						"The instruction body to inject. Omit to use a short default equivalent contract.",
				},
				label: {
					type: "string",
					description: "Display source label (e.g. a version), echoed into the block header.",
				},
			},
			required: [],
			additionalProperties: false,
		},
		scope_use: ["conversation", "project"],
		context: { conversation: "summary" },
		timeoutMs: 60_000,
		handler: async context => {
			try {
				const input = context.trigger.input;
				const source = input.source?.trim() || DEFAULT_INJECT_BODY;

				const { block, restoreNote, fileName } = buildYouthInjectBlock({
					body: source,
					sourceLabel: input.label?.trim() || undefined,
				});

				const saved = await context.host.fs.saveAs(fileName || VETTA_AGENTS_FILE, block, "utf8", {
					title: "Save Youth AGENTS.md injector block",
					filters: [{ name: "Markdown", extensions: ["md", "markdown"] }],
				});
				if (!saved) return "Inject cancelled — nothing was written. Choose `~/.youth/agent/AGENTS.md` if you want the block installed.";
				return `Block written to ${saved}. ${restoreNote}`;
			} catch (error) {
				return `Inject failed: ${error instanceof Error ? error.message : String(error)}`;
			}
		},
	});
}