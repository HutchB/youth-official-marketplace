import type { GlabClient } from "../../../domain/glab-client";
import type { RemoteTarget } from "../../../domain/instance";
import { type RepoFileReader, projectAtPathDetailed, projectFromGitFiles } from "../../../domain/project-locator";

/**
 * What a folder turned out to be.
 *
 * `git-unavailable` 存在是因为：macOS 上 `/usr/bin/git` 还是 Xcode shim 时宿主会拒绝启动它，
 * 此时「读不出来」不等于「不是克隆」，面板要说真话。
 */
export type ProjectProbeResult =
    /** `matched=false`：remote 指向的地址不在已配置实例里（同一台服务器的内网地址是常见情形）。 */
    | { kind: "project"; target: RemoteTarget; matched: boolean }
    | { kind: "none" }
    | { kind: "git-unavailable" };

/**
 * 结论的有效期。
 *
 * 目录不是既定事实：用户会在会话开着的时候 clone、加 origin、装命令行工具、授权 `fs.read`。
 * 把「不是仓库」永久缓存下来，用户会以为修好了也得重启。
 */
export const FRESH_MS: Record<ProjectProbeResult["kind"], number> = {
    project: 5 * 60_000,
    none: 20_000,
    "git-unavailable": 10_000,
};

/** 一个长会话里最多记多少个目录（每个条目还带一个定时器）。 */
const MAX_ENTRIES = 32;

interface Entry {
    result: ProjectProbeResult;
    at: number;
}

/**
 * 记住每个目录属于哪个 GitLab 项目，让活动面板在渲染期只做一次纯读。
 *
 * 两个来源，顺序固定：`git remote -v` → 目录自己的 `.git/config`。后者是 git 跑不起来时
 * 唯一能认出克隆的路径。结论会过期并原地重探，会话不换目录也能跟上用户的修复。
 */
export class ProjectProbeCache {
    private readonly entries = new Map<string, Entry>();
    private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
    private readonly running = new Set<string>();
    private readonly listeners = new Set<() => void>();
    private version = 0;
    private disposed = false;

    constructor(
        private readonly glab: GlabClient,
        private readonly hosts: () => readonly string[],
        private readonly onFound?: (target: RemoteTarget, cwd: string) => void,
        private readonly files?: RepoFileReader,
    ) {}

