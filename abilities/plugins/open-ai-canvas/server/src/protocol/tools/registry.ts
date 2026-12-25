/**
 * 工具注册表：工具名 → 实现，唯一装配点。
 *
 * 为什么集中在这一处：之前是 mcp-protocol-server.ts 里一个 620 行的 switch，加一个工具
 * 要同时改三处（目录、switch、分组表），漏一处就是"工具在列表里但调不通"。
 * 现在每个工具一个文件、一个 handler，这里只做映射；校验脚本会比对：
 * 目录里声明的工具 === 注册表里的工具。
 */
import type { ToolResult } from "./shared/canvas-api.ts";
import type { ToolDeps } from "./shared/deps.ts";

import { handle as applyOperations } from "./workflow/apply-operations.ts";
import { handle as applyWorkflow } from "./workflow/apply-workflow.ts";
import { handle as buildDramaWorkflow } from "./workflow/build-drama-workflow.ts";
import { handle as exportWorkflow } from "./workflow/export-workflow.ts";
import { handle as connectNodes } from "./connections/connect-nodes.ts";
import { handle as deleteConnection } from "./connections/delete-connection.ts";
import { handle as listConnections } from "./connections/list-connections.ts";
import { handle as getTask } from "./generation/get-task.ts";
import { handle as listAssets } from "./generation/list-assets.ts";
import { handle as cancelTask } from "./generation/cancel-task.ts";
import { handle as runGeneration } from "./generation/run-generation.ts";
import { handle as runNodes } from "./generation/run-nodes.ts";
import { handle as waitForTask } from "./generation/wait-for-task.ts";
import { handle as addNode } from "./nodes/add-node.ts";
import { handle as deleteNode } from "./nodes/delete-node.ts";
import { handle as duplicateNode } from "./nodes/duplicate-node.ts";
import { handle as getNodeSchema } from "./nodes/get-node-schema.ts";
import { handle as listNodeTypes } from "./nodes/list-node-types.ts";
import { handle as updateNode } from "./nodes/update-node.ts";
import { handle as clickCanvas } from "./preview/click-canvas.ts";
import { handle as pageSnapshot } from "./preview/page-snapshot.ts";
import { handle as waitForUi } from "./preview/wait-for-ui.ts";
import { handle as scrollCanvas } from "./preview/scroll-canvas.ts";
import { handle as canvasKeyboard } from "./preview/canvas-keyboard.ts";
import { handle as focusNode } from "./preview/focus-node.ts";
import { handle as getCanvasState } from "./preview/get-canvas-state.ts";
import { handle as getSnapshot } from "./preview/get-snapshot.ts";
import { handle as createProject } from "./projects/create-project.ts";
import { handle as deleteProject } from "./projects/delete-project.ts";
import { handle as getProject } from "./projects/get-project.ts";
import { handle as listProjects } from "./projects/list-projects.ts";
import { handle as getSkill } from "./skills/get-skill.ts";
import { handle as listAddedSkills } from "./skills/list-added-skills.ts";
import { handle as listSkillFiles } from "./skills/list-skill-files.ts";
import { handle as listSkillPresets } from "./skills/list-skill-presets.ts";
import { handle as listSkills } from "./skills/list-skills.ts";
import { handle as readSkillFile } from "./skills/read-skill-file.ts";
import { handle as searchSkillFiles } from "./skills/search-skill-files.ts";
import { handle as setSkillAdded } from "./skills/set-skill-added.ts";
import { handle as listWorkspaceProjects } from "./workspace/list-workspace-projects.ts";
import { handle as listWorkspaceUnits } from "./workspace/list-workspace-units.ts";
import { handle as listCanvasModels } from "./media/list-canvas-models.ts";
import { handle as getAccountQuota } from "./media/get-account-quota.ts";
import { handle as shareCanvas } from "./projects/share-canvas.ts";
import { handle as getSyncStatus } from "./projects/get-sync-status.ts";

export type ToolHandler = (name: string, args: any, deps: ToolDeps) => Promise<ToolResult>;

export const TOOL_HANDLERS: Record<string, ToolHandler> = {
  // 项目
  list_canvas_projects: listProjects,
  share_canvas: shareCanvas,
  get_sync_status: getSyncStatus,
  get_canvas_project: getProject,
  create_canvas_project: createProject,
  delete_canvas_project: deleteProject,
  // 节点
  add_node: addNode,
  update_node: updateNode,
  delete_node: deleteNode,
  duplicate_node: duplicateNode,
  list_node_types: listNodeTypes,
  get_node_schema: getNodeSchema,
  // 连线
  connect_nodes: connectNodes,
  delete_connection: deleteConnection,
  list_connections: listConnections,
  // 生成
  run_generation: runGeneration,
  run_nodes: runNodes,
  wait_for_task: waitForTask,
  get_task: getTask,
  list_assets: listAssets,
  cancel_task: cancelTask,
  // 实时预览
  focus_canvas_node: focusNode,
  click_canvas: clickCanvas,
  canvas_page_snapshot: pageSnapshot,
  wait_for_ui: waitForUi,
  scroll_canvas: scrollCanvas,
  canvas_keyboard: canvasKeyboard,
  get_canvas_snapshot: getSnapshot,
  get_canvas_state: getCanvasState,
  list_canvas_models: listCanvasModels,
  get_account_quota: getAccountQuota,
  // 编排
  apply_workflow: applyWorkflow,
  build_drama_workflow: buildDramaWorkflow,
  export_workflow: exportWorkflow,
  apply_operations: applyOperations,
  // 技能库
  list_skills: listSkills,
  get_skill: getSkill,
  list_skill_files: listSkillFiles,
  read_skill_file: readSkillFile,
  search_skill_files: searchSkillFiles,
  list_added_skills: listAddedSkills,
  set_skill_added: setSkillAdded,
  list_skill_presets: listSkillPresets,
  // 工作区
  list_workspace_projects: listWorkspaceProjects,
  list_workspace_units: listWorkspaceUnits,
};

export const TOOL_NAMES = Object.keys(TOOL_HANDLERS);
