import { join } from "node:path";
import { toolFileName } from "../tools/tool-paths.js";

/**
 * Pinned yt-dlp release.
 *
 * The version is never resolved from `latest`: a moving tag would silently change the bytes the
 * service executes. `sha256` values come from the release's own asset digests, and the download
 * is verified against them before the binary is put on disk (`ytdlp-installer.ts`).
 */
export const YTDLP_VERSION = "2026.12.12";

const BASE = `https://github.com/yt-dlp/yt-dlp/releases/download/${YTDLP_VERSION}`;

/**
 * Public GitHub accelerators, used as a path prefix in front of the release URL.
 *
 * Direct access to `github.com` measures around 17 KB/s from mainland China against roughly
 * 370 KB/s through `ghfast.top` — the difference between a 40-minute install and a two-minute
 * one. A mirror can only affect availability, never the bytes: every download is checked
 * against the pinned `sha256` before it is moved into place.
 */
const ACCELERATORS = ["https://ghfast.top/", "https://gh-proxy.com/"];

export interface YtdlpRelease {
  version: string;
  asset: string;
  /** Same bytes from several hosts, tried in order; the digest decides what gets installed. */
  sources: string[];
  sha256: string;
  bytes: number;
}

interface AssetRecord {
  asset: string;
  sha256: string;
  bytes: number;
}

/** The standalone builds published for this release, one entry per platform key. */
const ASSETS: Record<string, AssetRecord> = {
  "darwin-x64": { asset: "yt-dlp_macos", sha256: "1f5896e8d8f6a29c97ce1b9831923284cbe852d086a52b9d7286065e5bbed619", bytes: 37_929_376 },
  "darwin-arm64": { asset: "yt-dlp_macos", sha256: "1f5896e8d8f6a29c97ce1b9831923284cbe852d086a52b9d7286065e5bbed619", bytes: 37_929_376 },
  "linux-x64": { asset: "yt-dlp_linux", sha256: "57fb976d662123be366065e364f0f4a8924007c2988c7b1ca3b309201333cc7a", bytes: 41_443_808 },
  "linux-arm64": { asset: "yt-dlp_linux_aarch64", sha256: "13bfe554bc33a4c476a57f95484ddc3003a67d57381002ce2193005b84cbb81a", bytes: 40_853_744 },
  "win32-x64": { asset: "yt-dlp.exe", sha256: "4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6", bytes: 23_676_803 },
  "win32-arm64": { asset: "yt-dlp_arm64.exe", sha256: "3d672ebda85418e572033f6239c9f93f1c93b0db4f85460a84e62333e3e2a229", bytes: 22_899_179 },
};

export function ytdlpBinaryName(platform: NodeJS.Platform = process.platform): string {
  return toolFileName("yt-dlp", platform);
}

export function ytdlpReleasePath(dataRoot: string): string {
  return join(dataRoot, "bin", ytdlpBinaryName());
}

export function ytdlpReleaseFor(platform: string = process.platform, arch: string = process.arch): YtdlpRelease | null {
  const record = ASSETS[`${platform}-${arch}`];
  if (!record) return null;
  const origin = `${BASE}/${record.asset}`;
  return {
    version: YTDLP_VERSION,
    asset: record.asset,
    sources: [origin, ...ACCELERATORS.map((accelerator) => `${accelerator}${origin}`)],
    sha256: record.sha256,
    bytes: record.bytes,
  };
}
