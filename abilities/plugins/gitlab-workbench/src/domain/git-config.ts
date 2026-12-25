/** One `[remote "..."]` entry of a `.git/config`. */
export interface GitRemote {
    name: string;
    url: string;
}

/**
 * Reads the remotes out of a git config file.
 *
 * Needed because the plugin cannot always run `git`: on macOS a `/usr/bin/git` that is still the
 * Xcode command-line-tools shim is refused by the host (it would pop the system installer), so the
 * only way to learn where a folder came from is its own `.git` metadata.
 *
 * Only `[remote "<name>"]` sections matter; every other section is skipped, and `pushurl` is
 * ignored because it is not where the clone came from.
 */
export function parseGitConfigRemotes(text: string): GitRemote[] {
    const remotes: GitRemote[] = [];
    let remoteName: string | null = null;
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (!line || line.startsWith("#") || line.startsWith(";")) continue;

        const header = /^\[([^\]\s"]+)(?:\s+"([^"]*)")?\]$/.exec(line);
        if (header) {
            const section = header[1]!.toLowerCase();
            remoteName = section === "remote" && header[2] !== undefined ? header[2] : null;
            continue;
        }
        if (!remoteName) continue;

        const pair = /^([A-Za-z][\w-]*)\s*=\s*(.*)$/.exec(line);
        if (!pair || pair[1]!.toLowerCase() !== "url") continue;
        const url = pair[2]!.trim().replace(/^"(.*)"$/, "$1");
        if (url) remotes.push({ name: remoteName, url });
    }
    return remotes;
}

/** `origin` first, then whatever else the config lists — the order every caller wants. */
export function preferOrigin(remotes: readonly GitRemote[]): GitRemote[] {
    return [...remotes.filter((remote) => remote.name === "origin"), ...remotes.filter((remote) => remote.name !== "origin")];
}
