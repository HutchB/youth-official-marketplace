import type { PluginAiCompleteRequest, PluginAiCompleteResult, PluginAiModelListResult } from "@vetta-org/plugin-sdk";
import type { PluginMediaArtifact, PluginMediaGenerateRequest, PluginJob, PluginMediaProviderDescriptor, PluginArtifactRef } from "@vetta-org/plugin-sdk";
import type { DomesticPlatform } from "../../../domain/domestic-platform";

export interface DomesticDesktopApp {
  id: string;
  name: string;
  platform: DomesticPlatform;
}

export interface DomesticSearchOutcome {
  items: import("../../../domain/types").VideoItem[];
  note?: string;
  /** 是否真正触发了机器访问（用于统一节流/冷却计数）。 */
  operated?: boolean;
  loginRequired?: boolean;
}

export interface FetchLikeResponse {
  ok: boolean;
  status: number;
  statusText: string;
  body: string;
  headers: Record<string, string>;
}

export interface AppDeps {
  version: string;
  fetchText(url: string, init?: { method?: "GET" | "POST"; headers?: Record<string, string>; json?: unknown; timeoutMs?: number; responseType?: "text" | "base64" }): Promise<FetchLikeResponse>;
  ai: {
    listModels(): Promise<PluginAiModelListResult>;
    complete(request: PluginAiCompleteRequest): Promise<PluginAiCompleteResult>;
  };
  media: {
    listProviders(): Promise<readonly PluginMediaProviderDescriptor[]>;
    submit(request: PluginMediaGenerateRequest): Promise<PluginJob<PluginMediaArtifact>>;
    wait(job: PluginJob<PluginMediaArtifact>, options?: { pollIntervalMs?: number }): Promise<PluginJob<PluginMediaArtifact>>;
    get?: (job: PluginJob<PluginMediaArtifact> | string) => Promise<PluginJob<PluginMediaArtifact>>;
    cancel?: (job: PluginJob<PluginMediaArtifact> | string) => Promise<PluginJob<PluginMediaArtifact>>;
    persist(artifact: PluginArtifactRef): Promise<{ blobId: string; url: string; mimeType: string }>;
  };
  storage: {
    read(path: string): Promise<string | null>;
    write(path: string, data: string): Promise<void>;
  };
  notify(message: string, error?: unknown): void;
  openExternal(url: string): void;
  insertPrompt(text: string): void;
  copyText(text: string): Promise<boolean>;
  /** 把提示词直接发送给宿主会话（使用宿主当前配置的模型开始工作）。 */
  sendPrompt?: (text: string, cwd?: string) => Promise<{ ok: boolean; queued?: boolean; error?: string }>;
  /** 订阅宿主会话事件，用于把宿主 AI 的对话结果回填并渲染到插件面板。 */
  onConversationEvent?: (listener: (event: { type: string; message?: { role?: string; text?: string }; delta?: string }) => void) => (() => void) | undefined;
  /** 可选：把本机 HTML 文件交给系统默认应用（外部浏览器）打开。 */
  shell?: { openPathWithDefaultApplication(path: string): Promise<void> };
  locale(): string;
  /** 可选：通过宿主浏览器渲染页面后读取文本（public 页被 JS/风控挡住时的回退）。 */
  browserText?: (url: string, hosts: readonly string[]) => Promise<string>;
  /** 可选：检测本机已安装/可用的国内平台桌面客户端。 */
  desktopDomestic?: {
    detect(): Promise<DomesticDesktopApp[]>;
    search(platform: DomesticPlatform, keyword: string): Promise<DomesticSearchOutcome>;
  };
  /** 可选：优先使用宿主浏览器登录态（持久 profile）搜索国内平台，必要时由用户先登录一次。 */
  browserDomestic?: {
    search(platform: DomesticPlatform, keyword: string): Promise<DomesticSearchOutcome>;
    openLogin(platform: DomesticPlatform): Promise<{ ok: boolean; error?: string; note?: string }>;
  };
  /** 可选：宿主文件与命令能力（用于可选的原生 FFmpeg MP4 导出）。 */
  fs?: {
    writeFile(path: string, content: string, encoding?: "utf8" | "base64"): Promise<void>;
    readBinaryFile(path: string): Promise<{ data: string; mimeType: string; size: number }>;
    createDirectory(path: string): Promise<void>;
    delete(path: string): Promise<void>;
  };
  command?: {
    run(file: string, args: string[], options?: { cwd?: string; timeoutMs?: number }): Promise<{ stdout: string; stderr: string; exitCode: number | null }>;
  };
  /** 可选：通过宿主主进程网络读取远程图片为 data URL（渲染层图片被跨域/风控挡住时兜底）。 */
  imageDataUrl?: (url: string) => Promise<string | null>;
}

export async function fetchJson<T>(deps: AppDeps, url: string, headers?: Record<string, string>): Promise<T> {
  const res = await deps.fetchText(url, { headers: { Accept: "application/json", ...(headers ?? {}) } });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`.trim());
  return JSON.parse(res.body) as T;
}
