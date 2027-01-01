import { redactText } from "./redaction";
import type { BuildLogLine } from "./vercel-types";

/** Redact the log as one text, because a private key spans lines. */
export function redactBuildLog(lines: readonly BuildLogLine[]): BuildLogLine[] {
	const joined = lines.map((line) => line.text).join("\n");
	if (!/PRIVATE KEY/u.test(joined)) return lines.map((line) => ({ ...line, text: redactText(line.text) }));
	const parts = redactText(joined).split("\n");
	const level = new Map(lines.map((line) => [line.text, line]));
	return parts.map((text) => ({ at: level.get(text)?.at ?? 0, level: level.get(text)?.level ?? "info", text }));
}
