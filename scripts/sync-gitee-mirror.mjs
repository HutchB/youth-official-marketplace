#!/usr/bin/env node
/**
 * 同步 Gitee 镜像（国内客户端默认市场源）。
 *
 * GitHub 仍是事实源：Actions 把索引发布到 GitHub `gh-pages`，插件包发布到 GitHub Releases。
 * Gitee 侧做三件事，保证国内用户只访问 Gitee 也能同步索引并下载插件包：
 * 1. `main` 快进同步；
 * 2. 把索引引用的 `.vettapkg` 镜像到 Gitee 独立分支 `packages`（不放进 `gh-pages`，
 *    否则 gh-pages 归档会超过客户端 25MB 的索引快照上限）；
 * 3. 以 GitHub `gh-pages` 的树为基础生成 Gitee `gh-pages`，只把 `.vetta/marketplace.json`
 *    里的 `artifact.url` 改写为 Gitee raw 地址，并保证 marketplaceVersion 与 Gitee 上一次
 *    已同步内容不同（客户端按「同版本归档字节必须一致」校验）。
 *
 * 客户端下载插件包只要求 https URL + sha256 校验，不限制域名，因此无需改 App。
 * 不使用 force push：`packages` 与 `gh-pages` 都基于 Gitee 当前 tip 创建新提交。
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

const root = process.cwd();
// 注意：Gitee 的 raw 路由保留 packages 等路径，分支名用 release-assets。
const GITEE_BRANCH = "release-assets";
const GITHUB_REPO_FALLBACK = "https://github.com/HutchB/youth-official-marketplace";

function git(args, options = {}) {
	return execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, ...options }).trim();
}

function tryGit(args, options = {}) {
	try {
		return git(args, options);
	} catch {
		return null;
	}
}

function resolveRemote(kind) {
	const expected = kind === "gitee" ? "gitee.com/ztq772244/youth-official-marketplace" : "github.com/HutchB/youth-official-marketplace";
	const lines = git(["remote", "-v"]).split(/\r?\n/u);
	const urls = new Map();
	for (const line of lines) {
		const [name, url] = line.split(/\s+/u);
		if (name && url && !urls.has(name)) urls.set(name, url);
	}
	for (const [name, url] of urls) {
		if (url.includes(expected)) return name;
	}
	throw new Error(`找不到指向 ${expected} 的 git remote（可用 --${kind}-remote 指定）`);
}

function arg(name) {
	const index = process.argv.indexOf(name);
	return index >= 0 ? process.argv[index + 1] : undefined;
}

const giteeRemote = arg("--gitee-remote") ?? resolveRemote("gitee");
const githubRemote = arg("--github-remote") ?? resolveRemote("github");
const dryRun = process.argv.includes("--dry-run");

const githubMainRef = `refs/remotes/${githubRemote}/main`;
const githubPagesRef = `refs/remotes/${githubRemote}/gh-pages`;
const giteeMainRef = `refs/remotes/${giteeRemote}/main`;
const giteePagesRef = `refs/remotes/${giteeRemote}/gh-pages`;
const giteePackagesRef = `refs/remotes/${giteeRemote}/${GITEE_BRANCH}`;

function giteeRawBase() {
	const remoteUrl = git(["remote", "get-url", giteeRemote]);
	const match = /gitee\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?$/u.exec(remoteUrl);
	if (!match) throw new Error(`无法解析 Gitee 仓库地址：${remoteUrl}`);
	return `https://gitee.com/${match[1]}/${match[2]}/raw/${GITEE_BRANCH}`;
}

function sha256(buffer) {
	return createHash("sha256").update(buffer).digest("hex");
}

function collectArtifacts(node, out = []) {
	if (Array.isArray(node)) {
		for (const item of node) collectArtifacts(item, out);
	} else if (node && typeof node === "object") {
		if (node.artifact && typeof node.artifact.url === "string" && typeof node.artifact.sha256 === "string") {
			out.push(node);
		}
		for (const value of Object.values(node)) collectArtifacts(value, out);
	}
	return out;
}

/** 插件运行时从 runtime-lock.json 下载的资产（如 xiaohongshu-service.zip）同样需要 Gitee 镜像。 */
function collectRuntimeAssets(ref) {
	const paths = git(["ls-tree", "-r", "--name-only", ref])
		.split(/\r?\n/u)
		.filter((path) => path.endsWith("/runtime-lock.json") || path === "runtime-lock.json");
	const out = [];
	for (const path of paths) {
		const lock = JSON.parse(git(["show", `${ref}:${path}`]));
		for (const assets of Object.values(lock.platforms ?? {})) {
			if (!Array.isArray(assets)) continue;
			for (const asset of assets) {
				if (typeof asset?.url !== "string" || typeof asset?.sha256 !== "string") continue;
				out.push({
					filename: decodeURIComponent(basename(new URL(asset.url).pathname)),
					url: asset.url,
					sha256: asset.sha256,
					source: path,
				});
			}
		}
	}
	return out;
}