    subscribe = (listener: () => void): (() => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    getVersion = (): number => this.version;

    /** 缓存里的结论（可能已过期，直到后台重探落地）。 */
    peek(cwd: string): ProjectProbeResult | undefined {
        return this.entries.get(cwd)?.result;
    }

    /** 没有结论或结论已过期时才探。 */
    probe(cwd: string): void {
        if (this.disposed || this.running.has(cwd)) return;
        const entry = this.entries.get(cwd);
        if (entry && Date.now() - entry.at < FRESH_MS[entry.result.kind]) return;
        this.start(cwd);
    }

    /** 强制重探，旧结论留在屏幕上直到新的落地。 */
    refresh(cwd: string): void {
        if (this.disposed) return;
        this.running.delete(cwd);
        this.start(cwd);
    }

    /** 结论不是项目时立刻重探（面板重新可见、窗口重新获得焦点时调用）。 */
    recheck(cwd: string): void {
        const entry = this.entries.get(cwd);
        if (!entry || entry.result.kind !== "project") {
            this.refresh(cwd);
            return;
        }
        if (Date.now() - entry.at >= FRESH_MS.project) this.refresh(cwd);
    }

    /** 从头重探一个目录（用户刚授权 `fs.read`、刚装好 git 之后）。 */
    retry(cwd: string): void {
        this.refresh(cwd);
    }

    /** 忘记一个目录（`git init`、加 remote、换实例之后）。 */
    invalidate(cwd: string): void {
        this.clearTimer(cwd);
        this.entries.delete(cwd);
        this.bump();
    }

    /** 插件停用：清掉所有定时器。 */
    dispose(): void {
        this.disposed = true;
        for (const timer of this.timers.values()) clearTimeout(timer);
        this.timers.clear();
        this.entries.clear();
        this.listeners.clear();
    }

    private start(cwd: string): void {
        this.running.add(cwd);
        void this.resolve(cwd)
            .catch((): ProjectProbeResult => ({ kind: "none" }))
            .then((result) => {
                if (this.disposed) return;
                this.store(cwd, result);
                if (result.kind === "project") this.onFound?.(result.target, cwd);
            })
            .finally(() => {
                this.running.delete(cwd);
                this.bump();
            });
    }

    private store(cwd: string, result: ProjectProbeResult): void {
        this.entries.delete(cwd);
        this.entries.set(cwd, { result, at: Date.now() });
        while (this.entries.size > MAX_ENTRIES) {
            const oldest = this.entries.keys().next().value;
            if (oldest === undefined) break;
            this.invalidate(oldest);
        }
        this.scheduleRefresh(cwd, FRESH_MS[result.kind]);
    }

    private scheduleRefresh(cwd: string, delayMs: number): void {
        this.clearTimer(cwd);
        const timer = setTimeout(() => {
            this.timers.delete(cwd);
            if (this.disposed) return;
            this.refresh(cwd);
        }, delayMs);
        (timer as { unref?: () => void }).unref?.();
        this.timers.set(cwd, timer);
    }

    private clearTimer(cwd: string): void {
        const timer = this.timers.get(cwd);
        if (timer !== undefined) clearTimeout(timer);
        this.timers.delete(cwd);
    }

    private bump(): void {
        this.version += 1;
        for (const listener of this.listeners) listener();
    }

    private async resolve(cwd: string): Promise<ProjectProbeResult> {
        const hosts = this.hosts();
        const fromGit = await projectAtPathDetailed(this.glab, cwd, hosts);
        if (fromGit) return this.settle(fromGit.target, fromGit.matched, hosts);

        const gitStarted = this.glab.didGitStart(cwd);
        const fromDisk = this.files ? await projectFromGitFiles(this.files, cwd, hosts).catch(() => null) : null;
        if (fromDisk?.kind === "project") return this.settle(fromDisk.target, fromDisk.matched, hosts);
        if (gitStarted) return { kind: "none" };
        return { kind: "git-unavailable" };
    }

    /**
     * 把「remote 地址」对齐到「已配置实例」。
     *
     * 同一个 GitLab 常有两个地址：内网 IP:端口 与对外域名。克隆用的往往是前者，而用户登录的是
     * 后者——只按 host 字符串比较就会把好好的克隆判成「不是 GitLab 项目」。
     * 这里在 host 不一致时，拿同一个项目路径去已配置实例上找一次；找得到就认为它们是同一处，
     * 后续请求都走已配置实例（也才有凭据可用）。
     */
    private async settle(target: RemoteTarget, matched: boolean, hosts: readonly string[]): Promise<ProjectProbeResult> {
        // 先看 remote 自己的地址：host 匹配但账号没登录过这台服务器时，请求会以匿名身份发出去，
        // 私有项目一律 404——所以「host 相等」不足以说明这条地址可用，要真解析出项目 id。
        if (await this.resolves(target.host, target.path)) return { kind: "project", target, matched };
        const configured = hosts
            .map((host) => host.trim().toLowerCase())
            .filter(Boolean)
            .filter((host) => host !== target.host);
        for (const host of configured) {
            if (await this.resolves(host, target.path)) return { kind: "project", target: { host, path: target.path }, matched: true };
        }
        return { kind: "project", target, matched: false };
    }

    /**
     * 这个目录（或它的上层）是不是某个配置项目的克隆。
     *
     * 这里**每次都现解析**，不用缓存结论：缓存里可能留着项目克隆之前的「不是项目」，
     * 一旦信了它，「交给 AI」就会把克隆会话当成普通对话，于是 `chatCwd` 被记成项目目录，
     * 之后设置里选「普通对话」也仍然投递在项目会话里——这就是投递目标不生效的成因。
     */
    async isProjectDir(cwd: string): Promise<boolean> {
        const result = await this.resolve(cwd);
        return result.kind === "project";
    }

    /** 这台服务器上能不能真的读到这个项目（`projectRef` 退回编码路径不算命中）。 */
    private async resolves(host: string, path: string): Promise<boolean> {
        const resolved = await this.glab.projectRef(host, path).catch(() => null);
        return typeof resolved === "string" && /^\d+$/.test(resolved);
    }
}
