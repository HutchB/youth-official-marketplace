import { DEFAULT_HOST, normalizeHost } from "./instance";

/** The slice of `ctx.command.run` the workbench needs; tests pass a fake. */
export type CommandRunner = (
    file: string,
    args: string[],
    options?: { cwd?: string; timeoutMs?: number; env?: Record<string, string> },
) => Promise<{ stdout: string; stderr: string; exitCode: number | null }>;

export type GlabErrorCode =
    | "not-installed"
    | "not-authenticated"
    /** 401 且 GitLab 明确说 token 失效 / 被撤销：重新登录即可，不用重装。 */
    | "token-invalid"
    | "not-found"
    | "forbidden"
    | "rate-limited"
    | "command-disabled"
    | "failed";

/** A `glab` / `git` failure the UI can explain: missing CLI, missing login, or an API error. */
export class GlabError extends Error {
    constructor(
        readonly code: GlabErrorCode,
        message: string,
        readonly stderr = "",
    ) {
        super(message);
        this.name = "GlabError";
    }
}

const TIMEOUT_MS = 60_000;
/** GitLab 的默认上限就是 100；再大也只会被截断。 */
export const PER_PAGE = 100;
/** 分页的硬上限：防止某个列表在误传滤条件时把整个实例都拉下来。 */
export const MAX_PAGES = 20;

function isMissingBinary(error: unknown): boolean {
    const text = error instanceof Error ? `${error.message} ${(error as { code?: string }).code ?? ""}` : String(error);
    return /ENOENT|not found|no such file/i.test(text);
}

/** The host refuses commands the user switched off in the plugin's settings. */
function isCommandDisabled(error: unknown): boolean {
    return /command disabled|disabled by user|permission denied: agent\.command\.run/i.test(error instanceof Error ? error.message : String(error));
}

function findTokenInUnknown(value: unknown, depth = 0): string | undefined {
    if (depth > 4 || value === null || value === undefined) return undefined;
    if (typeof value === "string") return value.trim() || undefined;
    if (Array.isArray(value)) {
        for (const item of value) {
            const found = findTokenInUnknown(item, depth + 1);
            if (found) return found;
        }
        return undefined;
    }
    if (typeof value === "object") {
        for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
            if (/token/i.test(key)) {
                const found = findTokenInUnknown(item, depth + 1);
                if (found) return found;
            }
        }
    }
    return undefined;
}

