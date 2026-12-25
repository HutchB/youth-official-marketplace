/**
 * Fill providers.services[].runtime.platforms[*].artifacts from the shipped file(s).
 *
 * The host's installer accepts a service runtime only when the payload set matches
 * the declared artifact set one-for-one and every SHA-256 verifies
 * (plugin-service-runtime-installer.ts). The service is one bundled entry, so this
 * computes one digest per platform - derived from disk and rounded up here, so the
 * digests are never copied by hand.
 *
 * Run after `npm run build:service`:
 *
 *     npm run stamp-service
 */

import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PLATFORMS = ["win32-x64", "darwin-x64", "darwin-arm64", "linux-x64", "linux-arm64"];
/** 服务产物是包含 main.mjs 与运行期资源的 zip；入口在其解包根 service-root 下。 */
const ARCHIVE_PATH = "dist/service-runtime.zip";
const ENTRY = "service-root/dist/service/main.mjs";
const DESTINATION = "service-root";

let archive;
try {
	archive = await readFile(join(root, ARCHIVE_PATH));
} catch {
	throw new Error(`missing ${ARCHIVE_PATH}; run \`npm run build:service\` first`);
}
const entries = [
	{
		sha256: createHash("sha256").update(archive).digest("hex"),
		archive: "zip",
		destination: DESTINATION,
	},
];

const manifestPath = join(root, "plugin.json");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
const services = manifest.providers?.services ?? [];
if (services.length !== 1) throw new Error(`expected one service, found ${services.length}`);
services[0].runtime.entry = ENTRY;
for (const tag of PLATFORMS) {
	services[0].runtime.platforms[tag].executable = ENTRY;
	services[0].runtime.platforms[tag].artifacts = entries.map((entry) => ({ ...entry }));
}

await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`stamped ${entries.length} archive(s) across ${PLATFORMS.length} platforms -> ${ENTRY}`);

/**
 * 写回后从磁盘再读一遍：这一步是给发布流水线兜底的。
 *
 * 宿主安装服务时按 `platform.artifacts[].sha256` 校验字节，对不上就拒绝启动——
 * 表现出来是「插件装了、胶囊亮了、工具全不在」，正是最难定位的那种故障。而发布
 * 流水线对插件的 `npm run build` 失败是继续往下走的（marketplace.mjs 把 build 包在
 * try/catch 里），所以摘要没重算也能被打进包里。这里让打不出正确摘要的构建直接
 * 红，而不是把错误留到用户机器上。
 */
const verified = JSON.parse(await readFile(manifestPath, "utf8")).providers.services[0].runtime.platforms;
for (const tag of PLATFORMS) {
	for (const artifact of verified[tag].artifacts) {
		const actual = createHash("sha256").update(archive).digest("hex");
		if (actual !== artifact.sha256) {
			throw new Error(`${tag}: ${ARCHIVE_PATH} is ${actual} but the manifest pins ${artifact.sha256}`);
		}
	}
	if (verified[tag].executable !== ENTRY) throw new Error(`${tag}: unexpected executable ${verified[tag].executable}`);
}
console.log(`verified ${entries.length} artifact(s) x ${PLATFORMS.length} platform tags`);
