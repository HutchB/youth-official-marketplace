import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { rm, stat } from "node:fs/promises";
import { inspectProvisioned, type ToolCapability } from "../tools/tool-capability.js";
import { ytdlpReleaseFor, ytdlpReleasePath, type YtdlpRelease } from "./ytdlp-release.js";

async function sha256Of(path: string): Promise<string> {
  const hash = createHash("sha256");
  await new Promise<void>((resolve, reject) => {
    const stream = createReadStream(path);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve());
    stream.on("error", reject);
  });
  return hash.digest("hex");
}

/** The file at the provisioned path is only usable when it is byte-for-byte the pinned build. */
async function matchesRelease(path: string, release: YtdlpRelease): Promise<boolean> {
  try {
    const info = await stat(path);
    if (!info.isFile() || info.size !== release.bytes) return false;
  } catch {
    return false;
  }
  return (await sha256Of(path).catch(() => "")) === release.sha256;
}

/**
 * Locate the yt-dlp that was provisioned into `<dataRoot>/bin`, falling back to PATH so a
 * system-wide install still works when the plugin has not downloaded its own copy.
 *
 * A plugin upgrade can move the pinned version while an older binary is still on disk. The old
 * file must not be reported as the new pinned version (nor keep satisfying `available`), or the
 * installer never runs and the user silently stays on the old extractors. Verify the digest and
 * drop stale copies so the startup provisioning replaces them.
 */
export async function inspectYtdlp(dataRoot: string): Promise<ToolCapability> {
  const release = ytdlpReleaseFor();
  const provisioned = ytdlpReleasePath(dataRoot);
  if (release && !(await matchesRelease(provisioned, release))) {
    await rm(provisioned, { force: true }).catch(() => undefined);
  }
  return inspectProvisioned({
    provisioned,
    command: "yt-dlp",
    versionArgs: ["--version"],
    provisionedVersion: release ? release.version : null,
  });
}
