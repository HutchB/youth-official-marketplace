#!/usr/bin/env node
/**
 * 专家团队门禁：清单、提示词、头像、文案四处对齐。
 *
 * 为什么需要它：专家与团队的错配不会在构建期报错——宿主只会在「新建会话」页
 * 静默少一个人，或者把一个 `%agent.director.name%` 原样显示出来。这里一次性钉住：
 *   1. `agent.agents[]` 的 id 唯一，`systemPromptPath` 与 `avatar` 都真实存在且留在包内；
 *   2. `agent.teams[].members` 只引用本插件的专家，责任描述非空；
 *   3. `workflowPath` 存在；
 *   4. 所有 `%key%` 占位在两份语言目录里都能解析（否则中文界面显示一段英文 key）。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const plugin = JSON.parse(fs.readFileSync(path.join(root, "plugin.json"), "utf8"));
const locales = {
  en: JSON.parse(fs.readFileSync(path.join(root, "locales/en.json"), "utf8")),
  zh: JSON.parse(fs.readFileSync(path.join(root, "locales/zh.json"), "utf8")),
};
const failures = [];
const checks = [];

const agents = plugin.agent?.agents ?? [];
const teams = plugin.agent?.teams ?? [];
if (agents.length === 0) failures.push("plugin.json 没有声明 agent.agents");
if (teams.length === 0) failures.push("plugin.json 没有声明 agent.teams");

const inside = (relative) => {
  const absolute = path.resolve(root, relative);
  return absolute.startsWith(root + path.sep) && fs.existsSync(absolute);
};

const ids = new Set();
for (const agent of agents) {
  if (ids.has(agent.id)) failures.push(`agent id 重复：${agent.id}`);
  ids.add(agent.id);
  for (const field of ["systemPromptPath", "avatar"]) {
    if (!agent[field]) continue;
    if (!inside(agent[field])) failures.push(`${agent.id}.${field} 不存在或在包外：${agent[field]}`);
  }
  if (!agent.systemPromptPath && !agent.systemPrompt) failures.push(`${agent.id}: 缺少系统提示词`);
}
checks.push(`专家 ${agents.length} 个，提示词与头像都在包内`);

// own 模式在本机解析成 custom + 空的 mcpServers/skills，宿主据此拒绝所有 MCP 工具与技能
// （~/.youth/agent-teams/agents/*/agent.json 可复现）。所以「要用画布工具」的专家
// 必须声明 all；靠提示词提醒解决不了工具根本不在清单里这件事。
const CANVAS_TOOL = /\b(add_node|apply_workflow|apply_operations|run_generation|run_nodes|list_canvas_projects|get_canvas_snapshot)\b/;
for (const agent of agents) {
  if (!agent.systemPromptPath || !inside(agent.systemPromptPath)) continue;
  const prompt = fs.readFileSync(path.join(root, agent.systemPromptPath), "utf8");
  if (CANVAS_TOOL.test(prompt) && agent.abilities !== "all") {
    failures.push(
      `${agent.id}: 提示词要求用画布工具，但 abilities=${agent.abilities ?? "(缺省)"}；own 会解析成空 mcpServers，工具进不了本轮清单`,
    );
  }
}
checks.push("用到画布工具的专家都声明了 abilities: all");

for (const team of teams) {
  if (!team.members?.length) failures.push(`team ${team.id}: 没有成员`);
  for (const member of team.members ?? []) {
    if (!member.responsibility) failures.push(`team ${team.id}: 成员缺少 responsibility`);
    if (member.agent && !ids.has(member.agent)) {
      failures.push(`team ${team.id}: 引用了不存在的专家 ${member.agent}`);
    }
    if (member.instructionsPath && !inside(member.instructionsPath)) {
      failures.push(`team ${team.id}: instructionsPath 不存在 ${member.instructionsPath}`);
    }
  }
  if (team.workflowPath && !inside(team.workflowPath)) {
    failures.push(`team ${team.id}: workflowPath 不存在 ${team.workflowPath}`);
  }
}
checks.push(`团队 ${teams.length} 支，成员引用与任务书齐备`);

// `%key%` 占位：清单里出现的每个 key 都要在两份语言目录里。
const text = JSON.stringify(plugin);
const placeholders = new Set([...text.matchAll(/"%([a-zA-Z0-9_.-]+)%"/g)].map((match) => match[1]));
for (const key of placeholders) {
  for (const [locale, catalog] of Object.entries(locales)) {
    if (!(key in catalog)) failures.push(`${locale} 缺少文案 ${key}`);
  }
}
checks.push(`文案占位 ${placeholders.size} 个，两份目录齐全`);

for (const check of checks) console.log(`  · ${check}`);
if (failures.length > 0) {
  console.error(`\n专家团队门禁未通过（${failures.length} 项）：`);
  for (const failure of failures) console.error(`  ✗ ${failure}`);
  process.exit(1);
}
console.log(`专家团队门禁通过（${agents.length} 位专家 / ${teams.length} 支团队）`);
