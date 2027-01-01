import type { Deployment } from "../../domain/vercel-types";

export type Tone = "ok" | "warn" | "danger" | "busy" | "off";

export function deploymentTone(deployment: Pick<Deployment, "state">): Tone {
	switch (deployment.state) {
		case "READY":
			return "ok";
		case "ERROR":
			return "danger";
		case "BLOCKED":
			return "warn";
		case "QUEUED":
		case "INITIALIZING":
		case "BUILDING":
			return "busy";
		default:
			return "off";
	}
}

export const TONE_TEXT: Record<Tone, string> = {
	ok: "text-emerald-600 dark:text-emerald-400",
	warn: "text-amber-600 dark:text-amber-400",
	danger: "text-red-600 dark:text-red-400",
	busy: "text-sky-600 dark:text-sky-400",
	off: "text-muted-foreground",
};

export const TONE_FILL: Record<Tone, string> = {
	ok: "bg-emerald-500",
	warn: "bg-amber-500",
	danger: "bg-red-500",
	busy: "bg-sky-500",
	off: "bg-foreground/20",
};
