/**
 * Path helpers shared by the tools, the workspace view and tests.
 *
 * The plugin bundles into a browser module, so node:path is unavailable and the
 * (few) operations we need are implemented here on normalized forward slashes.
 */

function normalizeSlashes(input: string): string {
	return input.replace(/\\/g, "/").replace(/\/{2,}/g, "/");
}

function trimTrailingSlash(input: string): string {
	const normalized = normalizeSlashes(input);
	return normalized.length > 1 ? normalized.replace(/\/+$/, "") : normalized;
}

export function joinPath(base: string, ...parts: string[]): string {
	const segments = [base, ...parts].filter((part) => part.length > 0);
	return trimTrailingSlash(segments.join("/").replace(/\/{2,}/g, "/"));
}


export function directoryOf(path: string): string {
	const normalized = trimTrailingSlash(path);
	const index = normalized.lastIndexOf("/");
	return index > 0 ? normalized.slice(0, index) : "";
}

export function fileNameOf(path: string): string {
	const normalized = trimTrailingSlash(path);
	return normalized.slice(normalized.lastIndexOf("/") + 1);
}

export function fileStem(name: string): string {
	const file = fileNameOf(name);
	const dot = file.lastIndexOf(".");
	return dot > 0 ? file.slice(0, dot) : file;
}

/** `root` and `path` are absolute. Returns `""` for the root itself. */
export function relativeTo(root: string, path: string): string {
	const base = trimTrailingSlash(normalizeSlashes(root));
	const target = trimTrailingSlash(normalizeSlashes(path));
	if (target === base) return "";
	return target.startsWith(`${base}/`) ? target.slice(base.length + 1) : target;
}

export function naturalCompare(left: string, right: string): number {
	return left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" });
}

/** Resolve a relative reference from an SVG inside a project, refusing escapes. */
export function resolveInside(root: string, relative: string): string | null {
	const base = trimTrailingSlash(normalizeSlashes(root));
	const parts = base.split("/").filter(Boolean);
	const target = normalizeSlashes(relative).replace(/^\/+/, "");
	for (const segment of target.split("/")) {
		if (segment === "" || segment === ".") continue;
		if (segment === "..") {
			if (parts.length <= 1) return null;
			parts.pop();
			continue;
		}
		parts.push(segment);
	}
	const resolved = `${base.startsWith("/") ? "/" : ""}${parts.join("/")}`;
	if (!(resolved === base || resolved.startsWith(`${base}/`))) return null;
	return resolved;
}
