import type { PluginFsApi } from "@vetta-org/plugin-sdk";
import { joinPath } from "./files";
import { CONFIRM_DIR, type PptConfirmState } from "./project";

export type ConfirmWaitStage = "stage1" | "stage2" | "final";

export const DEFAULT_CONFIRM_WAIT_MS = 15 * 60 * 1000;
export const CONFIRM_POLL_INTERVAL_MS = 1000;

export interface ConfirmWaitOptions {
	timeoutMs?: number;
	pollIntervalMs?: number;
	now?: () => number;
	sleep?: (ms: number) => Promise<void>;
}

export interface ConfirmWaitOutcome {
	status: "confirmed" | "timeout";
	/** The awaited stage completed the final confirmation (upstream v8 two-stage contract). */
	final?: true;
}

/**
 * The stage whose result will arrive next. `activeStage` is the stage being
 * awaited, so stage 3 corresponds to the final confirmation result.
 */
export function confirmWaitStageFor(confirm: PptConfirmState): ConfirmWaitStage | undefined {
	if (confirm.phase === "confirmed") return undefined;
	if (confirm.activeStage === 1) return "stage1";
	if (confirm.activeStage === 2) return "stage2";
	if (confirm.activeStage === 3) return "final";
	return undefined;
}

function parseResultStatus(text: string | undefined): { stage?: string; status?: string } | null {
	if (!text) return null;
	try {
		const parsed: unknown = JSON.parse(text);
		if (!parsed || typeof parsed !== "object") return null;
		const record = parsed as Record<string, unknown>;
		return {
			stage: typeof record.stage === "string" ? record.stage : undefined,
			status: typeof record.status === "string" ? record.status : undefined,
		};
	} catch {
		return null;
	}
}

export function confirmResultMatchesStage(text: string | undefined, stage: ConfirmWaitStage): boolean {
	const result = parseResultStatus(text);
	if (!result) return false;
	if (stage === "final") return result.stage === "final" && result.status === "confirmed";
	if (stage === "stage1") return result.stage === "stage1" && result.status === "stage1-confirmed";
	// Upstream v8 uses two confirmation stages: Stage 2 submits the final result directly.
	if (result.stage === "final" && result.status === "confirmed") return true;
	return result.stage === "stage2" && result.status === "stage2-confirmed";
}

async function readResultText(fs: PluginFsApi, path: string): Promise<string | undefined> {
	try {
		const file = await fs.readFile(path);
		return file.content || undefined;
	} catch {
		return undefined;
	}
}

/**
 * Wait inside the plugin tool handler for the user to submit the current stage
 * on the browser confirmation page. This keeps the Youth conversation alive
 * without a long-blocking terminal command.
 */
export async function waitForPptConfirmStage(
	fs: PluginFsApi,
	root: string,
	stage: ConfirmWaitStage,
	options: ConfirmWaitOptions = {},
): Promise<ConfirmWaitOutcome> {
	const timeoutMs = options.timeoutMs ?? DEFAULT_CONFIRM_WAIT_MS;
	const pollIntervalMs = options.pollIntervalMs ?? CONFIRM_POLL_INTERVAL_MS;
	const now = options.now ?? Date.now;
	const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
	const deadline = now() + timeoutMs;
	const resultPath = joinPath(root, CONFIRM_DIR, "result.json");

	while (true) {
		const text = await readResultText(fs, resultPath);
		if (confirmResultMatchesStage(text, stage)) {
			const result = parseResultStatus(text);
			const final = stage === "final" || (result?.stage === "final" && result.status === "confirmed");
			return final ? { status: "confirmed", final: true } : { status: "confirmed" };
		}
		const remaining = deadline - now();
		if (remaining <= 0) return { status: "timeout" };
		await sleep(Math.min(pollIntervalMs, remaining));
	}
}
