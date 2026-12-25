#!/usr/bin/env node
/**
 * 工具三处一致性：目录声明、注册表、实现文件。
 *
 * 为什么需要它：工具拆成 34 个文件后，"声明了但没实现"和"实现了但没注册"都只会在
 * 运行时表现为 Unknown tool——那是最难在发布前发现的一类错。
 *
 * 纯静态读取，不起进程：mcp-tool-catalog.ts 的 MCP_TOOLS 与 tools/registry.ts 的
 * TOOL_HANDLERS 都按名字逐条比对，缺一侧就失败。
 */
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "server", "src");
const TOOLS = join(SRC, "protocol", "tools");

const results = [];
const check = (name, ok, detail) => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
};

const catalog = readFileSync(join(SRC, "protocol", "mcp-tool-catalog.ts"), "utf8");
const declared = [...catalog.matchAll(/^\s{4}name: "([a-z_]+)",/gm)].map((m) => m[1]);

const registry = readFileSync(join(TOOLS, "registry.ts"), "utf8");
const registered = [...registry.matchAll(/^\s{2}([a-z_]+): [A-Za-z]+,/gm)].map((m) => m[1]);

check("目录声明了工具", declared.length > 0, `count=${declared.length}`);
check("注册表登记了工具", registered.length > 0, `count=${registered.length}`);
check("工具名唯一（目录）", new Set(declared).size === declared.length, `${new Set(declared).size}/${declared.length}`);
check("工具名唯一（注册表）", new Set(registered).size === registered.length, `${new Set(registered).size}/${registered.length}`);

const missing = declared.filter((name) => !registered.includes(name));
const extra = registered.filter((name) => !declared.includes(name));
check("每个声明的工具都有实现", missing.length === 0, missing.join(", ") || "ok");
check("没有未声明的实现", extra.length === 0, extra.join(", ") || "ok");

// 实现文件：tools/<组>/<文件>.ts，每组至少一个，且每个文件都导出 handle
const groups = readdirSync(TOOLS, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && entry.name !== "shared")
  .map((entry) => entry.name);
check("工具按域分目录", groups.length >= 5, groups.join(", "));

let files = 0;
const broken = [];
for (const group of groups) {
  for (const entry of readdirSync(join(TOOLS, group))) {
    if (!entry.endsWith(".ts")) continue;
    files += 1;
    const text = readFileSync(join(TOOLS, group, entry), "utf8");
    if (!/export async function handle\(/.test(text)) broken.push(`${group}/${entry}`);
  }
}
check("每个工具文件都有 handle()", broken.length === 0, broken.join(", ") || `${files} files`);

// 实现里不许直接 import 别的工具（除 registry 的 dispatch），否则关系图会退化成网
const crossImports = [];
for (const group of groups) {
  for (const entry of readdirSync(join(TOOLS, group))) {
    if (!entry.endsWith(".ts")) continue;
    const text = readFileSync(join(TOOLS, group, entry), "utf8");
    const hits = [...text.matchAll(/from "\.\.\/([a-z-]+)\//g)]
      .map((match) => match[1])
      .filter((target) => target !== "shared");
    if (hits.length > 0) crossImports.push(`${group}/${entry} → ${[...new Set(hits)].join(",")}`);
  }
}
check("工具之间不互相 import（走 deps.dispatch）", crossImports.length === 0, crossImports.join(" | ") || "ok");

const failed = results.filter((item) => !item.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length > 0) {
  console.error(`FAILED: ${failed.map((item) => item.name).join(" | ")}`);
  process.exit(1);
}
