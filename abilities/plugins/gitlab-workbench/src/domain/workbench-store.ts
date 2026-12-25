import { GlabClient, GlabError, type GlabErrorCode } from "./glab-client";
import { buildInbox, type InboxItem } from "./inbox";
import { markTodosDone } from "./todos-write";
import { fetchInboxSources } from "./inbox-queries";
import { isForeignForgeHost, looksLikeMirroredPath, projectKey } from "./instance";
import { projectAtPathDetailed } from "./project-locator";
import type { GitlabTodo } from "./gitlab-types";
import { DEFAULT_SETTINGS, configuredHosts, parseSettings, type WorkbenchSettings } from "./settings";

/** Reads and writes one text file in plugin storage. */
export interface TextStorage {
    readFile(path: string): Promise<string | null>;
    writeFile(path: string, data: string): Promise<unknown>;
}

/** 一个实例的真实可用性：登录、token、网络三者分开。 */
export type HostCheck =
    | { status: "ok"; projects: number; exact: boolean; user?: string }
    | { status: "not-authenticated" }
    | { status: "token-invalid"; message?: string }
    | { status: "not-installed" }
    | { status: "command-disabled" }
    | { status: "error"; message: string };

export type ConnectionState =
    | { kind: "unknown" }
    | { kind: "ready"; hosts: string[] }
    | { kind: "not-installed"; message?: string }
    | { kind: "not-authenticated"; hosts: string[] }
    | { kind: "token-invalid"; hosts: string[]; message?: string }
    | { kind: "command-disabled"; message?: string }
    | { kind: "error"; message: string; code?: GlabErrorCode };

export interface InboxSnapshot {
    items: InboxItem[];
    fetchedAt: number;
    /** Per-instance failures: one instance being down must not blank the others. */
    failures: Array<{ host: string; message: string; code?: GlabErrorCode }>;
}

export interface WorkbenchState {
    loaded: boolean;
    refreshing: boolean;
    settings: WorkbenchSettings;
    connection: ConnectionState;
    snapshot: InboxSnapshot | null;
    /** An item the user asked to open from elsewhere (activity tab, Agent tool). */
    focusItem: InboxItem | null;
    /** A project to open in the workbench. */
    focusProject: string | null;
    /** 某个界面请求打开设置（活动栏无法直接弹窗）。 */
    settingsRequested: boolean;
    /** 某个界面请求登录某个实例（活动栏无法直接弹窗）。 */
    loginHost: string | null;
    /** 要在浮层里预览的合并请求（活动栏 / 收件箱点开时用）。 */
    preview: { host: string; project: string; iid: number } | null;
}

const SETTINGS_FILE = "settings.json";
const SNAPSHOT_FILE = "inbox.json";

function messageOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

function codeOf(error: unknown): GlabErrorCode | undefined {
    return error instanceof GlabError ? error.code : undefined;
}

/**
 * The workbench's single source of truth: settings, connection state, inbox snapshot.
 *
 * Components subscribe; nothing reads storage or runs commands during render. Polling is owned
 * here so every surface (page, activity tab, Agent tool) agrees on when the data was last read.
 */
export class WorkbenchStore {
    readonly gh: GlabClient;
    private state: WorkbenchState = {
        loaded: false,
        refreshing: false,
        settings: DEFAULT_SETTINGS,
        connection: { kind: "unknown" },
        snapshot: null,
        focusItem: null,
        focusProject: null,
        settingsRequested: false,
        loginHost: null,
        preview: null,
    };

    private readonly listeners = new Set<() => void>();
    private timer: ReturnType<typeof setInterval> | null = null;
    private blocked: string | null = null;

    constructor(
        client: GlabClient,
        private readonly storage: TextStorage,
        private readonly options: {
            onAttentionCount?: (count: number) => void;
            onNewAttention?: (items: InboxItem[]) => void;
            onError?: (message: string, error: unknown) => void;
        } = {},
    ) {
        this.gh = client;
    }

