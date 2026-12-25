#!/usr/bin/env node
/**
 * 侧栏视图门禁：图标必须是宿主能解析的 iconify class。
 *
 * 宿主原文（PluginWorkspaceViewContribution.icon）：`Sidebar entry icon as an iconify class
 * string (e.g. "icon-[solar--widget-5-linear]") — NOT a React node`。传 data URL 不会报错，
 * 只会被当成 class 名拼进 <span class>，侧栏项于是没有图形——用户看到的就是
 * 「插件装了但侧栏没有」。这类形状只有靠一次 `npm test` 才拦得住。
 */
// 侧栏图标必须是宿主能解析的 iconify class（PluginWorkspaceViewContribution.icon）。
import fs from "node:fs";
const source = fs.readFileSync("src/index.tsx", "utf8");
const block = source.slice(source.indexOf("registerWorkspaceView({"), source.indexOf("label: \"%view.label%\""));
const m = /icon:\s*"([^"]+)"/.exec(block);
const icon = m?.[1] ?? "";
const ok = /^icon-\[[a-z0-9-]+--[a-z0-9-]+\]$/.test(icon);
console.log(`${ok ? "PASS" : "FAIL"}  workspace view icon=${icon || "(missing)"}`);
if (!ok) process.exit(1);
