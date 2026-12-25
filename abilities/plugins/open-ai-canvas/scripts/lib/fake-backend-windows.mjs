/**
 * Windows 下验证脚本的假后端适配。
 *
 * shim 在 Windows 按 `yingce-backend.exe` 拉起后端，而验证脚本里的假后端是 Node
 * 脚本，不能直接当作 PE 执行。这里把当前 node 进程复制（或硬链）为
 * `yingce-backend.exe`，再通过 `NODE_OPTIONS=--require` 预加载假后端源码。
 * 预加载脚本会跳过 shim 自身（argv[1] 是 boot.mjs），只在实际后端进程里启动。
 */
import { chmodSync, copyFileSync, linkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function windowsFakeBackendEnv(preloadPath, fakeSource) {
  const source = String(fakeSource).replace(/^#!.*\r?\n/, "");
  writeFileSync(
    preloadPath,
    `if (/boot\\.mjs$/.test(String(process.argv[1] ?? ""))) return;\n${source}\n`,
  );
  return { NODE_OPTIONS: `--require "${preloadPath.split("\\").join("/")}"` };
}

/**
 * 在 runtimeDir 内准备运行时可执行文件。
 * 非 Windows 保持原来的 Node shebang 脚本；Windows 返回需要传给 shim 的 NODE_OPTIONS 环境。
 */
export function prepareFakeBackend(runtimeDir, fakeSource, preloadPath) {
  if (process.platform !== "win32") {
    const binary = join(runtimeDir, "yingce-backend");
    writeFileSync(binary, fakeSource);
    chmodSync(binary, 0o755);
    return { env: {} };
  }
  const executable = join(runtimeDir, "yingce-backend.exe");
  try {
    linkSync(process.execPath, executable);
  } catch {
    copyFileSync(process.execPath, executable);
  }
  return { env: windowsFakeBackendEnv(preloadPath, fakeSource) };
}