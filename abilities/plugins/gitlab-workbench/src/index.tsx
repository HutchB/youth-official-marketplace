import { definePlugin } from "@vetta-org/plugin-sdk";
import { logger } from "@vetta-org/plugin-sdk/logger";
import { createAbilityWorkbenchEntry } from "./ability-entry";
import { GlabClient } from "./domain/glab-client";
import { DEFAULT_HOST } from "./domain/instance";
import { planHandoff } from "./domain/handoff-target";
import { WorkbenchStore, type TextStorage } from "./domain/workbench-store";
import { ProjectPanel } from "./features/current-project/components/project-panel";
import { ProjectPresenceHost } from "./features/current-project/components/project-presence-host";
import { createPanelHeaderAction } from "./features/current-project/hooks/use-panel-header-action";
import { ProjectProbeCache } from "./features/current-project/services/project-probe-cache";
import { createProjectTabVisibility } from "./features/current-project/services/project-tab-presence";
import { InboxToolCall } from "./features/conversation/components/inbox-tool-call";
import { ProjectTurnCard } from "./features/conversation/components/project-turn-card";
import { ProjectPreviewHost } from "./features/workbench/components/project-preview-host";
import { WorkbenchView } from "./features/workbench/components/workbench-view";
import type { WorkbenchDeps } from "./shared/state/workbench-deps";
import { isWorkspaceRoute, leaveWorkspaceView, panelReturnCwd } from "./shared/state/panel-return";
import { gitlabInboxTool } from "./tools/gitlab-inbox";
// Tailwind pipeline only — business CSS here would leak into the host page.
import "./style.css";

const VIEW_ID = "gitlab";
const log = logger.child("gitlab");

/**
 * 会拖垮主界面的权限：缺任何一个都要说清楚。
 *
 * 其余贡献点（例如对话内卡片 `ui.slot.tool-call`）是可选增强：装插件时授权过一轮，之后插件
 * 新增的权限不会自动获得，把这种情况当「插件坏了」去弹警告只会让人困惑。它们改为静默降级。
 */
const REQUIRED = [
    "ui.slot.workspace-view",
    "ui.slot.activity-tab",
    "agent.command.run",
    "storage.read",
    "storage.write",
] as const;

/** 缺了只丢一个功能，不能因此报警。 */
const OPTIONAL = [
    "ui.slot.global",
    "ui.slot.header-action",
    "ui.slot.tool-call",
    "ui.slot.turn-card",
    "agent.session.write",
    "agent.session.read",
    "agent.tools.register",
    "agent.toolHandler.execute",
    "fs.read",
    "shell.openExternal",
] as const;

/** Keeps data for this session only, used when storage was not granted. */
function memoryStorage(): TextStorage {
    const files = new Map<string, string>();
    return {
        readFile: async (path) => files.get(path) ?? null,
        writeFile: async (path, data) => {
            files.set(path, data);
        },
    };
}

/** The host's storage takes an explicit encoding; this plugin only ever writes UTF-8 text. */
function adaptStorage(storage: { readFile(path: string, encoding: "utf8"): Promise<string | null>; writeFile(path: string, data: string, encoding: "utf8"): Promise<unknown> }): TextStorage {
    return {
        readFile: (path) => storage.readFile(path, "utf8"),
        writeFile: (path, data) => storage.writeFile(path, data, "utf8"),
    };
}