    subscribe = (listener: () => void): (() => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    getState = (): WorkbenchState => this.state;

    getSettings(): WorkbenchSettings {
        return this.state.settings;
    }

    /** Stops every network call once a required permission is missing. */
    block(reason: string): void {
        this.blocked = reason;
        this.setState({ connection: { kind: "error", message: reason } });
    }

    async load(): Promise<void> {
        const [settingsText, snapshotText] = await Promise.all([
            this.storage.readFile(SETTINGS_FILE).catch(() => null),
            this.storage.readFile(SNAPSHOT_FILE).catch(() => null),
        ]);
        const settings = parseSettings(settingsText ? safeJson(settingsText) : null);
        const snapshot = snapshotText ? parseSnapshot(snapshotText) : null;
        this.gh.setPreferredPath(settings.glabPath);
        this.setState({ loaded: true, settings, snapshot });
    }

    async saveSettings(next: WorkbenchSettings): Promise<void> {
        this.setState({ settings: next });
        this.gh.setPreferredPath(next.glabPath);
        await this.storage.writeFile(SETTINGS_FILE, JSON.stringify(next)).catch((error: unknown) => this.options.onError?.("Could not save settings", error));
        this.restartPolling();
        await this.refresh();
    }

    /** Reads every configured instance and rebuilds the inbox. */
    async refresh(): Promise<void> {
        if (this.blocked) return;
        // 每次刷新都重新解析一次 glab：上一次可能是在命令未授权 / PATH 未更新时失败的，
        // 而失败的结论会留在解析缓存里。不重解析就会出现「文件明明在、面板却说没装」。
        this.gh.forgetExecutable();
        const hosts = configuredHosts(this.state.settings);
        this.setState({ refreshing: true });
        try {
            // 用一次真实请求判断，而不是只看 `glab auth status`：自建实例上后者经常认不出
            // 已经登录的 host（配置写在别的条目下），会把可用状态误报成「未登录」。
            const reachable: string[] = [];
            const unauthenticated: string[] = [];
            const checkFailures: Array<{ host: string; message: string; code?: GlabErrorCode }> = [];
            let missingCli = false;
            let disabled = false;
            let invalidToken: string | null = null;
            let invalidMessage: string | undefined;
            for (const host of hosts) {
                const check = await this.checkHost(host);
                if (check.status === "ok") reachable.push(host);
                else if (check.status === "token-invalid") {
                    invalidToken = invalidToken ?? host;
                    invalidMessage = check.message;
                    checkFailures.push({ host, message: check.message ?? "token invalid", code: "token-invalid" });
                } else if (check.status === "not-authenticated") {
                    unauthenticated.push(host);
                    checkFailures.push({ host, message: "not signed in", code: "not-authenticated" });
                } else if (check.status === "not-installed") missingCli = true;
                else if (check.status === "command-disabled") disabled = true;
                else {
                    // 网络 / 403 / 404：这个实例这次读不到，但别的实例还能用，要出现在页脚的告警里。
                    checkFailures.push({ host, message: check.message, code: "failed" });
                }
            }
            if (!reachable.length) {
                this.setState({
                    refreshing: false,
                    connection: missingCli
                        ? { kind: "not-installed", message: this.gh.describeLastFailure() ?? undefined }
                        : disabled
                            ? { kind: "command-disabled", message: this.gh.describeLastFailure() ?? undefined }
                            : invalidToken
                                ? { kind: "token-invalid", hosts: [invalidToken], message: invalidMessage }
                                : unauthenticated.length
                                    ? { kind: "not-authenticated", hosts: unauthenticated }
                                    : { kind: "not-installed", message: this.gh.describeLastFailure() ?? undefined },
                });
                return;
            }
            const { sources, failures } = await fetchInboxSources(this.gh, reachable);
            const todos: Array<{ item: GitlabTodo; host: string }> = sources.flatMap((source) => source.todos.map((item) => ({ item, host: source.host })));
            const items = mergeAcrossHosts(todos);
            const snapshot: InboxSnapshot = {
                items,
                fetchedAt: Date.now(),
                failures: [...checkFailures, ...failures.map((failure) => ({ host: failure.host, message: messageOf(failure.error), code: codeOf(failure.error) }))],
            };
            const previous = this.state.snapshot;
            this.setState({ refreshing: false, connection: { kind: "ready", hosts }, snapshot });
            this.options.onAttentionCount?.(snapshot.items.length);
            if (previous) {
                const seen = new Set(previous.items.map((item) => item.key));
                const fresh = snapshot.items.filter((item) => !seen.has(item.key));
                if (fresh.length && this.state.settings.notifyNew) this.options.onNewAttention?.(fresh);
            }
            await this.storage.writeFile(SNAPSHOT_FILE, JSON.stringify(snapshot)).catch(() => {});
        } catch (error) {
            const code = codeOf(error);
            const connection: ConnectionState =
                code === "not-installed"
                    ? { kind: "not-installed" }
                    : code === "command-disabled"
                        ? { kind: "command-disabled" }
                        : code === "not-authenticated"
                            ? { kind: "not-authenticated", hosts }
                            : { kind: "error", message: messageOf(error), code };
            this.setState({ refreshing: false, connection });
            this.options.onError?.(messageOf(error), error);
        }
    }

    startPolling(): void {
        this.restartPolling();
    }

    stopPolling(): void {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
    }

    focus(item: InboxItem | null): void {
        this.setState({ focusItem: item });
    }

    /** 活动栏等自身无法弹窗的界面用它请求打开设置。 */
    requestSettings(): void {
        this.setState({ settingsRequested: true });
    }

    /**
     * 检查一个实例：能读到项目就算可用。
     *
     * 先 `verifyAccess`（真请求），失败再区分原因；`not-found` / 403 这类是 token 权限问题，
     * 归到 `error` 里带上原文，不要把用户打发去重装 CLI。
     */
    async checkHost(host: string): Promise<HostCheck> {
        const access = await this.gh.verifyAccess(host);
        if (!access.error) return { status: "ok", projects: access.projects, exact: access.exact, user: access.user };
        switch (access.error.code) {
            case "token-invalid":
                return { status: "token-invalid", message: access.error.stderr.trim() || access.error.message };
            case "not-authenticated":
                return { status: "not-authenticated" };
            case "not-installed":
                return { status: "not-installed" };
            case "command-disabled":
                return { status: "command-disabled" };
            default:
                return { status: "error", message: access.error.message };
        }
    }

    /**
     * 把一个实例加进设置（登录成功后调用）。
     *
     * 不加的话 `configuredHosts()` 仍然只查 gitlab.com：用户登录了自建实例，刷新后依然是
     * 「未登录」，看起来就像登录没生效。
     */
    async addInstance(host: string): Promise<void> {
        const normalized = host.trim().toLowerCase();
        if (!normalized) return;
        const current = this.state.settings.instances;
        if (current.some((entry) => entry.toLowerCase() === normalized)) return;
        await this.saveSettings({ ...this.state.settings, instances: [normalized, ...current] });
    }

    /** 打开 / 关闭合并请求预览浮层；浮层由 global slot 承载，面板自己不用 portal。 */
    openPreview(target: { host: string; project: string; iid: number } | null): void {
        this.setState({ preview: target });
    }

    /** 活动栏请求登录：工作台页接住后打开登录弹窗。 */
    requestLogin(host: string): void {
        this.setState({ loginHost: host });
    }

    clearLoginRequest(): void {
        if (this.state.loginHost !== null) this.setState({ loginHost: null });
    }

    clearSettingsRequest(): void {
        if (this.state.settingsRequested) this.setState({ settingsRequested: false });
    }

    /**
     * 把一条待办标记为已处理。
     *
     * 先本地移除再发请求：列表里少一行是用户立刻能看到的反馈；失败时把数据拉回来的同时
     * 抛给调用方，由它提示「有几条没同步成功」。
     */
    async markHandled(item: InboxItem): Promise<{ done: number; failed: number }> {
        const { done, failed } = await markTodosDone(this.gh, item.host, item.todoIds);
        const snapshot = this.state.snapshot;
        if (snapshot) {
            this.setState({
                snapshot: { ...snapshot, items: snapshot.items.filter((entry) => entry.key !== item.key) },
            });
            this.options.onAttentionCount?.(snapshot.items.length - 1);
        }
        if (failed) await this.refresh();
        return { done, failed };
    }

    openProject(key: string | null): void {
        this.setState({ focusProject: key });
        if (!key) return;
        const recent = [key, ...this.state.settings.recentProjects.filter((entry) => entry !== key)].slice(0, 8);
        void this.saveSettings({ ...this.state.settings, recentProjects: recent });
    }

    /** Remembers where a project is cloned so hand-offs do not ask twice. */
    /**
     * 扫描「本地克隆」的上级目录，把能识别的克隆登记到项目映射。
     *
     * 判定只用真实 remote + 已配置实例：`projectAtPathDetailed(..., matched=true)`。这样
     * 同一目录下别的托管服务的克隆不会被错认成 GitLab（此前按路径猜测就会误报）。
     */
    async scanCodeRoots(): Promise<number> {
        const settings = this.getSettings();
        const hosts = settings.instances.filter(Boolean);
        if (!hosts.length) return 0;
        let found = 0;
        const mappings = { ...settings.projectPaths };
        for (const root of settings.codeRoots.filter(Boolean)) {
            const folders = await this.gh.listFolders(root).catch(() => []);
            for (const folder of folders) {
                const hit = await projectAtPathDetailed(this.gh, folder, hosts).catch(() => null);
                if (!hit || !hit.matched) continue;
                // 代理/镜像克隆（`ghfast.top:https/github.com/owner/repo`）会把别的托管服务伪装成
                // 已配置实例下的项目；路径里出现协议或已知托管域名一律不收。
                if (isForeignForgeHost(hit.target.host) || looksLikeMirroredPath(hit.target.path)) continue;
                const key = projectKey(hit.target.host, hit.target.path);
                if (mappings[key] === folder) continue;
                mappings[key] = folder;
                found += 1;
            }
        }
        if (found) await this.saveSettings({ ...settings, projectPaths: mappings });
        return found;
    }

    async setProjectPath(host: string, path: string, folder: string | null): Promise<void> {
        const key = projectKey(host, path);
        const next = { ...this.state.settings.projectPaths };
        if (folder) next[key] = folder;
        else delete next[key];
        await this.saveSettings({ ...this.state.settings, projectPaths: next });
    }

    projectPath(host: string, path: string): string | null {
        return this.state.settings.projectPaths[projectKey(host, path)] ?? null;
    }

    private restartPolling(): void {
        this.stopPolling();
        const minutes = this.state.settings.pollMinutes;
        if (!minutes) return;
        this.timer = setInterval(() => void this.refresh(), minutes * 60_000);
        (this.timer as { unref?: () => void }).unref?.();
    }

    private setState(patch: Partial<WorkbenchState>): void {
        this.state = { ...this.state, ...patch };
        for (const listener of this.listeners) listener();
    }
}

/** The same item on two instances is two items; only the same host can be merged. */
function mergeAcrossHosts(entries: Array<{ item: GitlabTodo; host: string }>): InboxItem[] {
    const byHost = new Map<string, GitlabTodo[]>();
    for (const entry of entries) {
        const list = byHost.get(entry.host) ?? [];
        list.push(entry.item);
        byHost.set(entry.host, list);
    }
    return [...byHost.entries()].flatMap(([host, todos]) => buildInbox(todos, host));
}

function safeJson(text: string): unknown {
    try {
        return JSON.parse(text) as unknown;
    } catch {
        return null;
    }
}

function parseSnapshot(text: string): InboxSnapshot | null {
    const parsed = safeJson(text) as Partial<InboxSnapshot> | null;
    if (!parsed || !Array.isArray(parsed.items)) return null;
    return {
        items: parsed.items,
        fetchedAt: typeof parsed.fetchedAt === "number" ? parsed.fetchedAt : 0,
        failures: Array.isArray(parsed.failures) ? parsed.failures : [],
    };
}
