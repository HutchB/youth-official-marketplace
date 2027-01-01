import { ZodError } from "zod";
import { redactText } from "./redaction";

export const FAILURE_KINDS = [
	"not-installed",
	"disabled",
	"not-authenticated",
	"forbidden",
	"not-found",
	"rate-limited",
	"network",
	"timeout",
	"unexpected-data",
	"failed",
] as const;
export type VercelFailureKind = (typeof FAILURE_KINDS)[number];

/** A Vercel CLI problem the interface can explain. `detail` is what the CLI said, with secrets hidden. */
export class VercelFailure extends Error {
	readonly detail: string;

	constructor(
		readonly kind: VercelFailureKind,
		detail = "",
	) {
		const safe = redactText(detail.trim()).slice(0, 2_000);
		super(safe || kind);
		this.name = "VercelFailure";
		this.detail = safe;
	}
}

const BY_OUTPUT: Array<[VercelFailureKind, RegExp]> = [
	["not-authenticated", /no existing credentials|vercel login|token[^\n]*not valid|not authenticated|\(401\)/iu],
	["rate-limited", /\(429\)|rate limit|too many requests/iu],
	["forbidden", /\(403\)|not authorized|forbidden|do(?:es)?(?: not|n't) have (?:permission|access)/iu],
	["not-found", /\(404\)|not found|can't find|could not find/iu],
	["network", /ENOTFOUND|ECONN(?:REFUSED|RESET)|ETIMEDOUT|EAI_AGAIN|fetch failed|network error|socket hang up/iu],
];

/** The CLI prints its version, notes and tips around the message; keep the message. */
function messageFrom(stderr: string): string {
	return stderr
		.split("\n")
		.filter((line) => !/^\s*(?:Vercel CLI \d|>|https:\/\/vercel\.com\/docs\/cli|Learn More)/iu.test(line))
		.join("\n")
		.trim();
}

export function failureFromOutput(stderr: string, exitCode: number | null): VercelFailure {
	const message = messageFrom(stderr);
	if (exitCode === null) return new VercelFailure("timeout", message);
	return new VercelFailure(BY_OUTPUT.find(([, pattern]) => pattern.test(message))?.[0] ?? "failed", message);
}

export function failureFromError(error: unknown): VercelFailure {
	if (error instanceof VercelFailure) return error;
	if (error instanceof ZodError || error instanceof SyntaxError)
		return new VercelFailure("unexpected-data", error.message);
	const message = error instanceof Error ? error.message : String(error);
	if (/disabled|permission denied/iu.test(message)) return new VercelFailure("disabled", message);
	if (/ENOENT|failed to start|not found|not ready/iu.test(message)) return new VercelFailure("not-installed", message);
	return new VercelFailure("failed", message);
}
