#!/usr/bin/env node
/**
 * 打包技能门禁：磁盘、清单、索引三者必须对得上。
 *
 * 为什么需要它：技能是**按需加载**的——宿主只读 `SKILL.md` 的 name / description，
 * 正文在任务命中时才读。所以「装了插件但技能列表里少一个」不会报错，只会安静地少。
 * 这个脚本是唯一会喊出来的地方：
 *   1. `plugin.json#agent.skillPaths` 指向 `agent/skills`（共享父目录）；
 *   2. 每个子目录有 `SKILL.md`，frontmatter `name` 等于目录名且是小写 kebab-case；
 *   3. description 非空（宿主靠它决定何时加载）；
 *   4. `skillPresentation.skills` 与磁盘目录一一对应，没有多写的孤儿条目；
 *   5. `references/skill-library-index.md` 列出每个目录，且没有列出不存在的目录；
 *   6. 包内没有符号链接（Windows 解压会失败）。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const skillsRoot = path.join(root, "agent/skills");
const failures = [];
const checks = [];

const plugin = JSON.parse(fs.readFileSync(path.join(root, "plugin.json"), "utf8"));
const skillPaths = plugin.agent?.skillPaths ?? [];
if (!skillPaths.includes("agent/skills")) {
  failures.push(`plugin.json agent.skillPaths 未包含 "agent/skills"（当前：${JSON.stringify(skillPaths)}）`);
}
checks.push(`skillPaths 声明共享父目录`);

const dirs = fs
  .readdirSync(skillsRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();
if (dirs.length === 0) failures.push("agent/skills 下没有任何技能目录");

const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;
const described = [];
for (const dir of dirs) {
  const skillFile = path.join(skillsRoot, dir, "SKILL.md");
  if (!fs.existsSync(skillFile)) {
    failures.push(`${dir}: 缺少 SKILL.md`);
    continue;
  }
  const text = fs.readFileSync(skillFile, "utf8");
  const front = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!front) {
    failures.push(`${dir}: SKILL.md 没有 YAML frontmatter`);
    continue;
  }
  const field = (key) => {
    const line = front[1].split(/\r?\n/).find((row) => row.startsWith(`${key}:`));
    return line ? line.slice(key.length + 1).trim().replace(/^["']|["']$/g, "") : "";
  };
  const name = field("name");
  if (name !== dir) failures.push(`${dir}: frontmatter name 是 "${name}"，必须等于目录名`);
  if (!SLUG.test(name)) failures.push(`${dir}: name "${name}" 不是小写 kebab-case`);
  if (!field("description")) failures.push(`${dir}: description 为空，宿主无法判断何时加载`);
  described.push(dir);
}
checks.push(`技能目录 ${dirs.length} 个，frontmatter 与目录名一致`);

const presentation = plugin.agent?.skillPresentation?.skills ?? {};
for (const dir of dirs) {
  if (!presentation[dir]) failures.push(`${dir}: skillPresentation.skills 缺少显示名（中文界面会显示英文 slug）`);
}
for (const key of Object.keys(presentation)) {
  if (!dirs.includes(key)) failures.push(`skillPresentation.skills.${key}: 磁盘上没有这个技能`);
}
checks.push(`skillPresentation 条目 ${Object.keys(presentation).length} 个，与目录一一对应`);

const indexPath = path.join(skillsRoot, "open-ai-canvas/references/skill-library-index.md");
if (!fs.existsSync(indexPath)) {
  failures.push("缺少 open-ai-canvas/references/skill-library-index.md");
} else {
  const index = fs.readFileSync(indexPath, "utf8");
  for (const dir of dirs) {
    const hits = index.split(`\`${dir}\``).length - 1;
    if (hits === 0) failures.push(`索引里没有列出 ${dir}`);
  }
  const listed = [...index.matchAll(/^\| .*? \| `([a-z0-9][a-z0-9-]*)` \|/gm)].map((match) => match[1]);
  for (const name of new Set(listed)) {
    if (!dirs.includes(name)) failures.push(`索引列出了不存在的技能 ${name}`);
  }
  checks.push(`索引覆盖 ${new Set(listed).size} 个技能目录`);
}

function walk(target) {
  for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
    const full = path.join(target, entry.name);
    if (entry.isSymbolicLink()) failures.push(`${path.relative(root, full)}: 是符号链接`);
    else if (entry.isDirectory()) walk(full);
  }
}
walk(skillsRoot);
checks.push("包内无符号链接");

for (const check of checks) console.log(`  · ${check}`);
if (failures.length > 0) {
  console.error(`\n打包技能门禁未通过（${failures.length} 项）：`);
  for (const failure of failures) console.error(`  ✗ ${failure}`);
  process.exit(1);
}
console.log(`打包技能门禁通过（${dirs.length} 个技能）`);