function nextMarketplaceVersion(current) {
	const match = /^(\d{4}\.\d{2}\.\d{2})-(\d+)$/u.exec(current ?? "");
	const date = new Date().toISOString().slice(0, 10).replaceAll("-", ".");
	if (!match || date > match[1]) return `${date}-1`;
	return `${match[1]}-${Number(match[2]) + 1}`;
}

function compareMarketplaceVersions(left, right) {
	const parse = (value) => /^(\d{4}\.\d{2}\.\d{2})-(\d+)$/u.exec(value);
	const a = parse(left);
	const b = parse(right);
	if (!a || !b) return left === right ? 0 : left < right ? -1 : 1;
	if (a[1] !== b[1]) return a[1] < b[1] ? -1 : 1;
	return Number(a[2]) - Number(b[2]);
}

async function downloadVerified(url, expectedSha256, destination) {
	const response = await fetch(url, {
		redirect: "follow",
		headers: { "User-Agent": "Youth-Marketplace-Mirror", Accept: "application/octet-stream" },
	});
	if (!response.ok) throw new Error(`下载失败（HTTP ${response.status}）：${url}`);
	const buffer = Buffer.from(await response.arrayBuffer());
	const digest = sha256(buffer);
	if (digest !== expectedSha256) {
		throw new Error(`制品 SHA-256 不一致：${url}（期望 ${expectedSha256}，实际 ${digest}）`);
	}
	writeFileSync(destination, buffer);
	return buffer;
}

function buildTreeWithIndex(indexFile, baseRef, updates) {
	const env = { ...process.env, GIT_INDEX_FILE: indexFile };
	if (baseRef) git(["read-tree", baseRef], { env });
	else git(["read-tree", "--empty"], { env });
	for (const update of updates) {
		git(["update-index", "--add", "--cacheinfo", `100644,${update.blob},${update.path}`], { env });
	}
	return git(["write-tree"], { env });
}

