/** One hunk of a unified diff. */
export interface DiffHunk {
    header: string;
    lines: DiffLine[];
}

export type DiffLineKind = "add" | "remove" | "context";

export interface DiffLine {
    kind: DiffLineKind;
    text: string;
    oldNumber: number | null;
    newNumber: number | null;
}

const HUNK_HEADER = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

/**
 * Splits a unified diff body into hunks with per-line numbers.
 *
 * 只用文件内的 `@@` 头与行首符号驱动：GitLab 给的是标准 unified diff，`,` 后面那个
 * `` 号那一行也是正文（删除了一行以 `--` 开头的内容），按行数计更稳。
 */
export function parseUnifiedDiff(diff: string): DiffHunk[] {
    const hunks: DiffHunk[] = [];
    let current: DiffHunk | null = null;
    let oldLeft = 0;
    let newLeft = 0;

    for (const raw of diff.split(/\r?\n/)) {
        const header = HUNK_HEADER.exec(raw);
        if (header) {
            current = { header: raw.trimEnd(), lines: [] };
            hunks.push(current);
            oldLeft = Number(header[1]);
            newLeft = Number(header[2]);
            continue;
        }
        if (!current) continue;
        // A hunk ends when both sides ran out; anything after that is a new file's preamble.
        if (oldLeft <= 0 && newLeft <= 0) continue;

        const marker = raw[0] ?? " ";
        const text = raw.slice(1);
        if (marker === "+") {
            current.lines.push({ kind: "add", text, oldNumber: null, newNumber: newLeft++ });
        } else if (marker === "-") {
            current.lines.push({ kind: "remove", text, oldNumber: oldLeft++, newNumber: null });
        } else if (marker === " ") {
            current.lines.push({ kind: "context", text, oldNumber: oldLeft++, newNumber: newLeft++ });
        } else if (marker === "\\") {
            current.lines.push({ kind: "context", text: raw.trim(), oldNumber: null, newNumber: null });
        }
    }
    return hunks;
}

/** `+12 −3` for a whole file, computed from its hunks. */
export function diffStat(hunks: readonly DiffHunk[]): { added: number; removed: number } {
    let added = 0;
    let removed = 0;
    for (const hunk of hunks) {
        for (const line of hunk.lines) {
            if (line.kind === "add") added += 1;
            else if (line.kind === "remove") removed += 1;
        }
    }
    return { added, removed };
}
