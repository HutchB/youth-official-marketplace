/**
 * 随包前端产物（web-dist）的存在性判断。
 *
 * 从 http/web-dist-hosting.ts 提出来，因为 core/runtime-pointing.ts 要在**准备好运行时之后**
 * 判断"这份载荷里到底有没有前端壳"，而 core 不该反向依赖 http。
 * 只做路径计算与存在性检查，不做任何 HTTP 处理。
 */
import fs from "node:fs";
import path from "node:path";
import { WEB_DIST } from "./runtime-paths.ts";

export function webIndexPath(): string | null {
  return WEB_DIST ? path.join(WEB_DIST, "index.html") : null;
}

/** 载荷里没有前端产物就等于装了个只有 API 的空壳。失败要在准备阶段就带 code 落到界面上。 */
export function hasWebBundle(): boolean {
  const index = webIndexPath();
  return Boolean(index) && fs.existsSync(index);
}
