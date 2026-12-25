/**
 * Bundle the host-node service from `src/service/` into `dist/service/main.mjs`.
 *
 * The host launches the entry with plain Node, and the packager copies `dist/` as
 * it finds it - so the artifact has to be JavaScript even though every line is
 * authored in TypeScript. This step is the only bridge between the two, and there
 * is deliberately no `service/` directory in the source tree: generated code lives
 * next to the rest of the build output, which is already gitignored.
 *
 * Runs *after* `vite build`, because Vite empties `dist/` on each run.
 */

import { build } from "esbuild";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const AdmZip = require("adm-zip");

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "dist", "service");
const outFile = join(outDir, "main.mjs");

await mkdir(outDir, { recursive: true });

await build({
	entryPoints: [join(root, "src/service/main.ts")],
	outfile: outFile,
	bundle: true,
	platform: "node",
	format: "esm",
	target: "node20",
	banner: { js: "// Generated from src/service/*.ts by scripts/build-service.mjs - do not edit." },
	logLevel: "warning",
});

/** The shipped service must stay one language; refuse to bundle any Python. */
async function assertJavaScriptOnly(dir) {
	for (const entry of await readdir(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) {
			await assertJavaScriptOnly(full);
			continue;
		}
		if (entry.name.endsWith(".py")) throw new Error(`Python source in the shipped service: ${full}`);
	}
}
await assertJavaScriptOnly(outDir);

const bundle = await readFile(outFile, "utf8");
if (!bundle.includes("tools/list")) throw new Error("bundle looks wrong: no MCP tool surface found");
console.log(`dist/service/main.mjs built (${(bundle.length / 1024).toFixed(1)} kB)`);

/**
 * 宿主只把声明的服务产物复制到独立 runtime 目录，不会复制整个插件包。
 * 服务侧还要读 agent/skills/library（技能库）、locales（花名册文案）与 plugin.json（团队/新鲜度），
 * 所以把这些运行期资源与 main.mjs 一起打成 zip，作为唯一服务产物安装到 service-root/。
 */
const FIXED_DATE = new Date(Date.UTC(1980, 0, 1, 0, 0, 0));
const mainBytes = await readFile(outFile);
const mainSha = createHash("sha256").update(mainBytes).digest("hex");
const plugin = JSON.parse(await readFile(join(root, "plugin.json"), "utf8"));
const runtimePlugin = structuredClone(plugin);
for (const service of runtimePlugin.providers?.services ?? []) {
	if (service.runtime) service.runtime.entry = "dist/service/main.mjs";
	for (const platform of Object.values(service.runtime?.platforms ?? {})) {
		platform.executable = "dist/service/main.mjs";
		platform.artifacts = [{ sha256: mainSha, archive: "file", destination: "dist/service/main.mjs" }];
	}
}

async function collectFiles(directory) {
	const files = [];
	async function walk(current) {
		const entries = await readdir(current, { withFileTypes: true });
		for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
			const full = join(current, entry.name);
			if (entry.isDirectory()) await walk(full);
			else if (entry.isFile()) {
				files.push({
					rel: relative(root, full).replaceAll("\\", "/"),
					data: await readFile(full),
				});
			}
		}
	}
	await walk(directory);
	return files;
}

const runtimeFiles = [
	{ rel: "plugin.json", data: Buffer.from(`${JSON.stringify(runtimePlugin, null, 2)}\n`, "utf8") },
	{ rel: "dist/service/main.mjs", data: mainBytes },
];
for (const dir of ["agent", "locales"]) {
	const base = join(root, dir);
	if (existsSync(base)) runtimeFiles.push(...(await collectFiles(base)));
}
const zip = new AdmZip();
for (const file of runtimeFiles.sort((a, b) => a.rel.localeCompare(b.rel))) zip.addFile(file.rel, file.data);
for (const entry of zip.getEntries()) entry.header.time = FIXED_DATE;
const zipBytes = zip.toBuffer();
const zipNames = new Set(new AdmZip(zipBytes).getEntries().map((entry) => entry.entryName));
for (const required of [
	"plugin.json",
	"dist/service/main.mjs",
	"agent/skills/library/PROVENANCE.md",
	"locales/en.json",
	"locales/zh.json",
]) {
	if (!zipNames.has(required)) throw new Error(`service runtime archive is missing ${required}`);
}
const zipPath = join(root, "dist", "service-runtime.zip");
await writeFile(zipPath, zipBytes);
console.log(`dist/service-runtime.zip built (${(zipBytes.length / 1024).toFixed(1)} kB, ${zipNames.size} entries)`);