async function main() {
	const tempDir = mkdtempSync(join(tmpdir(), "gitee-marketplace-mirror-"));
	try {
		// 1) 拉取两个远端
		git(["fetch", githubRemote, `+refs/heads/main:${githubMainRef}`, `+refs/heads/gh-pages:${githubPagesRef}`]);
		git(["fetch", giteeRemote, `+refs/heads/main:${giteeMainRef}`, `+refs/heads/gh-pages:${giteePagesRef}`]);
		const hasGiteePackages = (tryGit(["ls-remote", "--heads", giteeRemote, `refs/heads/${GITEE_BRANCH}`]) ?? "") !== "";
		if (hasGiteePackages) {
			git(["fetch", giteeRemote, `+refs/heads/${GITEE_BRANCH}:${giteePackagesRef}`]);
		}

		// 2) main 快进同步
		const githubMainSha = git(["rev-parse", githubMainRef]);
		const giteeMainSha = git(["rev-parse", giteeMainRef]);
		if (githubMainSha !== giteeMainSha) {
			if (!dryRun) git(["push", giteeRemote, `${githubMainSha}:refs/heads/main`]);
			console.log(`main: ${giteeMainSha.slice(0, 7)} -> ${githubMainSha.slice(0, 7)}`);
		} else {
			console.log(`main: 已同步 (${githubMainSha.slice(0, 7)})`);
		}

		// 3) 读取 GitHub gh-pages 索引并收集所有插件包
		const githubManifestText = git(["show", `${githubPagesRef}:.vetta/marketplace.json`]);
		const manifest = JSON.parse(githubManifestText);
		const githubRepoUrl = (manifest.repository ?? GITHUB_REPO_FALLBACK).replace(/\/+$/u, "");
		const githubReleasePrefix = `${githubRepoUrl}/releases/download/`;
		const rawBase = giteeRawBase();
		const manifestArtifacts = collectArtifacts(manifest);
		if (manifestArtifacts.length === 0) throw new Error("索引里没有找到任何插件包 artifact");
		const runtimeAssets = collectRuntimeAssets(githubMainRef);

		const byFilename = new Map();
		const registerAsset = (filename, url, sha256, source) => {
			if (!url.startsWith(githubReleasePrefix) && !url.startsWith(`${rawBase}/`)) {
				throw new Error(`无法镜像的制品地址（既非 GitHub Release 也非 Gitee 镜像）：${url}`);
			}
			const existing = byFilename.get(filename);
			if (existing && existing.sha256 !== sha256) throw new Error(`同名制品 sha256 冲突：${filename}`);
			if (!existing) byFilename.set(filename, { filename, url, sha256, source });
		};
		for (const artifact of manifestArtifacts) {
			const url = artifact.artifact.url;
			registerAsset(
				decodeURIComponent(basename(new URL(url).pathname)),
				url,
				artifact.artifact.sha256,
				"marketplace.json",
			);
		}
		// 只镜像本市场自己发布/托管的运行时资产；第三方仓库的下载地址（如 cli-proxy-api 的
		// CLIProxyAPI 二进制）不属于本市场镜像范围，保持原样。
		const managedRuntimeAssets = runtimeAssets.filter(
			(asset) => asset.url.startsWith(githubReleasePrefix) || asset.url.startsWith(`${rawBase}/`),
		);
		for (const asset of managedRuntimeAssets) {
			registerAsset(asset.filename, asset.url, asset.sha256, asset.source);
		}

		// 4) 把缺失的 .vettapkg 镜像进 Gitee packages 分支
		const packageIndex = join(tempDir, "packages.index");
		const existingFiles = new Set(
			hasGiteePackages
				? git(["ls-tree", "-r", "--name-only", giteePackagesRef])
						.split(/\r?\n/u)
						.filter(Boolean)
				: [],
		);
		const pending = [...byFilename.values()].filter((item) => !existingFiles.has(item.filename));
		const downloadDir = join(tempDir, "artifacts");
		mkdirSync(downloadDir, { recursive: true });
		const updates = [];
		for (const item of pending) {
			if (!item.url.startsWith(githubReleasePrefix)) {
				throw new Error(
					`Gitee 镜像缺少资产 ${item.filename}（来源 ${item.source}，${item.url}）：请先把该资产放入 release-assets 分支或改回 GitHub Release 地址后重试`,
				);
			}
			const filePath = join(downloadDir, item.filename);
			await downloadVerified(item.url, item.sha256, filePath);
			const blob = git(["hash-object", "-w", filePath]);
			updates.push({ path: item.filename, blob });
		}
		let packagesTree;
		if (hasGiteePackages) {
			packagesTree = buildTreeWithIndex(packageIndex, giteePackagesRef, updates);
		} else {
			packagesTree = buildTreeWithIndex(packageIndex, null, updates);
		}
		const oldPackagesTree = hasGiteePackages ? git(["rev-parse", `${giteePackagesRef}^{tree}`]) : null;
		if (packagesTree !== oldPackagesTree) {
			const parent = hasGiteePackages ? git(["rev-parse", giteePackagesRef]) : null;
			const args = ["commit-tree", packagesTree];
			if (parent) args.push("-p", parent);
			args.push("-m", `chore(gitee): 镜像插件包（+${updates.length}）`);
			const commit = git(args);
			if (!dryRun) git(["push", giteeRemote, `${commit}:refs/heads/${GITEE_BRANCH}`]);
			console.log(`packages: +${updates.length} 个文件 -> ${commit.slice(0, 7)}`);
		} else {
			console.log(`packages: 已是最新（${byFilename.size} 个包）`);
		}

		// 5) 改写 Gitee gh-pages 索引里的 artifact.url 为 Gitee raw 地址
		for (const artifact of manifestArtifacts) {
			const url = artifact.artifact.url;
			if (url.startsWith(`${rawBase}/`)) continue;
			const filename = decodeURIComponent(basename(new URL(url).pathname));
			if (!byFilename.has(filename)) throw new Error(`索引引用了未镜像的制品：${filename}`);
			artifact.artifact.url = `${rawBase}/${encodeURIComponent(filename)}`;
		}
		const previousGiteeManifest = JSON.parse(git(["show", `${giteePagesRef}:.vetta/marketplace.json`]));
		const nextManifest = manifest;
		// 客户端要求同 marketplaceVersion 的归档字节保持不变：
		// - Gitee 内容（除版本号外）与上次已同步一致时沿用 Gitee 当前版本号，保证重复执行幂等；
		// - 内容有变化且 GitHub 版本未推进（例如首次把 URL 改写为 Gitee 地址）时推进 Gitee 版本号。
		const withoutVersion = (value) => {
			const { marketplaceVersion: _ignored, ...rest } = value;
			return JSON.stringify(rest);
		};
		if (withoutVersion(previousGiteeManifest) === withoutVersion(nextManifest)) {
			nextManifest.marketplaceVersion = previousGiteeManifest.marketplaceVersion;
		} else if (compareMarketplaceVersions(nextManifest.marketplaceVersion, previousGiteeManifest.marketplaceVersion) <= 0) {
			nextManifest.marketplaceVersion = nextMarketplaceVersion(previousGiteeManifest.marketplaceVersion);
		}
		const nextManifestText = `${JSON.stringify(nextManifest, null, 2)}\n`;
		const manifestPath = join(tempDir, "marketplace.json");
		writeFileSync(manifestPath, nextManifestText);
		const manifestBlob = git(["hash-object", "-w", manifestPath]);

		const pagesIndex = join(tempDir, "pages.index");
		const pagesTree = buildTreeWithIndex(pagesIndex, githubPagesRef, [
			{ path: ".vetta/marketplace.json", blob: manifestBlob },
		]);
		const oldGiteePagesTree = git(["rev-parse", `${giteePagesRef}^{tree}`]);
		if (pagesTree !== oldGiteePagesTree) {
			const parent = git(["rev-parse", giteePagesRef]);
			const commit = git([
				"commit-tree",
				pagesTree,
				"-p",
				parent,
				"-m",
				`chore(marketplace): 同步 GitHub gh-pages（Gitee 包镜像 ${nextManifest.marketplaceVersion}）`,
			]);
			if (!dryRun) git(["push", giteeRemote, `${commit}:refs/heads/gh-pages`]);
			console.log(
				`gh-pages: ${nextManifest.marketplaceVersion}（${manifestArtifacts.length} 个包地址 -> ${rawBase}/）-> ${commit.slice(0, 7)}`,
			);
		} else {
			console.log(`gh-pages: 已是最新（${nextManifest.marketplaceVersion}）`);
		}

		// 6) 抽检镜像资产：按客户端同样的方式从 Gitee 下载并核对 sha256
		const verifyTargets = [
			...managedRuntimeAssets.map((asset) => ({ filename: asset.filename, sha256: asset.sha256 })),
			[...byFilename.values()].sort((a, b) => a.sha256.localeCompare(b.sha256))[0],
		];
		const verified = new Set();
		for (const target of verifyTargets) {
			if (verified.has(target.filename)) continue;
			verified.add(target.filename);
			const sampleUrl = `${rawBase}/${encodeURIComponent(target.filename)}`;
			const response = await fetch(sampleUrl, {
				redirect: "follow",
				headers: { Accept: "application/octet-stream", "User-Agent": "Youth-Desktop" },
			});
			if (!response.ok) throw new Error(`Gitee 镜像下载校验失败（HTTP ${response.status}）：${sampleUrl}`);
			const bytes = Buffer.from(await response.arrayBuffer());
			if (sha256(bytes) !== target.sha256) throw new Error(`Gitee 镜像下载内容 sha256 不一致：${sampleUrl}`);
			console.log(`verify: ${sampleUrl} 可下载且 sha256 一致（${bytes.byteLength} bytes）`);
		}
	} finally {
		rmSync(tempDir, { recursive: true, force: true });
	}
}

main().catch((error) => {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
});
