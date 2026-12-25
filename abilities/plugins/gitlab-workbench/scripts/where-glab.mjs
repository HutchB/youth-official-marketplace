/**
 * 在本机验证「找不到 glab」这套定位逻辑。
 *
 * 不用启动 Youth：把 locate() 的四步按同样顺序走一遍，打印每一步的结果与最终命中的路径。
 * 用户装完 glab 仍然显示「未安装」时，跑这个脚本就能看出断在哪一步：
 *
 *   node scripts/where-glab.mjs
 *
 * 与 src/domain/glab-client.ts 的 locate() 一致：候选只看**目录**，执行时把目录放进子进程
 * 的 PATH 再按名字跑 `glab`（libuv 用这个 PATH 查找），所以整条链不需要 cmd/sh。
 */
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { promisify } from "node:util";

const run = promisify(execFile);
const windows = process.platform === "win32";
const name = windows ? "glab.exe" : "glab";

/** 以某个目录为 PATH 跑一次 `glab --version`。 */
async function probeDir(dir) {
    try {
        const { stdout } = await run("glab", ["--version"], { env: { PATH: dir }, timeout: 8000, windowsHide: true });
        return stdout.trim();
    } catch {
        return null;
    }
}

/** PATH 上的名字（不覆盖 env）。 */
async function probeName() {
    try {
        const { stdout } = await run("glab", ["--version"], { timeout: 8000, windowsHide: true });
        return stdout.trim();
    } catch {
        return null;
    }
}

async function lookupOnPath() {
    try {
        const { stdout } = await run(windows ? "where" : "which", [name], { timeout: 8000, windowsHide: true });
        return stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    } catch {
        return [];
    }
}

async function homeFromGit() {
    try {
        const { stdout } = await run("git", ["config", "--global", "--list", "--show-origin"], { timeout: 10000, windowsHide: true });
        for (const line of stdout.split(/\r?\n/)) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("file:")) continue;
            const raw = trimmed.slice(5).split("\t")[0] ?? "";
            const bytes = [];
            const value = /^"(.*)"$/.exec(raw)?.[1] ?? raw;
            for (let i = 0; i < value.length; i += 1) {
                const octal = /^[0-7]{3}$/.test(value.slice(i + 1, i + 4)) ? value.slice(i + 1, i + 4) : null;
                if (value[i] === "\\" && octal) {
                    bytes.push(parseInt(octal, 8));
                    i += 3;
                    continue;
                }
                for (const byte of new TextEncoder().encode(value[i])) bytes.push(byte);
            }
            const path = new TextDecoder().decode(new Uint8Array(bytes));
            const home = /^(.*?)[\\/]\.gitconfig$/i.exec(path)?.[1];
            if (home) return home.replace(/\\/g, "/");
        }
    } catch {
        // git 不可用：继续往下走。
    }
    return null;
}

function dirsFromHome(home) {
    if (windows) {
        const root = home.replace(/\//g, "\\").replace(/\\+$/, "");
        const local = `${root}\\AppData\\Local`;
        return [`${local}\\Programs\\glab`, `${local}\\Programs\\GitLab CLI\\bin`, `${local}\\Microsoft\\WinGet\\Links`, `${root}\\scoop\\shims`];
    }
    const root = home.replace(/\\/g, "/").replace(/\/+$/, "");
    return [`${root}/.local/bin`, `${root}/bin`];
}

const systemDirs = windows
    ? ["C:\\Program Files\\GitLab CLI\\bin", "C:\\Program Files\\glab", "C:\\ProgramData\\chocolatey\\bin"]
    : ["/usr/local/bin", "/opt/homebrew/bin", "/usr/bin", "/opt/local/bin"];

console.log(`platform: ${process.platform}`);

let hit = null;
let version = await probeName();
console.log(`1. PATH 上的 glab              → ${version ?? "未命中"}`);
if (version) hit = { step: 1, where: "PATH", version };

if (!hit) {
    const onPath = await lookupOnPath();
    console.log(`2. ${windows ? "where" : "which"} glab                → ${onPath.length ? onPath.join(", ") : "未命中"}`);
    for (const file of onPath) {
        const dir = file.slice(0, Math.max(file.lastIndexOf("/"), file.lastIndexOf("\\")));
        version = await probeDir(dir);
        console.log(`   以 ${dir} 为 PATH 运行        → ${version ?? "跑不起来"}`);
        if (version) {
            hit = { step: 2, where: file, version };
            break;
        }
    }
}

if (!hit) {
    const home = await homeFromGit();
    console.log(`3. git config 推出的家目录     → ${home ?? "拿不到"}`);
    for (const dir of [...(home ? dirsFromHome(home) : []), ...systemDirs]) {
        version = await probeDir(dir);
        const exists = existsSync(`${dir}${windows ? "\\" : "/"}${name}`);
        console.log(`   ${exists ? "存在" : "缺失"}  ${dir}  → ${version ?? "跑不起来"}`);
        if (version) {
            hit = { step: 3, where: `${dir}${windows ? "\\" : "/"}${name}`, version };
            break;
        }
    }
}

console.log("");
if (hit) {
    console.log(`命中：第 ${hit.step} 步 → ${hit.where}（${hit.version}）`);
    process.exitCode = 0;
} else {
    console.log("所有候选都没命中：glab 确实不在这台机器上，或装在别的目录。");
    process.exitCode = 1;
}
