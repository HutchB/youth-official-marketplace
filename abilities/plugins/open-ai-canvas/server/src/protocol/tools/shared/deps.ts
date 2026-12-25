/**
 * 工具实现的公共依赖面。
 *
 * 每个工具文件只 import 这一个模块，而不是各自去点画布 API、节点契约、工作流编译器——
 * 这样新增工具时不会顺手把某个内部模块直接连到别处，也方便在测试里整体替换。
 */
export type {
  ToolResult,
} from "./canvas-api.ts";

export {
  applyCanvasOperations,
  bridgeAdminChannelModels,
  bridgeAdminChannels,
  callCanvasApi,
  canvasUrl,
  errorResult,
  fetchCanvasDocument,
  inferGenerationMode,
  jsonResult,
  rawCanvasApi,
  readCanvasModelCatalog,
  runtimeNodeTypes,
  SKILL_API_PORT,
  textResult,
  withCanvasUrl,
} from "./canvas-api.ts";

export { canvasGraphOf, canvasRevisionOf } from "../../../canvas/canvas-document.ts";
export { BUILTIN_NODE_TYPES, NODE_SCHEMAS, normalizeNodeMetadata } from "../../../canvas/canvas-node-contract.ts";
export { compileWorkflow, setLastWorkflow } from "../../../canvas/workflow-compiler.ts";
export { callSkillTool } from "../../../canvas/canvas-skill-library.ts";
export { canvasPageViewerCount, publishCanvasCommand, publishCanvasCommandAndWait } from "../../../agent/agent-activity-hub.ts";
export { setOpenTarget } from "../../../canvas/canvas-open-target.ts";
export { publicOrigin } from "../../../core/public-origin.ts";
export { default as crypto } from "node:crypto";

/** 单次工具调用拿到的运行时能力。 */
export interface ToolDeps {
  /** 工具在执行中补充"这次操作落在哪个节点上"，供事件流/光标定位使用。 */
  hooks: { target?: (next: { nodeId?: string; title?: string }) => void };
  /** 工具之间复用（run_nodes → run_generation 这类），保持单一实现。 */
  dispatch: (name: string, args: any) => Promise<import("./canvas-api.ts").ToolResult>;
}
