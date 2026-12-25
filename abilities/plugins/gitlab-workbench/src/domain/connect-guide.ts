import { DEFAULT_HOST } from "./instance";

/**
 * 把「装 CLI / 登录」交给对话里的 AI。
 *
 * 这里写的是给执行者的指令，不是给用户看的帮助：每条都要能直接跑，且带失败分支。
 * 实测过的两个坑写在里面——PATH 是启动快照（不要让人重启应用），以及自建实例的浏览器
 * OAuth 回调常常走不通（直接用令牌）。
 */

export type PlatformKey = "darwin" | "win32" | "linux" | "other";

export function platformOf(userAgent: string): PlatformKey {
    if (/Windows/i.test(userAgent)) return "win32";
    if (/Mac OS X|Macintosh/i.test(userAgent)) return "darwin";
    if (/Linux/i.test(userAgent)) return "linux";
    return "other";
}

/** 每个平台的官方安装方式，用于提示词与「复制命令」。 */
export const INSTALL_COMMANDS: Record<PlatformKey, string> = {
    darwin: "brew install glab",
    win32: "winget install --id GitLab.GLab -e --accept-source-agreements --accept-package-agreements",
    linux: "sudo apt install glab   # 或：sudo dnf install glab",
    other: "https://gitlab.com/gitlab-org/cli#installation",
};

export interface ConnectTarget {
    /** 实例主机名；缺省用 gitlab.com。 */
    host?: string;
}

function hostOf(target: ConnectTarget): string {
    return target.host?.trim() || DEFAULT_HOST;
}

/** 登录这一步的公共说明：先试令牌，再试浏览器。 */
function loginSteps(host: string): string[] {
    return [
        `登录这个实例：\`glab auth login --hostname ${host} --token <token>\`。`,
        `   - 先问我要 token，不要编造。自己创建也行：打开 https://${host}/-/user_settings/personal_access_tokens ，名称填 Youth，scope 勾 api 与 read_api。`,
        `   - 自建实例常挂在 VPN / 内网后面，浏览器 OAuth 回调会失败；这时必须用 --token，不要反复试浏览器流程。`,
        `验证：\`glab auth status --hostname ${host}\` 应显示已登录；再跑 \`glab api --hostname ${host} "projects?membership=true&per_page=1"\` 应返回项目数组（可以为空）。`,
        "把每一步的实际命令与输出贴给我；失败就说明卡在哪一步、报了什么错，不要跳过或假装成功。",
    ];
}

/**
 * 「帮我装好并登录」的提示词。
 *
 * 写成可执行任务而不是一条命令：AI 能判断包管理器、能处理 sudo 与代理，装完还会自己验证。
 */
export function installAndLoginPrompt(target: ConnectTarget, platform: PlatformKey): string {
    const host = hostOf(target);
    return [
        `在这台机器上装好 GitLab CLI（glab）并登录 ${host}，最后用真实请求验证。`,
        "",
        "步骤：",
        "1. 先看现状，别重复安装：`glab --version`，以及 `where glab`（Windows）/ `which glab`（macOS、Linux）。",
        `2. 没有 glab 就安装：${INSTALL_COMMANDS[platform]}。装完确认 \`glab --version\` 能打印版本。`,
        ...loginSteps(host),
        "",
        "注意：",
        "- 不要重启 Youth，也不要改它的启动参数。插件会自己找到新装的 glab（会检查 PATH、where/which、%LOCALAPPDATA%\\Programs\\glab、WinGet Links、scoop shims 等位置）。",
        "- 不要修改我的全局 git 配置，也不要把 token 写进任何文件、命令历史或提交。",
    ].join("\n");
}

/** 已装好 CLI 但没登录时的提示词。 */
export function loginPrompt(target: ConnectTarget): string {
    const host = hostOf(target);
    return [
        `登录 GitLab 实例 ${host}。glab 已经装好了，不要重装。`,
        "",
        `1. 先看状态：\`glab auth status --hostname ${host}\`（可能报 token 失效，也要贴出来）。`,
        ...loginSteps(host),
    ].join("\n");
}

/** 目录里有 git 但认不出 GitLab 项目时，让 AI 去查原因。 */
export function diagnoseRemotePrompt(cwd: string): string {
    return [
        `帮我查一下这个目录为什么没有被识别成 GitLab 项目：${cwd}`,
        "",
        "1. `git -C <目录> remote -v` 看有哪些 remote。",
        "2. 如果 remote 指向自建 GitLab，把主机名告诉我（插件设置里要加上它）。",
        "3. 如果只有一个非 GitLab 的 remote，说明它连的是哪个服务，以及要不要加一个 GitLab remote。",
        "只读，不要改动 remote。",
    ].join("\n");
}
