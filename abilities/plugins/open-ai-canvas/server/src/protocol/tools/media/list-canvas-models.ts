/**
 * list_canvas_models：读画布自己的模型目录（`GET /api/model-catalog`）。
 *
 * 为什么值得单独一个工具：画布里能出什么图/视频，完全由这张目录决定；而智能体此前
 * 只能靠 bridge 面板的计数猜。要"看到什么模型可用、它支持哪些操作"，只有这条路。
 */
import { callCanvasApi } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  const kind = typeof args.kind === "string" ? args.kind : "";
  const result = await callCanvasApi("GET", "/api/model-catalog");
  if (result.isError) return result;
  // 画布把目录包在 {code,data:{models|items}} 里；只在本地裁字段，不改语义。
  try {
    const parsed = JSON.parse(result.content[0].text);
    const data = parsed?.data ?? parsed;
    const list = Array.isArray(data?.models) ? data.models : Array.isArray(data?.items) ? data.items : [];
    const models = (kind ? list.filter((item) => String(item?.kind ?? item?.capability ?? "") === kind) : list).map(
      (item) => ({
        id: item?.id ?? item?.code ?? null,
        name: item?.name ?? null,
        kind: item?.kind ?? item?.capability ?? null,
        operations: item?.operations ?? null,
        available: item?.available ?? null,
      }),
    );
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              count: models.length,
              filters: kind ? { kind } : {},
              models,
              note: "These are the models the canvas itself can run. A model that is not listed cannot be used by run_generation.",
            },
            null,
            2,
          ),
        },
      ],
    };
  } catch {
    return result;
  }
}
