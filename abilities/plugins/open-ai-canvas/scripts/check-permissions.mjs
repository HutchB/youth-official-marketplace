#!/usr/bin/env node
/**
 * 权限门禁：用到的宿主 API 必须在 plugin.json#permissions 里声明。
 *
 * 为什么需要它：宿主的 `ctx.<api>` 大多是 `require(permission)` —— 没声明就**抛异常**，
 * 而抛在激活早期会中断整次 activate，后面的插槽注册全部不发生。表现是「插件已启用、
 * 但侧栏/活动栏/输入栏什么都没有」，控制台之外没有任何提示。
 * 本插件踩过一次：`ctx.conversation.on` 需要 `agent.session.read`，没声明，
 * 侧栏工作区视图因此一直不出现。
 *
 * 只查有明确归属的 API，不做穷举猜测：新 API 出现时按需补一行。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "plugin.json"), "utf8"));
const declared = new Set(manifest.permissions ?? []);

const RULES = [
  [/\bctx\.conversation\.on\s*\(/, "agent.session.read"],
  [/\bctx\.conversation\.(sendPrompt|createSession|insertText|abort)\s*\(/, "agent.session.write"],
  [/\bctx\.conversation\.(getGenerationMetrics|onGenerationMetrics)\s*\(/, "agent.session.metrics"],
  [/\bctx\.ai\./, "ai.complete"],
  [/\bctx\.media\./, "media.provider.register"],
  [/\bctx\.skills\b/, "agent.skills.control"],
  [/\bctx\.agent\.registerTool\s*\(/, "agent.tools.control"],
  [/\bctx\.ui\.openExternal\s*\(/, "shell.openExternal"],
  [/\bctx\.ui\.registerWorkspaceView\s*\(/, "ui.slot.workspace-view"],
  [/\bctx\.ui\.registerActivityTab\s*\(/, "ui.slot.activity-tab"],
  [/\bctx\.ui\.registerAbilityDetailSlot\s*\(/, "ui.slot.ability-detail"],
  [/\bctx\.ui\.registerInputAction\s*\(/, "ui.slot.input-action"],
  [/\bctx\.ui\.registerToolCallSlot\s*\(/, "ui.slot.tool-call"],
  [/\bctx\.ui\.registerTurnCard\s*\(/, "ui.slot.turn-card"],
  [/\bctx\.ui\.registerHeaderAction\s*\(/, "ui.slot.header-action"],
];

function walk(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else if (/\.tsx?$/.test(entry.name) && !full.includes(`${path.sep}test${path.sep}`)) acc.push(full);
  }
  return acc;
}

const failures = [];
const checks = [];
for (const file of walk(path.join(root, "src"))) {
  const text = fs.readFileSync(file, "utf8");
  const relative = path.relative(root, file);
  for (const [pattern, permission] of RULES) {
    if (!pattern.test(text)) continue;
    if (declared.has(permission)) continue;
    failures.push(`${relative} 使用了需要 ${permission} 的 API，但 plugin.json 没有声明该权限`);
  }
}
checks.push(`检查 ${walk(path.join(root, "src")).length} 个源文件的宿主 API 权限`);

// storage 是成对的：读与写分别在 plugin.json 里声明，不能只声明一个。
if (/\bctx\.storage\.readFile\s*\(/.test(fs.readFileSync(path.join(root, "src/domain/canvas-settings.ts"), "utf8")) && !declared.has("storage.read")) {
  failures.push("使用了 ctx.storage.readFile，但没有声明 storage.read");
}
if (/\bstorage\.writeFile\s*\(/.test(fs.readFileSync(path.join(root, "src/domain/canvas-settings.ts"), "utf8")) && !declared.has("storage.write")) {
  failures.push("使用了 storage.writeFile，但没有声明 storage.write");
}
checks.push("存储读写权限成对声明");

for (const check of checks) console.log(`  · ${check}`);
if (failures.length > 0) {
  console.error(`\n权限门禁未通过（${failures.length} 项）：`);
  for (const failure of failures) console.error(`  ✗ ${failure}`);
  process.exit(1);
}
console.log(`权限门禁通过（${declared.size} 个已声明权限）`);
