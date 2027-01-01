import {
	__ActivityTabContext,
	__PluginI18nContext,
	__setPluginHostBridge,
	type PluginAgentToolRegistration,
	type PluginCodingAgentHookRegistration,
	type PluginContext,
} from "@vetta-org/plugin-sdk";
import type { ReactElement, ReactNode } from "react";
import { vi } from "vitest";
import en from "../../locales/en.json";
import zh from "../../locales/zh.json";
import plugin from "../index";
import { createFakeVercel } from "./fake-vercel";

const translate = (key: string, values: Record<string, string | number> = {}): string =>
	((zh as Record<string, string>)[key] ?? `⟦${key}⟧`).replace(/\{\{(\w+)\}\}/gu, (_match, name: string) =>
		String(values[name] ?? ""),
	);

// jsdom has no layout, which the host's scrolling and popup components observe.
vi.stubGlobal(
	"ResizeObserver",
	class {
		observe() {}
		unobserve() {}
		disconnect() {}
	},
);
Element.prototype.scrollIntoView = () => {};
Element.prototype.hasPointerCapture = () => false;

__setPluginHostBridge({
	useLocale: () => "zh",
	useSidebarState: () => ({ collapsed: false, narrow: false, visible: true }),
	useActiveConversation: () => ({ id: "session-1", cwd: null, sessionPath: null, model: null, isStreaming: false }),
} as never);

export const LINKED = "/work/shop";

/** Youth around the plugin: Chinese interface, files and storage in memory, and the fake Vercel. */
export function createHost(options: { files?: Record<string, unknown>; storage?: Record<string, unknown> } = {}) {
	const vercel = createFakeVercel();
	const encode = (values: Record<string, unknown> = {}) =>
		new Map(Object.entries(values).map(([path, value]) => [path, JSON.stringify(value)]));
	const files = encode(
		options.files ?? { [`${LINKED}/.vercel/project.json`]: { projectId: "prj_shop", orgId: "team_one" } },
	);
	const storage = encode(options.storage);
	const tools = new Map<string, PluginAgentToolRegistration<never>>();
	const hooks: PluginCodingAgentHookRegistration[] = [];
	const views: { component: (props: never) => ReactElement }[] = [];
	const tabs: { component: () => ReactElement; useMeta: (props: { cwd: string | null }) => unknown }[] = [];
	const cards: { component: (props: never) => ReactElement; pendingFor: (call: never) => unknown }[] = [];
	const closeNotice = vi.fn();
	const collect =
		<T,>(list: T[]) =>
		(item: T) => {
			list.push(item);
			return { dispose() {} };
		};
	const ui = {
		notify: vi.fn((_notice: Record<string, unknown>) => ({ update: () => true, close: closeNotice })),
		openWorkspaceView: vi.fn(),
		setWorkspaceViewHeader: vi.fn(),
		setWorkspaceViewBadge: vi.fn(),
		openExternal: vi.fn(async () => {}),
		isSessionInView: () => false,
		registerWorkspaceView: collect(views),
		registerActivityTab: collect(tabs),
		registerCardRenderer: collect(cards),
	};
	const conversation = {
		insertText: vi.fn(),
		createSession: vi.fn(async (_cwd: string) => ({})),
		sendPrompt: vi.fn(async (_text: string) => ({ status: "sent" })),
	};
	const fs = {
		stat: async (path: string) => (files.has(path) ? { size: 1, modifiedAt: 0, createdAt: 0 } : null),
		readFile: async (path: string) => ({ content: files.get(path)!, encoding: "utf8" }),
		pickDirectory: vi.fn(async () => null as { path: string } | null),
	};
	const context = {
		plugin: { id: "vercel-console", version: "0.0.0" },
		permissions: { has: () => true, require() {} },
		command: vercel.command,
		cliProviders: vercel.cliProviders,
		ui,
		fs,
		conversation,
		storage: {
			readFile: async (path: string) => storage.get(path) ?? null,
			writeFile: async (path: string, data: string) => {
				storage.set(path, data);
			},
		},
		i18n: { locale: "zh", t: translate, onChange: () => ({ dispose() {} }) },
		agent: {
			registerTool: (tool: PluginAgentToolRegistration<never>) => {
				tools.set(tool.name ?? tool.id, tool);
				return { dispose: () => tools.delete(tool.name ?? tool.id) };
			},
			registerHook: collect(hooks),
		},
	} as unknown as PluginContext;
	const deactivate = plugin.activate(context) as unknown as () => void;
	const View = views[0]!.component as unknown as (props: { params: Record<string, string> }) => ReactElement;
	const Tab = tabs[0]!.component;
	const Card = cards[0]!.component as unknown as (props: Record<string, unknown>) => ReactElement;
	return {
		vercel,
		ui,
		fs,
		files,
		storage,
		conversation,
		hooks,
		tabs,
		cards,
		closeNotice,
		deactivate,
		View,
		Tab,
		Card,
		callTool: <T = Record<string, unknown>>(name: string, input: unknown, cwd: string | null = LINKED): Promise<T> =>
			Promise.resolve(
				tools.get(name)!.handler({
					trigger: { kind: "tool-call", timestamp: 0, toolCallId: "1", toolId: name, toolName: name, input },
					session: { id: "session-1", cwd, scenario: "project" },
				} as never),
			) as Promise<T>,
	};
}
export type Host = ReturnType<typeof createHost>;

export function HostFrame({ children, cwd = null }: { children: ReactNode; cwd?: string | null }): ReactElement {
	return (
		<__PluginI18nContext.Provider value={{ locales: { zh, en }, defaultLocale: "en" }}>
			<__ActivityTabContext.Provider value={{ cwd, active: true } as never}>{children}</__ActivityTabContext.Provider>
		</__PluginI18nContext.Provider>
	);
}