export default definePlugin({
    activate(ctx) {
        const t = (key: string, params?: Record<string, string | number>) => ctx.i18n.t(key, params);
        const client = new GlabClient((file, args, options) => ctx.command.run(file, args, options), DEFAULT_HOST);

        const missing = REQUIRED.filter((permission) => !ctx.permissions.has(permission));
        const notGranted = OPTIONAL.filter((permission) => !ctx.permissions.has(permission));
        if (notGranted.length) log.info("Optional permissions not granted; those features stay off", { notGranted });
        if (missing.length) {
            log.warn("Permissions not granted", { missing });
            ctx.ui.notify({ variant: "warning", durationMs: 0, message: t("permissions.missing", { list: missing.join(", ") }) });
        }
        const canStore = ctx.permissions.has("storage.read") && ctx.permissions.has("storage.write");

        const store = new WorkbenchStore(client, canStore ? adaptStorage(ctx.storage) : memoryStorage(), {
            onAttentionCount: (count) => ctx.ui.setWorkspaceViewBadge(VIEW_ID, count > 0 ? { kind: "count", count, tone: "accent" } : null),
            onNewAttention: (items) => {
                const first = items[0];
                if (!first) return;
                ctx.ui.notify({
                    variant: "info",
                    durationMs: 8000,
                    message: items.length === 1 ? t("notify.newOne", { ref: `${first.project}!${first.iid ?? ""}`, title: first.title }) : t("notify.newMany", { count: items.length }),
                });
            },
            onError: (message, error) => log.warn("GitLab refresh failed", { message, error }),
        });

        // Folders seen in conversations teach the plugin where each project is cloned.
        const probes = new ProjectProbeCache(
            client,
            () => store.getSettings().instances.length ? store.getSettings().instances : [DEFAULT_HOST],
            (target, cwd) => {
                if (!store.projectPath(target.host, target.path)) {
                    void store.setProjectPath(target.host, target.path, cwd).catch((error: unknown) => log.warn("Could not save project path", { error }));
                }
            },
            ctx.permissions.has("fs.read") ? ctx.fs : undefined,
        );

        // 宿主没有「发给指定会话」的接口，只能记住普通对话在哪、需要时先切回去。
        // `conversation.on` 要 agent.session.read：没有这个权限时它抛错，而抛在 activate 里会让
        // 整个插件加载失败（界面上就是「装好了但什么都不显示」），所以这里必须降级而不是冒泡。
        let activeCwd: string | null = null;
        const conversationSub =
            ctx.permissions.has("agent.session.read")
                ? ctx.conversation.on((event) => {
                      if (event.type === "conversation-changed") activeCwd = event.conversation.cwd;
                  })
                : { dispose: () => undefined };

        const deps: WorkbenchDeps = {
            store,
            probes,
            client,
            notify: (message, error) => ctx.ui.notify(error ? { message, error } : { message }),
            openExternal: (url) => {
                void ctx.ui.openExternal(url).catch((error: unknown) => ctx.ui.notify({ message: t("error.openLink"), error }));
            },
            setHeader: (header) => ctx.ui.setWorkspaceViewHeader(VIEW_ID, header),
            openWorkbench: () => ctx.ui.openWorkspaceView(VIEW_ID),
            openActivityTab: (cwd) => {
                const workCwd = cwd ?? panelReturnCwd();
                ctx.ui.openActivityTab("project", workCwd ? { cwd: workCwd, width: "max" } : { width: "max" });
                // 整页工作区路由上没有活动面板：先把目标状态写好，再退一步回到会话页，
                // 否则按钮只是给一个不存在的面板写状态（宿主 openActivityTab 不做导航）。
                leaveWorkspaceView();
            },
            insertPrompt: (text, options) => {
                const putInComposer = (): boolean => {
                    try {
                        ctx.conversation.insertText(text);
                        return true;
                    } catch (error) {
                        log.warn("Could not insert the hand-off prompt", { error });
                        ctx.ui.notify({ message: t("error.handoff"), error });
                        return false;
                    }
                };
                // 需要留在当前会话的动作：直接写进输入框，不参与交棒判断。
                if (options?.local) {
                    if (putInComposer() && isWorkspaceRoute()) leaveWorkspaceView();
                    return;
                }
                void (async () => {
                    try {
                        const settings = store.getSettings();
                        const workspaceRoute = isWorkspaceRoute();
                        // 工作区整页上没有挂载的会话输入框；以最后一次前台会话目录作为当前位置，
                        // 并优先把用户带回会话页，否则插入成功了用户也看不见。
                        const current = activeCwd ?? panelReturnCwd();
                        const activeIsProject = current ? await probes.isProjectDir(current) : false;
                        const remembered = settings.chatCwd || null;
                        // 记错的普通对话目录（被记成了项目克隆）不能用来回跳，否则跳回去还是同一个会话。
                        const chatCwd = remembered && remembered !== current ? remembered : null;
                        let plan = planHandoff({
                            activeCwd: current,
                            activeIsProject,
                            chatCwd,
                            target: settings.handoffTarget,
                        });
                        if (workspaceRoute && plan.kind === "insert") {
                            const fallback = chatCwd ?? current ?? Object.values(settings.projectPaths).find(Boolean) ?? null;
                            if (fallback) plan = { kind: "start-chat", cwd: fallback };
                        }
                        if (plan.kind === "learn-chat") {
                            // 当前就在普通对话里：记下它，下次从项目会话交棒时回得来。
                            void store.saveSettings({ ...settings, chatCwd: plan.cwd }).catch((error: unknown) => log.warn("Could not remember the chat folder", { error }));
                        }
                        if (plan.kind === "start-chat") {
                            try {
                                await ctx.conversation.createSession(plan.cwd);
                            } catch (error) {
                                log.warn("Could not switch to the ordinary conversation", { error });
                            }
                        }
                        if (putInComposer() && isWorkspaceRoute()) leaveWorkspaceView();
                    } catch (error) {
                        log.warn("Could not hand off the prompt", { error });
                        ctx.ui.notify({ message: t("error.handoff"), error });
                    }
                })();
            },
            version: ctx.plugin.version,
            login: (host) => {
                store.requestLogin(host);
                ctx.ui.openWorkspaceView(VIEW_ID);
            },
            openProject: (target) => {
                store.openProject(`${target.host}:${target.path}`);
                ctx.ui.openWorkspaceView(VIEW_ID);
            },
        };

        const applyTabVisibility = createProjectTabVisibility(ctx);
        const usePanelAction = createPanelHeaderAction(probes, (cwd) => deps.openActivityTab(cwd));

        const disposables = [
            conversationSub,
            ctx.ui.registerWorkspaceView({
                id: VIEW_ID,
                label: "%view.label%",
                description: "%view.description%",
                component: () => <WorkbenchView deps={deps} />,
            }),
            ...(ctx.permissions.has("ui.slot.ability-detail")
                ? [
                      ctx.ui.registerAbilityDetailSlot({
                          id: "gitlab-workbench-workbench-entry",
                          abilityId: "gitlab-workbench",
                          component: createAbilityWorkbenchEntry(() => ctx.ui.openWorkspaceView(VIEW_ID)),
                      }),
                  ]
                : []),
            ctx.ui.registerActivityTab({
                id: "project",
                label: "%tab.project.label%",
                component: () => <ProjectPanel deps={deps} />,
                scope_use: ["project", "conversation"],
                // Registration only adds the tab to the pool; it appears in a cloned project.
                initiallyVisible: false,
            }),
            ctx.agent.registerTool(gitlabInboxTool(store)),
        ];
        // 会话页顶栏右侧的「回到面板」：只在当前目录是 GitLab 克隆时出现。
        // 旧宿主没有 registerHeaderAction（需 Plugin API ^2.9.0）：缺了只是少一个按钮。
        if (typeof ctx.ui.registerHeaderAction === "function") {
            try {
                disposables.push(
                    ctx.ui.registerHeaderAction({
                        id: "project-panel",
                        order: 30,
                        pin: "prefer",
                        useAction: usePanelAction,
                    }),
                );
            } catch (error) {
                log.warn("Could not register the panel header action", { error });
            }
        }
        // The inbox tool answers with JSON; in the conversation it should look like a list.
        // Without `ui.slot.tool-call` the transcript keeps the host's default row — degraded, not broken.
        // 面板矩形内不能 portal，合并请求的完整界面由 global slot 承载。
        if (ctx.permissions.has("ui.slot.global")) {
            try {
                disposables.push(ctx.ui.registerGlobalSlot({ id: "gitlab-preview", component: () => <ProjectPreviewHost deps={deps} /> }));
                // 常驻无头 slot：跟随当前会话目录，决定 project 标签上不上栏。
                disposables.push(ctx.ui.registerGlobalSlot({ id: "project-presence", component: () => <ProjectPresenceHost probes={probes} apply={applyTabVisibility} /> }));
            } catch (error) {
                log.warn("Could not register the global slots", { error });
            }
        }
        // 对话区里的项目摘要：只读一行，点开进工作台。
        if (ctx.permissions.has("ui.slot.turn-card")) {
            try {
                disposables.push(
                    ctx.ui.registerTurnCard({
                        id: "gitlab-project-summary",
                        component: () => <ProjectTurnCard deps={deps} />,
                        scope_use: ["project", "conversation"],
                    }),
                );
            } catch (error) {
                log.warn("Could not register the conversation summary", { error });
            }
        }
        if (ctx.permissions.has("ui.slot.tool-call")) {
            try {
                disposables.push(
                    ctx.ui.registerToolCallSlot({
                        id: "gitlab-inbox-card",
                        toolName: "gitlab_inbox",
                        component: (props) => <InboxToolCall {...props} deps={deps} />,
                    }),
                );
            } catch (error) {
                log.warn("Could not register the conversation card", { error });
            }
        }

        if (!ctx.permissions.has("agent.command.run")) store.block(t("permissions.command"));

        void store
            .load()
            .then(() => {
                store.startPolling();
                return store.refresh();
            })
            .catch((error: unknown) => ctx.ui.notify({ message: t("error.load"), error }));

        return () => {
            store.stopPolling();
            probes.dispose();
            for (const disposable of disposables) disposable.dispose();
        };
    },
});