/** 从 glab 的 302 拒绝错误里提取「原域名 → 重定向目标域名」。 */
function parseRedirectError(error: unknown): { from: string; to: string } | null {
    const text = error instanceof GlabError ? `${error.message}\n${error.stderr}` : error instanceof Error ? error.message : String(error);
    if (!/refusing to follow the \d{3} redirect|would resend this (?:GET|POST|PUT|PATCH|DELETE)/i.test(text)) return null;
    const fromRaw = /(?:Put|Post|Patch|Delete|Get)\s+"https?:\/\/([^/"]+)/i.exec(text)?.[1] ?? /from https?:\/\/([^/"]+)/i.exec(text)?.[1];
    const toRaw = /redirect from https?:\/\/([^/"]+)/i.exec(text)?.[1] ?? /Location:\s*https?:\/\/([^/"]+)/i.exec(text)?.[1];
    if (!fromRaw || !toRaw) return null;
    const from = normalizeHost(fromRaw);
    const to = normalizeHost(toRaw);
    if (!from || !to || from === to) return null;
    return { from, to };
}

function classify(stderr: string): GlabErrorCode | null {
    // 令牌过期 / 被撤销是「重新登录」，不是「没装 CLI」，也不是「没登录过」。
    if (/invalid_token|Token was revoked|token.*(expired|revoked)/i.test(stderr)) return "token-invalid";
    if (/not logged in|no GitLab hosts|authentication required|initialise the CLI with|401|Unauthorized/i.test(stderr)) return "not-authenticated";
    if (/\b403\b|Forbidden|insufficient_scope/i.test(stderr)) return "forbidden";
    if (/\b404\b|Not Found|404 Not Found/i.test(stderr)) return "not-found";
    if (/\b429\b|Too Many Requests|rate limit/i.test(stderr)) return "rate-limited";
    return null;
}

/**
 * 候选目录。
 *
 * 只列目录：执行时把目录放进子进程的 `PATH` 再按名字跑 `glab`，这样既不需要知道完整路径，
 * 也不需要 shell（宿主只放行声明过的命令名，绝对路径会被拒）。
 */
const WINDOWS_SYSTEM_DIRS = [String.raw`C:\Program Files\GitLab CLI\bin`, String.raw`C:\Program Files\glab`, String.raw`C:\ProgramData\chocolatey\bin`];

const UNIX_DIRS = ["/usr/local/bin", "/opt/homebrew/bin", "/usr/bin", "/opt/local/bin"];

/** winget 把 glab 装在 `%LOCALAPPDATA%\Programs\glab`；scoop 在 `~\scoop\shims`。 */
function candidateDirsFromHome(home: string, windows: boolean): string[] {
    if (windows) {
        const root = home.replace(/\//g, "\\").replace(/\\+$/, "");
        const local = `${root}\\AppData\\Local`;
        return [
            `${local}\\Programs\\glab`,
            `${local}\\Programs\\GitLab CLI\\bin`,
            `${local}\\Microsoft\\WinGet\\Links`,
            `${root}\\scoop\\shims`,
        ];
    }
    const root = home.replace(/\\/g, "/").replace(/\/+$/, "");
    return [`${root}/.local/bin`, `${root}/bin`, `${root}/.local/state/nix/profiles/profile/bin`];
}

/**
 * 从 `git config --global --list --show-origin` 的首行取出家目录。
 *
 * git 会把非 ASCII 路径转义：`file:"C:/Users/\350\257\270.../.gitconfig"`，所以先按 UTF-8
 * 把这些转义还原，再砍掉 `/.gitconfig`。返回正斜杠形式（与 git 自己的输出一致）。
 */
export function homeFromGitConfig(text: string): string | null {
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (!line.startsWith("file:")) continue;
        const origin = line.slice("file:".length).split("\t")[0] ?? "";
        const path = decodeGitPath(origin);
        const match = /^(.*?)[\\/]\.gitconfig$/i.exec(path);
        if (match?.[1]) return match[1].replace(/\\/g, "/");
    }
    return null;
}

/** 还原 git 输出里的 `\\NNN` 八进制转义与 `%XX`。 */
export function decodeGitPath(raw: string): string {
    const quoted = /^"(.*)"$/.exec(raw.trim());
    const value = quoted ? quoted[1]! : raw.trim();
    const bytes: number[] = [];
    for (let i = 0; i < value.length; i += 1) {
        const char = value[i]!;
        if (char === "\\" && /^[0-7]{3}$/.test(value.slice(i + 1, i + 4))) {
            bytes.push(parseInt(value.slice(i + 1, i + 4), 8));
            i += 3;
            continue;
        }
        if (char === "%" && /^[0-9a-fA-F]{2}$/.test(value.slice(i + 1, i + 3))) {
            bytes.push(parseInt(value.slice(i + 1, i + 3), 16));
            i += 2;
            continue;
        }
        const encoded = new TextEncoder().encode(char);
        for (const byte of encoded) bytes.push(byte);
    }
    try {
        return new TextDecoder("utf-8", { fatal: false }).decode(new Uint8Array(bytes));
    } catch {
        return value;
    }
}

/**
 * 解析 `glab` 可执行文件。
 *
 * 用户在对话里让 AI 装好 glab 之后，Youth 进程的 PATH 是启动时的快照，看不到新装的路径，
 * 于是 `glab` 仍然 ENOENT——面板一直说「没有安装」。这里先试 PATH 上的名字，再用 `where` /
 * `which` 问系统，最后看几个常见安装位置。解析结果缓存；重试时清缓存重新解析。
 */
/** 解析结果按 runner 身份缓存：测试与运行期各自独立，不会互相污染。 */
const RESOLVE_CACHE = new WeakMap<object, string | null>();

/** `host:path` → API 项目 id。切换项目/刷新时不必重复解析。 */
const PROJECT_REF_CACHE = new Map<string, string>();

export interface ApiOptions {
    /** 实例主机名；缺省用客户端默认实例。 */
    host?: string;
    method?: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
    /** 查询参数（GET / DELETE）或请求体字段（其余方法）。值统一按字符串传。 */
    fields?: Record<string, string | number | boolean | undefined>;
    timeoutMs?: number;
}

/** 一次解析的结果：怎么跑、跑哪个文件。 */
type ExecMode = { kind: "direct"; file: string } | { kind: "shell"; file: string } | { kind: "env-path"; file: string; dir: string };

function describeMode(mode: ExecMode): string {
    return mode.file;
}

function isPath(file: string): boolean {
    return file.includes("/") || file.includes("\\");
}

/** 去掉最后一段（文件或目录名）。 */
function dirOf(path: string): string {
    const cut = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
    return cut > 0 ? path.slice(0, cut) : "";
}

/**
 * GitLab 客户端：所有网络访问都经用户自己的 `glab`。
 *
 * 插件不持有 token：登录由 `glab auth login` 完成，
 * 凭据留在 CLI 自己的配置里。多实例靠每次调用都带上 `--hostname`：不传时 `glab` 会按当前
 * 目录的 `git remote` 猜，猜错就会把 A 实例的数据读到 B 实例上。
 */
export class GlabClient {
    private readonly gitStarted = new Map<string, boolean>();

    constructor(
        private readonly run: CommandRunner,
        private readonly defaultHost: string = DEFAULT_HOST,
    ) {}

    /**
     * glab 怎么跑。三种命中方式对应三种调用：PATH 上的名字、shell 包一层绝对路径、或
     * 「把所在目录塞进子进程 PATH 再按名字跑」。
     */
    private mode: ExecMode | null = null;
    private resolved = false;

    /** 用户在设置里手填的 glab 路径；填了就先试它。 */
    private preferredPath: string | null = null;

    /** 上一次定位失败的原因（未声明 / 命令被关 / 到处都没有）。 */
    private lastFailure: string | null = null;

    /**
     * 宿主的门禁状态。
     *
     * `command-disabled` = 插件设置里把 `glab` 关了；`undeclared` = 清单没声明。两者都会让
     * **所有**候选（名字、where、env-PATH）同时失败，症状和「没装」一模一样，必须单独说出来。
     */
    private blocked: "command-disabled" | "undeclared" | null = null;

    /** 上一次探测失败的原因，用于把「未找到」讲清楚。 */
    describeLastFailure(): string | null {
        return this.lastFailure;
    }

    /** 宿主是否拦住了 `glab`（被关 / 未声明）。 */
    describeBlocked(): "command-disabled" | "undeclared" | null {
        return this.blocked;
    }

    /**
     * 逐个探测插件需要的命令现在能不能跑。
     *
     * 宿主要求每条命令单独授权，升级后可能被重置；一旦 `git`、`where` 没有授权，
     * 「从 git config 推家目录」「where 找路径」两条路一起断，只剩下猜目录。把每个命令的
     * 状态列出来，用户就知道该在设置里勾哪几个。
     */
    async probeCommands(): Promise<Array<{ name: string; state: "ok" | "disabled" | "undeclared" | "missing" }>> {
        const names = ["glab", "git", "where", "which", "cmd", "sh"];
        const results: Array<{ name: string; state: "ok" | "disabled" | "undeclared" | "missing" }> = [];
        for (const name of names) {
            try {
                // 只看「能不能启动」：`where --version`、`cmd --version` 这类会以非零码退出，
                // 但命令本身是可用且已授权的。此前按退出码判定，于是全绿的开关被显示成灰的。
                await this.run(name, ["--version"], { timeoutMs: 6_000 });
                results.push({ name, state: "ok" });
            } catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                if (/command disabled by user/i.test(message)) results.push({ name, state: "disabled" });
                else if (/command not declared/i.test(message)) results.push({ name, state: "undeclared" });
                // 抛错但错误里带着退出码/输出，说明进程起来了，只是不认这个参数。
                else if (/exited with|exit code|usage:|not recognized/i.test(message)) results.push({ name, state: "ok" });
                else results.push({ name, state: "missing" });
            }
        }
        return results;
    }

    /** 一次可用于排错的原始探测：`glab --version` 的输出或错误原文。 */
    async diagnose(): Promise<{ ok: boolean; detail: string }> {
        try {
            const result = await this.run("glab", ["--version"], { timeoutMs: 8_000 });
            if (result.exitCode === 0) return { ok: true, detail: result.stdout.trim().split(/\r?\n/)[0] ?? "glab" };
            return { ok: false, detail: result.stderr.trim() || `glab exited with ${String(result.exitCode)}` };
        } catch (error) {
            return { ok: false, detail: error instanceof Error ? error.message : String(error) };
        }
    }

    setPreferredPath(path: string | null): void {
        const next = path?.trim() || null;
        if (next === this.preferredPath) return;
        this.preferredPath = next;
        this.forgetExecutable();
    }

        /** 忘掉项目 id 缓存（换了实例或项目被迁移时用）。 */
    forgetProjects(): void {
        PROJECT_REF_CACHE.clear();
    }

    /** 强制重新解析（用户刚装好 glab 时调用）。 */
    forgetExecutable(): void {
        this.mode = null;
        this.resolved = false;
        RESOLVE_CACHE.delete(this.run as unknown as object);
    }

    /** Whether the previous `git` call in `cwd` got as far as starting the process. */
    didGitStart(cwd: string): boolean {
        return this.gitStarted.get(cwd) !== false;
    }

    /**
     * 找到能跑 glab 的方式，返回它解析到的路径（没有则 `null`）。
     *
     * 关键约束：宿主的 `command.run` 只放行 plugin.json 声明过的**命令名**，绝对路径会被拒。
     * 而 Youth 进程的 `PATH` 是启动快照，AI 刚装好的 glab 不在里面。于是按「代价从低到高」：
     *
     *  1. `glab`（PATH 里就有它时，一次调用搞定）；
     *  2. `where` / `which` 给出的绝对路径 → `cmd /c <path>` 或 `sh -c '<path>'`；
     *  3. **不依赖 shell**：把候选目录放进子进程的 `PATH`，再按名字跑 `glab`
     *     （libuv 用传入 env 的 PATH 查找，实测可用）——用户没允许运行 cmd/sh 时靠这条；
     *  4. 候选目录从 `git config --global --list --show-origin` 推出的家目录拼出来
     *     （git 是声明过的命令，不需要 shell）。
     */
    async locate(): Promise<string | null> {
        if (this.resolved) return this.mode ? describeMode(this.mode) : null;
        this.resolved = true;
        this.lastFailure = null;
        this.blocked = null;
        const cached = RESOLVE_CACHE.get(this.run as unknown as object);
        if (cached !== undefined) {
            this.mode = cached ? (JSON.parse(cached) as ExecMode) : null;
            return this.mode ? describeMode(this.mode) : null;
        }

        const tried = new Set<string>();
        const attemptFile = async (file: string): Promise<string | null> => {
            if (!file || tried.has(file)) return null;
            tried.add(file);
            // 名字：直接跑；路径：先 shell，再 env-PATH。
            if (!isPath(file)) {
                if (await this.probe(() => this.run(file, ["--version"], { timeoutMs: 8_000 }))) {
                    this.mode = { kind: "direct", file };
                    return file;
                }
                return null;
            }
            if (await this.probe(() => this.runShellPath(file, ["--version"]))) {
                this.mode = { kind: "shell", file };
                return file;
            }
            if (await this.probe(() => this.runWithDirPath(dirOf(file), ["--version"]))) {
                this.mode = { kind: "env-path", file, dir: dirOf(file) };
                return file;
            }
            return null;
        };

        const attemptDir = async (dir: string): Promise<string | null> => {
            if (!dir || tried.has(`dir:${dir}`)) return null;
            tried.add(`dir:${dir}`);
            if (await this.probe(() => this.runWithDirPath(dir, ["--version"]))) {
                // 与目录本身同一套分隔符，界面上显示的路径才和用户在资源管理器里看到的一致。
                const separator = dir.includes("\\") && !dir.includes("/") ? "\\" : "/";
                const file = `${dir}${separator}${this.windowsShell ? "glab.exe" : "glab"}`;
                this.mode = { kind: "env-path", file, dir };
                return file;
            }
            return null;
        };

        let found: string | null = null;

        // 1. 用户手填的路径。
        if (this.preferredPath) found = await attemptFile(this.preferredPath);
        // 2. PATH 上的名字（用 `glab`：清单声明的是它，Windows 侧由 PATHEXT 解析 .exe）。
        if (!found) found = await attemptFile("glab");
        // 3. where / which 给出的路径。
        if (!found) {
            for (const file of await this.lookupOnPath()) {
                if (found) break;
                found = await attemptFile(file);
            }
        }
        // 4. 家目录下的 per-user 安装位置（winget / scoop / .local/bin）。
        if (!found) {
            const home = await this.environmentHome();
            if (home) {
                for (const windowsLayout of this.windowsShell ? [true, false] : [false, true]) {
                    for (const dir of candidateDirsFromHome(home, windowsLayout)) {
                        if (found) break;
                        found = await attemptDir(dir);
                    }
                }
            }
        }
        // 5. 系统级目录。
        if (!found) {
            const order = this.windowsShell ? [...WINDOWS_SYSTEM_DIRS, ...UNIX_DIRS] : [...UNIX_DIRS, ...WINDOWS_SYSTEM_DIRS];
            for (const dir of order) {
                if (found) break;
                found = await attemptDir(dir);
            }
        }

        RESOLVE_CACHE.set(this.run as unknown as object, this.mode ? JSON.stringify(this.mode) : null);
        return found;
    }

    /** 已解析到的可执行文件与版本（给界面显示「真的找到了」）。 */
    async describeExecutable(): Promise<{ file: string; version: string } | null> {
        const file = await this.locate();
        if (!file || !this.mode) return null;
        try {
            const mode = this.mode;
            const result =
                mode.kind === "shell"
                    ? await this.runShellPath(mode.file, ["--version"], 8_000)
                    : mode.kind === "env-path"
                      ? await this.runWithDirPath(mode.dir, ["--version"], 8_000)
                      : await this.run(mode.file, ["--version"], { timeoutMs: 8_000 });
            // `glab --version` 输出形如 "glab 1.135.0 (97b6c4d)"，前缀由界面自己加，去掉以免重复。
            const raw = result.stdout.trim().split(/\r?\n/)[0] ?? "";
            const version = raw.replace(/^glab\s+/i, "").trim();
            return { file, version };
        } catch {
            return { file, version: "" };
        }
    }

    /** 探测一次：成功返回 true；失败时记下第一条真实原因。 */
    private async probe(work: () => Promise<{ exitCode: number | null; stderr: string }>): Promise<boolean> {
        try {
            const result = await work();
            if (result.exitCode === 0) return true;
            this.lastFailure = this.lastFailure ?? (result.stderr.trim() || `glab exited with ${String(result.exitCode)}`);
            return false;
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            if (/command disabled by user/i.test(message)) this.blocked = "command-disabled";
            else if (/command not declared/i.test(message)) this.blocked = "undeclared";
            this.lastFailure = this.lastFailure ?? message;
            return false;
        }
    }

    /** `where glab` / `which glab` 的输出。 */
    private async lookupOnPath(): Promise<string[]> {
        const finder = this.windowsShell ? "where" : "which";
        const target = this.windowsShell ? "glab.exe" : "glab";
        try {
            const result = await this.run(finder, [target], { timeoutMs: 8_000 });
            if (result.exitCode !== 0) return [];
            return result.stdout
                .split(/\r?\n/)
                .map((line) => line.trim())
                .filter(Boolean);
        } catch {
            return [];
        }
    }

    /**
     * 家目录。
     *
     * 先问 git（声明过的命令，不需要 shell）：`--show-origin` 的输出里带着 `.gitconfig` 的绝对路径。
     * git 不可用时再退回 shell 的 `%LOCALAPPDATA%` / `$HOME`。
     */
    private async environmentHome(): Promise<string | null> {
        try {
            const result = await this.run("git", ["config", "--global", "--list", "--show-origin"], { timeoutMs: 10_000 });
            if (result.exitCode === 0) {
                const home = homeFromGitConfig(result.stdout);
                if (home) return home;
            }
        } catch {
            // git 不可用：继续用 shell 兜底。
        }
        try {
            const command = this.windowsShell ? "echo %LOCALAPPDATA%" : 'printf %s "$HOME"';
            const result = await this.run(this.windowsShell ? "cmd" : "sh", [this.windowsShell ? "/c" : "-c", command], { timeoutMs: 8_000 });
            const value = result.stdout.trim();
            if (result.exitCode !== 0 || !value || value.includes("%LOCALAPPDATA%")) return null;
            return this.windowsShell ? value.replace(/[\\/]AppData[\\/]Local$/i, "").replace(/\\/g, "/") : value;
        } catch {
            return null;
        }
    }

    /** `cmd /c <path> <args…>` / `sh -c '<path> <args…>'`。 */
    private async runShellPath(file: string, args: string[], timeoutMs = TIMEOUT_MS, env?: Record<string, string>) {
        return this.run(this.windowsShell ? "cmd" : "sh", shellArgs(file, args, this.windowsShell), { timeoutMs, ...(env ? { env } : {}) });
    }

    /**
     * 名字 + 子进程 PATH：不依赖 shell，也不依赖进程 PATH。
     *
     * 键名必须是 **`Path`**（Windows）——宿主用 cross-spawn 解析命令，它通过
     * `path-key` 取 `env.Path`；只传大写的 `PATH` 会让它读不到、退回进程旧 PATH，
     * 于是「明明传了目录还是找不到」。POSIX 上是 `PATH`。
     */
    private async runWithDirPath(dir: string, args: string[], timeoutMs = TIMEOUT_MS, extraEnv?: Record<string, string>) {
        if (!dir) throw new Error("No directory to look in");
        // Windows 环境里 `Path` 与 `PATH` 可能同时存在，宿主会把继承的那个也带上；
        // 只覆盖一个时解析器可能读另一个（旧值）→ ENOENT。两个键一起给。
        const env: Record<string, string> = { ...(extraEnv ?? {}), PATH: dir };
        if (this.windowsShell) env.Path = dir;
        return this.run("glab", args, { env, timeoutMs });
    }

    /** 这次解析用的是不是 Windows 的 shell（cmd）而不是 POSIX sh。 */
    private get windowsShell(): boolean {
        return typeof navigator !== "undefined" && /Windows/i.test(navigator.userAgent);
    }

    /**
     * 把一个项目路径解析成 API 里的项目 id。
     *
     * 为什么不直接用 `projects/<encoded>`：较老的 GitLab（本项目实测的实例）**不认** `%2F`
     * 编码的路径式 id，`projects/group%2Fproj` 一律 404。所以先试路径式 id（新版本支持），
     * 失败再按名字搜索并比对 `path_with_namespace`，成功后缓存数字 id。
     */
    async projectRef(host: string, path: string): Promise<string> {
        const key = `${normalizeHost(host) ?? host}:${path.toLowerCase()}`;
        const cached = PROJECT_REF_CACHE.get(key);
        if (cached) return cached;

        // 1) 路径式 id（GitLab 15+，多半直接命中）
        try {
            const got = await this.api<{ id?: number }>(`projects/${encodeURIComponent(path)}`, { host });
            if (typeof got?.id === "number") {
                PROJECT_REF_CACHE.set(key, String(got.id));
                return String(got.id);
            }
        } catch {
            // 老版本 404：继续按名字搜。
        }

        // 2) 按名字搜，再精确比对完整路径（大小写不敏感）
        try {
            const name = path.split("/").pop() ?? path;
            const list = await this.api<Array<{ id: number; path_with_namespace?: string }>>("projects", {
                host,
                fields: { search: name, per_page: 100, order_by: "id", sort: "asc" },
            });
            const hit = Array.isArray(list)
                ? list.find((entry) => (entry.path_with_namespace ?? "").toLowerCase() === path.toLowerCase() && typeof entry.id === "number")
                : undefined;
            if (hit && typeof hit.id === "number") {
                PROJECT_REF_CACHE.set(key, String(hit.id));
                return String(hit.id);
            }
        } catch {
            // 搜不到就退回编码路径，让调用方拿到真实的 404。
        }
        // 失败不写缓存：第一次跑时可能还没登录 / VPN 没起，缓存下来就会让之后每一版都 404。
        return encodeURIComponent(path);
    }

    /** `glab api <path>`（或 `glab api graphql`），返回解析后的 JSON。 */
    async api<T>(path: string, options: ApiOptions = {}): Promise<T> {
        const stdout = await this.invoke(path, options);
        return parseJson<T>(stdout);
    }

    /**
     * 翻页取全量。
     *
     * 不用 `--paginate`：它把多页 JSON 数组首尾相接输出，得到的不是一份合法 JSON；而 REST 的
     * `X-Total` 头要靠 `-i` 才有，`glab` 的参数在各版本间不稳。这里按 `page` 递增、直到某一页
     * 不满 `per_page` 为止——只依赖响应体，任何版本都成立。
     */
    async apiAll<T>(path: string, options: ApiOptions & { maxPages?: number } = {}): Promise<T[]> {
        const perPage = PER_PAGE;
        const limit = options.maxPages ?? MAX_PAGES;
        const all: T[] = [];
        for (let page = 1; page <= limit; page += 1) {
            const chunk = await this.api<T[]>(path, {
                ...options,
                fields: { ...options.fields, per_page: perPage, page },
            });
            if (!Array.isArray(chunk)) return all;
            all.push(...chunk);
            if (chunk.length < perPage) break;
        }
        return all;
    }

    /**
     * 同上，但把响应头一并返回。
     *
     * `-i` 让 GitLab 把状态行与 X-Total / X-Next-Page 一起输出：总数和「还有下一页」
     * 只能从这些头里拿，JSON 正文不含它们。按正文长度猜会让最后一页满页的列表多翻一次。
     */
    async apiWithHeaders<T>(path: string, options: ApiOptions = {}): Promise<{ body: T; headers: Record<string, string> }> {
        const args = this.argsFor(path, options);
        args.splice(2, 0, "-i");
        const text = await this.exec(args, "API", options.timeoutMs);
        const { headers, body } = splitHeaders(text);
        let parsed: T;
        try {
            parsed = JSON.parse(body) as T;
        } catch {
            throw new GlabError("failed", "GitLab returned a response that is not JSON");
        }
        return { body: parsed, headers };
    }

    /** 原样返回响应体：`/jobs/:id/trace` 这类端点返回纯文本，不是 JSON。 */
    async raw(path: string, options: ApiOptions = {}): Promise<string> {
        return this.invoke(path, options);
    }

    /**
     * 同上，但尽量解析成 JSON。
     *
     * 写操作的响应有的是对象、有的是空体（写完只给状态码），调用方只关心「没报错」，
     * 所以解析失败时返回原文而不是抛错。
     */
    async apiRaw(path: string, options: ApiOptions = {}): Promise<unknown> {
        const text = await this.invoke(path, options);
        try {
            return JSON.parse(text) as unknown;
        } catch {
            return text;
        }
    }


    /** 只取数量：拉一页就停。用于「有多少个打开的 MR」这类计数。 */
    async count(path: string, options: ApiOptions = {}): Promise<number> {
        const page = await this.api<unknown[]>(path, { ...options, fields: { ...options.fields, per_page: PER_PAGE, page: 1 } });
        return Array.isArray(page) ? page.length : 0;
    }

    /** `glab api graphql`：计数与跨资源查询走这里，REST 的列表接口不适合做汇总。 */
    async graphql<T>(query: string, variables: Record<string, string | number> = {}, options: { host?: string } = {}): Promise<T> {
        const args = ["api", "graphql", "-f", `query=${query}`];
        for (const [name, value] of Object.entries(variables)) {
            args.push(typeof value === "number" ? "-F" : "-f", `${name}=${value}`);
        }
        args.push("--hostname", normalizeHost(options.host ?? this.defaultHost) ?? DEFAULT_HOST);
        const parsed = parseJson<{ data?: T; errors?: Array<{ message: string }> }>(await this.exec(args, "API"));
        if (parsed.errors?.length) throw new GlabError("failed", parsed.errors.map((error) => error.message).join("; "));
        if (!parsed.data) throw new GlabError("failed", "GitLab returned no data");
        return parsed.data;
    }

    /** `glab auth status --hostname <host>`：这个实例是否登录过。 */
    async isAuthenticated(host?: string): Promise<boolean> {
        const args = ["auth", "status", "--hostname", normalizeHost(host ?? this.defaultHost) ?? DEFAULT_HOST];
        try {
            // `auth status` 在未登录时退出码非 0，但那是「没登录」而不是「跑不起来」，
            // 所以这里用 exec 的宽松版本：只关心能不能执行。
            await this.locate();
            const mode = this.mode;
            const result = mode
                ? mode.kind === "shell"
                    ? await this.runShellPath(mode.file, args, 20_000)
                    : mode.kind === "env-path"
                      ? await this.runWithDirPath(mode.dir, args, 20_000)
                      : await this.run(mode.file, args, { timeoutMs: 20_000 })
                : await this.run("glab", args, { timeoutMs: 20_000 });
            return result.exitCode === 0;
        } catch (error) {
            if (isCommandDisabled(error)) throw new GlabError("command-disabled", "Running glab is turned off for this plugin");
            // 没装 CLI 与没登录是两件事：前者要提示安装，后者要提示登录。
            if (isMissingBinary(error)) throw new GlabError("not-installed", "GitLab CLI (glab) is not installed");
            return false;
        }
    }

    /**
     * 登录之后的真实检查：这个账号能不能读到项目。
     *
     * `glab auth status` 只说明本地存了凭据，不说明凭据还有效、网络能通、账号有项目权限。
     * 自建实例常挂在 VPN 后面，这一步能立刻把「没登录」「token 过期」「网络不通」分开。
     */
    async verifyAccess(host?: string): Promise<{ projects: number; exact: boolean; user?: string; error?: GlabError }> {
        try {
            const { body, headers } = await this.apiWithHeaders<unknown[]>("projects", {
                host,
                fields: { membership: "true", per_page: 1, simple: "true" },
            });
            // gitlab.com 对大的集合不再发 X-Total（实测缺失），这时只有「这一页有几条」可用。
            // 报 0 会让「登录成功但显示 0 个项目」看上去像没登录。
            const total = headerNumber(headers, "x-total");
            const projects = total ?? (Array.isArray(body) ? body.length : 0);
            // 真正为 0 时把账号名带出来：界面上「已登录 zhaoyue · 可见 0 个项目」能把
            // 「登录错了账号 / token 缺 read_api」和「这个账号确实没有项目」分开。
            const user = projects === 0 ? await this.readUsername(host) : undefined;
            return { projects, exact: total !== null, user };
        } catch (error) {
            return { projects: 0, exact: false, error: error instanceof GlabError ? error : new GlabError("failed", String(error)) };
        }
    }

    /** 当前凭据对应的账号名（拿不到就返回 undefined，不影响访问检查的结论）。 */
    async readUsername(host?: string): Promise<string | undefined> {
        try {
            const me = await this.api<{ username?: string }>("user", { host });
            return typeof me?.username === "string" && me.username ? me.username : undefined;
        } catch {
            return undefined;
        }
    }

    /**
     * 用 Personal Access Token 登录一个实例。
     *
     * 为什么不让用户去终端跑 `glab auth login`：自建实例的浏览器 OAuth 回调常常走不通
     * （VPN、内网 DNS、issuer 与站点域名不一致），而 CLI 是交互式的，插件也没法替它回车。
     * 这里走 `--token`：插件给出授权页链接，用户建一个 token 粘进来，CLI 把它存进自己的配置，
     * 插件全程不保存它。
     *
     * 注意 token 会出现在命令行参数里（宿主把 argv 传给进程），但不会进日志、不进存储、
     * 也不回传给界面。
     */
    async loginWithToken(host: string, token: string): Promise<{ ok: boolean; message: string }> {
        const trimmed = token.trim();
        if (!trimmed) return { ok: false, message: "Empty token" };
        const normalized = normalizeHost(host) ?? DEFAULT_HOST;
        try {
            // 必须显式给出两个协议：否则 glab 会就「Git 协议 / API 协议」提问，而宿主给子进程的
            // stdin 是 ignore，一问就挂到超时——这正是「令牌方式报错无法登录」的原因。
            await this.exec(
                ["auth", "login", "--hostname", normalized, "--token", trimmed, "--git-protocol", "https", "--api-protocol", "https"],
                "LOGIN",
                30_000,
            );
        } catch (error) {
            // 带上 CLI 的原话：token 无效/缺 scope 时，是 stderr 说清了原因，而不是我们的分类名。
            const detail = error instanceof GlabError ? (error.stderr.trim() || error.message) : String(error);
            return { ok: false, message: detail };
        }
        // 登录成功也要真读一次：token 可能缺少 api scope，或账号在这个实例上没有项目。
        const access = await this.verifyAccess(normalized);
        if (access.error) return { ok: false, message: access.error.stderr.trim() || access.error.message };
        return { ok: true, message: `${access.projects} project(s)` };
    }

    /**
     * 用浏览器完成登录（`glab auth login --web`）。
     *
     * glab 会在本机起一个回调端口并打开浏览器；回调一回来就退出。插件这里等它退出，
     * 再用真实请求验证。宿主的命令有超时上限，所以给足 120 秒并在超时时明确告知改用令牌。
     */
    /** 退出登录：`glab auth logout --hostname`。失败也返回结果，由界面决定怎么提示。 */
    async logout(host: string): Promise<{ ok: boolean; message: string }> {
        // 必须走 exec：它会先 locate（PATH → where/which → git config 推家目录 → 系统目录），
        // 直接 `run("glab")` 在 PATH 里没有 glab 的机器上会 ENOENT。
        try {
            await this.exec(["auth", "logout", "--hostname", normalizeHost(host) ?? DEFAULT_HOST], "auth logout", 20_000);
            return { ok: true, message: "" };
        } catch (error) {
            if (error instanceof GlabError && error.code === "not-installed") {
                return { ok: false, message: "GitLab CLI (glab) was not found" };
            }
            return { ok: false, message: error instanceof Error ? error.message : String(error) };
        }
    }

    async loginWithWeb(host: string): Promise<{ ok: boolean; message: string; code?: "client-id-required" }> {
        const normalized = normalizeHost(host) ?? DEFAULT_HOST;
        // 自建实例的网页登录需要该实例上已注册的 OAuth 应用（client_id）。缺了 glab 会直接报
        // `set 'client_id' first`；先探一次，别让用户对着浏览器等一个必然失败的流程。
        if (normalized !== DEFAULT_HOST) {
            const clientId = await this.readClientId(normalized);
            if (!clientId) return { ok: false, code: "client-id-required", message: normalized };
        }
        try {
            await this.exec(
                ["auth", "login", "--hostname", normalized, "--web", "--git-protocol", "https", "--api-protocol", "https"],
                "LOGIN-WEB",
                120_000,
            );
        } catch (error) {
            const detail = error instanceof GlabError ? error.stderr.trim() || error.message : String(error);
            return { ok: false, code: /client_id/i.test(detail) ? "client-id-required" : undefined, message: detail };
        }
        const access = await this.verifyAccess(normalized);
        if (access.error) return { ok: false, message: access.error.stderr.trim() || access.error.message };
        return { ok: true, message: `${access.projects} project(s)` };
    }

    /** 读出为某个实例配置的 OAuth client_id（没配置返回 null）。 */
    async readClientId(host: string): Promise<string | null> {
        try {
            const result = await this.run("glab", ["config", "get", "client_id", "--host", normalizeHost(host) ?? DEFAULT_HOST], { timeoutMs: 8_000 });
            const value = result.stdout.trim();
            return result.exitCode === 0 && value && !/not found|no such key/i.test(value) ? value : null;
        } catch {
            return null;
        }
    }

    /**
     * 设备码登录需要在终端里看实时输出（码是运行中间打印的），插件拿到的是一次性缓冲输出，
     * 所以只给出「要执行的命令」，不代跑。
     */
    loginDeviceCommand(host: string): string {
        return `glab auth login --hostname ${normalizeHost(host) ?? DEFAULT_HOST} --device`;
    }

    /**
     * 列出一个目录下的子目录。
     *
     * 宿主没有目录选择器 API，但 `cmd` / `sh` 已声明，所以用它们列目录，在插件里做一个
     * 小型文件夹浏览器——比让用户手敲绝对路径可靠得多。
     */
    async listFolders(dir: string): Promise<string[]> {
        const target = dir.trim();
        if (!target) return [];
        try {
            const result = this.windowsShell
                ? await this.run("cmd", ["/c", `dir "${target}" /b /ad /o:n`], { timeoutMs: 8_000 })
                : await this.run("sh", ["-c", `ls -1p '${target.replace(/'/g, "'\\''")}' 2>/dev/null | grep '/$'`], { timeoutMs: 8_000 });
            if (result.exitCode !== 0) return [];
            return result.stdout
                .split(/\r?\n/)
                .map((line) => line.trim().replace(/\/+$/, ""))
                .filter(Boolean)
                .map((name) => (this.windowsShell ? `${target.replace(/[\\/]+$/, "")}\\${name}` : `${target.replace(/\/+$/, "")}/${name}`));
        } catch {
            return [];
        }
    }

    /** 浏览起点：磁盘根（Windows）/ 常见根目录（POSIX）。 */
    async browseRoots(): Promise<string[]> {
        if (!this.windowsShell) return ["/", "/home", "/Users", "/opt"];
        const roots: string[] = [];
        for (const letter of "CDEFGH".split("")) {
            const drive = `${letter}:\\`;
            try {
                const result = await this.run("cmd", ["/c", `if exist ${drive} echo ${drive}`], { timeoutMs: 5_000 });
                if (result.exitCode === 0 && result.stdout.trim()) roots.push(drive);
            } catch {
                // 不存在的盘跳过
            }
        }
        return roots.length ? roots : ["C:\\"];
    }

    /** `glab repo clone <path> <target> --hostname <host>`。宿主把单条命令限制在约两分钟。 */
    async cloneRepo(projectPath: string, target: string, host?: string): Promise<void> {
        const args = ["repo", "clone", projectPath, target, "--hostname", normalizeHost(host ?? this.defaultHost) ?? DEFAULT_HOST];
        await this.exec(args, "CLONE", 120_000);
    }

    /** Runs git; resolves stdout or `null` when git exits non-zero (e.g. not a repository). */
    async git(args: string[], cwd: string): Promise<string | null> {
        try {
            const result = await this.run("git", args, { cwd, timeoutMs: 15_000 });
            this.gitStarted.set(cwd, true);
            return result.exitCode === 0 ? result.stdout.trim() : null;
        } catch {
            this.gitStarted.set(cwd, false);
            return null;
        }
    }

    /** Whether `path` is an existing directory, on every platform. */
    async directoryExists(path: string): Promise<boolean> {
        const version = async (cwd?: string) => {
            try {
                return (await this.run("git", ["--version"], { cwd, timeoutMs: 10_000 })).exitCode === 0;
            } catch {
                return false;
            }
        };
        if (await version(path)) return true;
        if (!(await version())) throw new GlabError("failed", "Git is not installed or cannot run");
        return false;
    }

    private redirectAliases = new Map<string, string>();
    private tokens = new Map<string, string>();

    /**
     * 自建 GitLab 实例迁移域名后，旧域名对 API 返回 302 到新域名。
     * `glab`（Go HTTP 客户端）会拒绝把带请求体的 PUT/POST 跟随 302 变成 GET，
     * 导致合并、批准、评论等写操作全部失败。这里识别重定向错误，改用目标域名重试，
     * 并把请求体原样带上；若目标域名尚未登录，则临时复用原域名的 token（仅放环境变量，不落盘、不写日志）。
     */
    private async invoke(path: string, options: ApiOptions): Promise<string> {
        const method = options.method ?? "GET";
        const requestedHost = normalizeHost(options.host ?? this.defaultHost) ?? DEFAULT_HOST;
        const alias = this.redirectAliases.get(requestedHost);
        if (alias && alias !== requestedHost) {
            return this.invokeViaHost(path, options, requestedHost, alias);
        }
        try {
            return await this.exec(this.argsFor(path, options), `${method} ${path}`, options.timeoutMs);
        } catch (error) {
            const redirect = parseRedirectError(error);
            if (!redirect) throw error;
            this.redirectAliases.set(redirect.from, redirect.to);
            try {
                return await this.invokeViaHost(path, options, redirect.from, redirect.to);
            } catch (retryError) {
                if (retryError instanceof GlabError && retryError.code !== "not-authenticated") throw retryError;
                const detail = retryError instanceof GlabError ? retryError.message : String(retryError);
                throw new GlabError(
                    "not-authenticated",
                    `This GitLab instance (${redirect.from}) redirects to ${redirect.to}. Log in to ${redirect.to} with glab, then retry. (${detail})`,
                    retryError instanceof GlabError ? retryError.stderr : "",
                );
            }
        }
    }

    private async invokeViaHost(path: string, options: ApiOptions, sourceHost: string, targetHost: string): Promise<string> {
        const method = options.method ?? "GET";
        const target = normalizeHost(targetHost) ?? targetHost;
        // 旧域名与新域名通常是同一套 GitLab 实例：复用原域名已登录 token（glab 支持 GITLAB_TOKEN）。
        // 原域名读不到 token 时不传环境变量，交给目标域名自己的 glab 登录态；仍失败则提示登录新域名。
        const token = await this.readToken(sourceHost);
        const env = token ? { GITLAB_TOKEN: token } : undefined;
        return this.exec(this.argsFor(path, { ...options, host: target }), `${method} ${path}`, options.timeoutMs, env);
    }

    /** 读取某实例已登录 token，仅用于跨域名重定向时临时传给目标域名；不持久化、不打印。 */
    private async readToken(host: string): Promise<string | null> {
        const key = normalizeHost(host) ?? host;
        const cached = this.tokens.get(key);
        if (cached) return cached;
        try {
            const out = await this.exec(["auth", "status", "--hostname", key, "--show-token"], "auth status", 15_000);
            const text = out.replace(/\x1b\[[0-9;]*m/g, "");
            let token: string | undefined;
            const jsonStart = text.indexOf("{");
            const jsonEnd = text.lastIndexOf("}");
            if (jsonStart >= 0 && jsonEnd > jsonStart) {
                try {
                    const parsed = JSON.parse(text.slice(jsonStart, jsonEnd + 1)) as unknown;
                    token = findTokenInUnknown(parsed);
                } catch {
                    // fall through to text parsing
                }
            }
            if (!token) {
                const match = /Token(?:\s+found)?\s*[:=]\s*([^\s]+)/i.exec(text) ?? /(?:glpat|gldt|glcbt|gloas|glrt)-[A-Za-z0-9_\-]+/.exec(text);
                token = match?.[1] ?? match?.[0];
            }
            if (token && token.length >= 8 && !/[*•]/.test(token)) {
                this.tokens.set(key, token);
                return token;
            }
        } catch {
            // Not logged in / token hidden; caller falls back to a clear login hint.
        }
        return null;
    }

    /**
     * 一条 API 调用的命令行：路径、主机、方法、字段。
     *
     * **GET 也要显式写 `--method GET`**：`glab api` 一旦看到 `-f` 字段就默认改用 POST，
     * 于是 `projects -f membership=true` 变成「创建项目」→ 400，`todos -f state=pending`
     * 变成 `POST /todos` → 404。实测确认，这是列表类请求全都取不到数据的根因。
     */
    private argsFor(path: string, options: ApiOptions): string[] {
        const args = ["api", path, "--hostname", normalizeHost(options.host ?? this.defaultHost) ?? DEFAULT_HOST];
        const method = options.method ?? "GET";
        args.push("--method", method);
        for (const [key, value] of Object.entries(options.fields ?? {})) {
            // 空的 `-f key=` 不是「不加过滤」，这个实例会直接 404（实测 `ref=` 打不开 /tree）。
            if (value === undefined || value === "") continue;
            // GET / DELETE 的字段是查询串；其余方法进请求体。两者都用 `-f`：`-F` 会把
            // 形如 `true` / `1` 的字面量转成 JSON 类型，而 GitLab 的多数参数要的是字符串。
            args.push("-f", `${key}=${String(value)}`);
        }
        return args;
    }

    private async exec(args: string[], what: string, timeoutMs = TIMEOUT_MS, env?: Record<string, string>): Promise<string> {
        await this.locate();
        const mode = this.mode ?? { kind: "direct", file: "glab" } as ExecMode;
        let result: Awaited<ReturnType<CommandRunner>>;
        try {
            result =
                mode.kind === "shell"
                    ? await this.runShellPath(mode.file, args, timeoutMs, env)
                    : mode.kind === "env-path"
                      ? await this.runWithDirPath(mode.dir, args, timeoutMs, env)
                      : await this.run(mode.file, args, { timeoutMs, ...(env ? { env } : {}) });
        } catch (error) {
            if (isCommandDisabled(error)) throw new GlabError("command-disabled", "Running glab is turned off for this plugin");
            if (isMissingBinary(error)) {
                this.forgetExecutable();
                throw new GlabError("not-installed", "GitLab CLI (glab) is not installed");
            }
            throw error;
        }
        if (result.exitCode === 0) return result.stdout;
        const stderr = result.stderr.trim();
        const code = classify(stderr);
        if (code) {
            const message =
                code === "token-invalid"
                    ? "The GitLab token for this instance is no longer valid"
                    : code === "not-authenticated"
                    ? "GitLab CLI is not logged in for this instance"
                    : code === "forbidden"
                        ? "This token cannot access that resource"
                        : code === "not-found"
                            ? `${what}: not found`
                            : "GitLab is rate limiting this plugin";
            throw new GlabError(code, message, stderr);
        }
        throw new GlabError("failed", stderr || `glab exited with code ${String(result.exitCode)} for ${what}`, stderr);
    }
}

function parseJson<T>(stdout: string): T {
    try {
        return JSON.parse(stdout) as T;
    } catch {
        throw new GlabError("failed", "GitLab returned a response that is not JSON");
    }
}

/**
 * `glab api -i` 的输出：状态行 + 响应头 + 空行 + 正文。
 *
 * JSON 正文里的换行是转义序列，不会出现真的空行，所以按第一个空行切分是安全的。
 */
/**
 * 一个数字响应头，缺失时返回 `null`。
 *
 * 直接 `Number(headers[name] ?? "")` 会把「没有这个头」算成 0 —— gitlab.com 对大的集合
 * 就不发 X-Total，于是「可见 0 个项目」看起来像没登录。缺与 0 必须分开。
 */
export function headerNumber(headers: Record<string, string>, name: string): number | null {
    const raw = headers[name.toLowerCase()];
    if (raw === undefined || raw.trim() === "") return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
}

export function splitHeaders(text: string): { headers: Record<string, string>; body: string } {
    const separator = /\r?\n\r?\n/.exec(text);
    if (!separator || separator.index === undefined) return { headers: {}, body: text };
    const headers: Record<string, string> = {};
    for (const line of text.slice(0, separator.index).split(/\r?\n/)) {
        const cut = line.indexOf(":");
        if (cut > 0) headers[line.slice(0, cut).trim().toLowerCase()] = line.slice(cut + 1).trim();
    }
    return { headers, body: text.slice(separator.index + separator[0].length) };
}

/**
 * 把「可执行文件 + 参数」翻译成 shell 的 argv。
 *
 * Windows 必须**逐个参数**传：`cmd /c <file> <args…>` 交给 libuv 去转义，带空格的路径
 * 会自动加引号。自己拼成一条带引号的字符串（`cmd /c "\"C:\a b\x.exe\" --version"`）反而
 * 会被 cmd 当成字面量 `\"C:…\"`，报「不是内部或外部命令」——实测过。
 *
 * POSIX 的 `sh -c` 只接受一条命令串，所以这里自己按单引号规则引用。
 */
function shellArgs(file: string, args: readonly string[], windows: boolean): string[] {
    if (windows) return ["/c", file, ...args];
    const quote = (value: string) => `'${value.replace(/'/g, "'\\''")}'`;
    return ["-c", [file, ...args].map(quote).join(" ")];
}
