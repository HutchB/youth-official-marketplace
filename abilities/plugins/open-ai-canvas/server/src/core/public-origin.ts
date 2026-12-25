/**
 * 浏览器 origin 的持有者。
 *
 * 单独成文件的原因：origin 被 core（后端进程拼 CORS）、canvas（画布地址）、http（302 钉定）
 * 三层同时读到。放在 http 层会让 core → http 形成向上依赖；放到 core 后依赖方向统一。
 *
 * 读取走函数而不是 `export let`：解构赋值会拷走快照，绑定变化后拿到的是旧值——
 * 这正是 0.1.5x 里"改端口后链接还指向旧 origin"的成因。
 */
import { HOST_PORT } from "./service-config.ts";

let origin = `http://127.0.0.1:${HOST_PORT}`;
let port = 0;

/** 画布页面在浏览器里的地址：优先固定 origin，搬不到时退回宿主端口。 */
export function publicOrigin(): string {
  return origin;
}

/** 抢到的固定端口；0 表示没抢到（据此判断是否已钉定）。 */
export function stablePort(): number {
  return port;
}

export function assignPublicOrigin(next: string, nextPort: number): void {
  origin = next;
  port = nextPort;
}
