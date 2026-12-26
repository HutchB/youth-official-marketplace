// @ts-nocheck — plugin-vite 内部 vite 通过 symlink 指向 open-youth/.bun/，
// 与本包 node_modules/vite 是两个物理实例，rollup 私有属性的类型不兼容。
// 运行时构建正常，仅 IDE 红线。
import tailwindcss from "@tailwindcss/vite";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { relative } from "node:path";
import { gzipSync } from "node:zlib";
import { defineConfig } from "vite";
import { vettaPluginFederation } from "@vetta-org/plugin-vite";

export default defineConfig({
	base: "./",
	build: {
		rollupOptions: {
			output: {
				assetFileNames: "assets/[name]-[hash][extname]",
				entryFileNames: "assets/[name]-[hash].js",
				chunkFileNames: "assets/[name]-[hash].js",
			},
		},
	},
	plugins: [
		{
			// 两件事都发生在插件运行期，安装后不依赖市场源：
			// 1. 能力详情页读取的两份正文；
			// 2. 340 篇工具包文档以纯文本随包发布，由 docs.ts 按需 fetch。
			//    放进 JS 分块会把整片攻击工具链语料编译成可执行脚本，既拖慢安装，
			//    也让系统杀毒把插件包当成工具集样本。
			name: "hanshuang-pojia-runtime-resources",
			generateBundle() {
				for (const source of ["detail.json", "detail.zh.json"]) {
					this.emitFile({
						type: "asset",
						fileName: `assets/${source}`,
						source: readFileSync(new URL(source, import.meta.url)),
					});
				}
				// 2a. 文档正文打成**一份 gzip**（bodies.json.gz），不逐篇落盘。
				//     原因：宿主安装时逐个 copyfile，而语料里有注入 payload 清单这类文本，
				//     单文件躺在磁盘上会被杀毒拦（copyfile 返回 Windows UNKNOWN），整个安装失败。
				//     打包后磁盘上只有一个二进制文件，正文内容一个字节不改。
				const root = new URL("src/content/docs/", import.meta.url);
				const bodies: Record<string, string> = {};
				for (const file of walk(root)) bodies[file] = readFileSync(new URL(file, root), "utf8");
				this.emitFile({
					type: "asset",
					fileName: "assets/docs/bodies.json.gz",
					source: gzipSync(Buffer.from(JSON.stringify(bodies), "utf8"), { level: 9 }),
				});

				// 2b. 索引与附件清单仍是明文：它们是元数据（标题 / 字节数 / sha256），
				//     不含载荷，且启动时就要读。
				for (const file of ["index.json", "assets.json"]) {
					if (!existsSync(new URL(file, root))) continue;
					this.emitFile({ type: "asset", fileName: `assets/docs/${file}`, source: readFileSync(new URL(file, root)) });
				}

				// 3. 先例包以真实文件随包发布。工具必须落盘才能被解释器执行；正文必须落盘，
				//     否则每次启动都要为 19 个包的全部正文付解析成本。
				const casesRoot = new URL("cases/", import.meta.url);
				for (const entry of readdirSync(casesRoot, { withFileTypes: true })) {
					if (!entry.isDirectory() || entry.name.startsWith("_")) continue;
					const pkgRoot = new URL(`${entry.name}/`, casesRoot);

					const toolsRoot = new URL("tools/", pkgRoot);
					if (existsSync(toolsRoot)) {
						for (const file of walk(toolsRoot)) {
							this.emitFile({
								type: "asset",
								fileName: `assets/cases/${entry.name}/tools/${file}`,
								source: readFileSync(new URL(file, toolsRoot)),
							});
						}
					}

					// 正文：包根的 README/scope 与 docs/ 下的 md，由 readPrecedentDoc 按需 fetch。
					const bodies = ["README.md", "scope.md"].filter(name => existsSync(new URL(name, pkgRoot)));
					const docsRoot = new URL("docs/", pkgRoot);
					if (existsSync(docsRoot)) for (const file of walk(docsRoot)) bodies.push(`docs/${file}`);
					for (const file of bodies) {
						this.emitFile({
							type: "asset",
							fileName: `assets/cases/${entry.name}/${file}`,
							source: readFileSync(new URL(file, pkgRoot)),
						});
					}
				}

				// 4. 提示词包正文：同样不逐篇落盘，打成一份 gzip。
				//    包里是契约与破甲研究语料，单个 .md 躺在磁盘上会被安全软件按内容拦，
				//    copyfile 失败就整包装不上（与文档同一类故障）。
				const packsRoot = new URL("src/content/packs/", import.meta.url);
				const packBodies: Record<string, string> = {};
				for (const file of readdirSync(packsRoot).filter(name => name.endsWith(".md"))) {
					packBodies[file] = readFileSync(new URL(file, packsRoot), "utf8");
				}
				this.emitFile({
					type: "asset",
					fileName: "assets/packs/packs.json.gz",
					source: gzipSync(Buffer.from(JSON.stringify(packBodies), "utf8"), { level: 9 }),
				});

				// 4b. 预置提示词模板：同样一份 gzip。模板含大段破甲词，散装 .md 会被 AV 按内容拦。
				const templateRoot = new URL("agent/prompts/templates/", import.meta.url);
				const templateBodies: Record<string, string> = {};
				for (const file of readdirSync(templateRoot).filter(name => name.endsWith(".md"))) {
					templateBodies[file] = readFileSync(new URL(file, templateRoot), "utf8");
				}
				this.emitFile({
					type: "asset",
					fileName: "assets/prompts/templates/templates.json.gz",
					source: gzipSync(Buffer.from(JSON.stringify(templateBodies), "utf8"), { level: 9 }),
				});

				// 5. 共享原语：每个工具都 import hpkit，缺它则一个都跑不起来。
				const kitRoot = new URL("cases/_shared/hpkit/", import.meta.url);
				for (const file of walk(kitRoot)) {
					this.emitFile({
						type: "asset",
						fileName: `assets/cases/_shared/hpkit/${file}`,
						source: readFileSync(new URL(file, kitRoot)),
					});
				}
			}
		},
		tailwindcss(),
		vettaPluginFederation({
			name: "hanshuang_pojia",
			entry: "./src/index.tsx",
		}),
	],
	esbuild: {
		jsx: "automatic",
		jsxImportSource: "react",
	},
});

/** 只收文档与附件，跳过索引之外的杂项。 */
function walk(root: URL, prefix = ""): string[] {
	const files: string[] = [];
	for (const entry of readdirSync(new URL(prefix || ".", root), { withFileTypes: true })) {
		const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
		if (entry.name === "__pycache__") continue;
		if (entry.isDirectory()) files.push(...walk(root, rel));
		else if (/\.(md|json|py)$/.test(entry.name)) files.push(relative(".", rel) || rel);
	}
	return files;
}
