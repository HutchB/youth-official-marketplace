import type { PluginContext } from "@vetta-org/plugin-sdk";
import type { AppDeps, DomesticDesktopApp } from "./deps";
import { DOMESTIC_META, browserLoginProfileId, detectLoginWall, domesticPlatformForApp, parseDomesticRenderedText } from "../../../domain/domestic-platform";

/** SDK 0.3.x 的类型还没有 shell / 新权限字面量；运行期按可选能力探测。 */
type OptionalShellApi = {
  openPathWithDefaultApplication: (path: string) => Promise<void>;
  listExternalApplications: (targetPath: string | null) => Promise<Array<{ id: string; name: string }>>;
};

function permissionGranted(ctx: PluginContext, permission: string): boolean {
  return (ctx.permissions.has as (name: string) => boolean)(permission);
}

function ctxShell(ctx: PluginContext): OptionalShellApi | null {
  const shell = (ctx as { shell?: OptionalShellApi }).shell;
  return shell ?? null;
}


function memoryStorage(): { read(path: string): Promise<string | null>; write(path: string, data: string): Promise<void> } {
  const files = new Map<string, string>();
  return {
    read: async (path) => files.get(path) ?? null,
    write: async (path, data) => {
      files.set(path, data);
    },
  };
}

export function createAppDeps(ctx: PluginContext): AppDeps {
  const canStore = ctx.permissions.has("storage.read") && ctx.permissions.has("storage.write");
  const storage = canStore
    ? {
        read: (path: string) => ctx.storage.readFile(path, "utf8").catch(() => null),
        write: async (path: string, data: string) => {
          await ctx.storage.writeFile(path, data, "utf8");
        },
      }
    : memoryStorage();

  const deps: AppDeps = {
    version: ctx.plugin.version,
    async fetchText(url, init) {
      if (!ctx.permissions.has("network.fetch")) {
        throw new Error("插件没有 network.fetch 权限，无法联网抓取公开页面。请在设置里重新授权。");
      }
      const response = await ctx.network.request<string>({
        url,
        method: init?.method ?? "GET",
        headers: {
          "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
          "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
          ...(init?.headers ?? {}),
        },
        ...(init?.json === undefined ? {} : { body: { type: "json" as const, value: init.json } }),
        responseType: init?.responseType ?? "text",
        timeoutMs: init?.timeoutMs ?? 15_000,
      });
      const body = typeof response.body === "string" ? response.body : JSON.stringify(response.body ?? "");
      // responseType=base64 时 body 就是 base64 字符串；text 时原样返回。
      return {
        ok: response.ok,
        status: response.status,
        statusText: response.statusText,
        body,
        headers: response.headers ?? {},
      };
    },
    ai: {
      // 文本模型选择改用宿主的 ModelPicker（与会话输入栏同一份目录），不依赖 ai.models.list 权限。
      listModels: async () => ({ defaultModel: null, models: [] }),
      complete: (request) => ctx.ai.complete(request),
    },
    media: {
      listProviders: () => {
        if (!ctx.permissions.has("media.generate")) {
          throw new Error("插件缺少 media.generate 权限，无法读取宿主图片/视频模型。请在 设置 → 能力 → 插件 里重新授权。");
        }
        return ctx.media.listProviders();
      },
      submit: (request) => ctx.media.submit(request),
      wait: (job, options) => ctx.jobs.wait(job, options),
      get: (job) => ctx.jobs.get(job) as Promise<import("@vetta-org/plugin-sdk").PluginJob<import("@vetta-org/plugin-sdk").PluginMediaArtifact>>,
      cancel: (job) => ctx.jobs.cancel(job) as Promise<import("@vetta-org/plugin-sdk").PluginJob<import("@vetta-org/plugin-sdk").PluginMediaArtifact>>,
      persist: async (artifact) => {
        const persisted = await ctx.artifacts.persist(artifact, { type: "plugin-blob" });
        if (persisted.type !== "plugin-blob") throw new Error("生成结果无法保存到插件存储");
        return { blobId: persisted.blobId, url: persisted.url, mimeType: persisted.mimeType };
      },
    },
    storage,
    notify: (message, error) => {
      ctx.ui.notify(error ? { message, error } : { message });
    },
    openExternal: (url) => {
      void ctx.ui.openExternal(url).catch((error: unknown) => ctx.ui.notify({ message: "无法打开链接", error }));
    },
    insertPrompt: (text) => {
      try {
        ctx.conversation.insertText(text);
      } catch (error) {
        ctx.ui.notify({ message: "无法把提示词放进会话输入框，请检查 agent.session.write 权限", error });
      }
    },
    copyText: async (text) => {
      // 先在点击的同步调用栈里用 execCommand 兜底，避免 Electron 插件页 clipboard API 被拒或丢失用户手势。
      try {
        const area = document.createElement("textarea");
        area.value = text;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.left = "-9999px";
        area.style.top = "0";
        document.body.appendChild(area);
        area.focus();
        area.select();
        const ok = typeof document.execCommand === "function" ? document.execCommand("copy") : false;
        document.body.removeChild(area);
        if (ok) return true;
      } catch {
        /* 继续尝试 navigator.clipboard */
      }
      try {
        if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          return true;
        }
      } catch {
        /* ignore */
      }
      return false;
    },
    sendPrompt: async (text, cwd) => {
      if (!ctx.permissions.has("agent.session.write")) {
        return { ok: false, error: "缺少 agent.session.write 权限，无法把任务直接交给宿主 AI。" };
      }
      const sendOnce = async (): Promise<{ ok: boolean; queued?: boolean; error?: string }> => {
        const result = await ctx.conversation.sendPrompt(text);
        if (result.status === "failed") return { ok: false, error: result.error?.message || "宿主 AI 拒绝了本次发送" };
        return { ok: true, queued: result.status === "queued" };
      };
      try {
        return await sendOnce();
      } catch (first) {
        if (cwd) {
          try {
            await ctx.conversation.createSession(cwd);
            return await sendOnce();
          } catch (second) {
            return { ok: false, error: second instanceof Error ? second.message : String(second) };
          }
        }
        return { ok: false, error: first instanceof Error ? first.message : String(first) };
      }
    },
    onConversationEvent: (listener) => {
      try {
        const disposable = ctx.conversation.on((event) => listener(event as unknown as { type: string; message?: { role?: string; text?: string }; delta?: string }));
        return () => {
          try {
            disposable.dispose();
          } catch {
            /* ignore */
          }
        };
      } catch {
        return undefined;
      }
    },
    locale: () => ctx.i18n.locale,
    imageDataUrl: async (url: string) => {
      if (!ctx.permissions.has("network.fetch")) return null;
      if (!/^https?:\/\//i.test(url)) return null;
      try {
        const response = await ctx.network.request<string>({
          url,
          headers: { Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8", Referer: "https://www.youtube.com/" },
          responseType: "base64",
          timeoutMs: 15_000,
        });
        if (!response.ok || typeof response.body !== "string" || !response.body) return null;
        const contentType = Object.entries(response.headers ?? {}).find(([key]) => key.toLowerCase() === "content-type")?.[1] ?? "image/jpeg";
        const mime = contentType.split(";")[0]?.trim() || "image/jpeg";
        return `data:${mime};base64,${response.body}`;
      } catch {
        return null;
      }
    },
    ...(ctx.permissions.has("fs.read") && ctx.permissions.has("fs.write")
      ? {
          fs: {
            writeFile: (path: string, content: string, encoding?: "utf8" | "base64") => ctx.fs.writeFile(path, content, encoding),
            readBinaryFile: (path: string) => ctx.fs.readBinaryFile(path),
            createDirectory: (path: string) => ctx.fs.createDirectory(path).catch(() => undefined),
            delete: (path: string) => ctx.fs.delete(path),
          },
        }
      : {}),
    ...(ctx.permissions.has("agent.command.run")
      ? {
          command: {
            run: (file: string, args: string[], options?: { cwd?: string; timeoutMs?: number }) => ctx.command.run(file, args, options),
          },
        }
      : {}),
    // `shell.open-external-app` 是宿主 2.30.0 的新权限；随包 SDK（0.3.x npm 版）的
    // 权限/类型还没有它，因此 manifest 暂不声明，这里按可选能力探测，缺权限时整块退化。
    ...(permissionGranted(ctx, "shell.open-external-app") && ctxShell(ctx) !== null
      ? {
          shell: {
            openPathWithDefaultApplication: (path: string) => ctxShell(ctx)!.openPathWithDefaultApplication(path),
          },
        }
      : {}),
    ...(ctx.permissions.has("browser.read")
      ? {
          browserText: async (url: string, hosts: readonly string[]) => {
            const allowedHosts = hosts.filter((host) => {
              try {
                return host.trim().length > 0;
              } catch {
                return false;
              }
            });
            const session = await ctx.browser.sessions.create({ allowedHosts, headed: false });
            try {
              await ctx.browser.navigate(session.id, url);
              await new Promise((resolve) => setTimeout(resolve, 1800));
              const snapshot = await ctx.browser.snapshot(session.id).catch(() => null);
              const text = await ctx.browser.readText(session.id, { maxChars: 20_000 }).catch(() => null);
              return `${snapshot?.content ?? ""}\n${text?.text ?? ""}`.trim();
            } finally {
              await ctx.browser.sessions.close(session.id).catch(() => undefined);
            }
          },
        }
      : {}),
  };
  const isMac = typeof navigator !== "undefined" && /Mac/i.test(`${navigator.platform ?? ""} ${navigator.userAgent ?? ""}`);
  const shell = ctxShell(ctx);
  if (permissionGranted(ctx, "shell.open-external-app") && typeof shell?.listExternalApplications === "function") {
    const findApps = async (): Promise<DomesticDesktopApp[]> => {
      try {
        const apps = await shell!.listExternalApplications(null);
        const found: DomesticDesktopApp[] = [];
        const seen = new Set<string>();
        for (const app of apps) {
          const platform = domesticPlatformForApp(app.name);
          if (!platform || seen.has(platform)) continue;
          seen.add(platform);
          found.push({ id: app.id, name: app.name, platform });
        }
        return found;
      } catch {
        return [];
      }
    };
    const desktopScript = `on run argv
  set appName to item 1 of argv
  set kw to item 2 of argv
  set platform to item 3 of argv
  tell application appName to activate
  delay 0.8
  tell application "System Events"
    tell process appName
      set frontmost to true
      delay 0.4
      if platform is "wx" then
        try
          click (first UI element of entire contents of window 1 whose name contains "视频号" or description contains "视频号" or title contains "视频号")
          delay 1.2
        end try
      end if
      try
        keystroke "f" using {command down}
        delay 0.4
      end try
      keystroke kw
      delay 0.25
      key code 36
      delay 2.0
      set outText to ""
      set els to entire contents of window 1
      repeat with el in els
        try
          set r to role of el
          if r is "AXStaticText" or r is "AXLink" or r is "AXButton" or r is "AXCell" then
            set v to ""
            try
              set v to value of el as text
            end try
            if v is "" then
              try
                set v to name of el as text
              end try
            end if
            if (length of v) > 3 and (length of v) < 140 then
              set u to ""
              try
                set u to value of attribute "AXURL" of el as text
              end try
              if u is not "" then
                set outText to outText & v & "||" & u & linefeed
              else
                set outText to outText & v & linefeed
              end if
            end if
          end if
        end try
      end repeat
      return outText
    end tell
  end tell
end run`;
    deps.desktopDomestic = {
      detect: findApps,
      search: async (platform, keyword) => {
        const apps = await findApps();
        const app = apps.find((item) => item.platform === platform);
        if (!app) return { items: [], operated: false, note: `未检测到${DOMESTIC_META[platform].label}桌面客户端` };
        if (!isMac) return { items: [], operated: false, note: "桌面端自动搜索当前仅支持 macOS；可使用宿主浏览器登录态" };
        if (!ctx.permissions.has("agent.command.run")) return { items: [], operated: false, note: "缺少 agent.command.run 权限，无法操作桌面客户端" };
        try {
          const result = await ctx.command.run("osascript", ["-e", desktopScript, app.name, keyword, platform], { timeoutMs: 30_000 });
          if (result.exitCode !== 0) return { items: [], operated: false, note: `桌面客户端自动操作失败（可能未授予辅助功能权限）：${(result.stderr || "osascript 退出异常").slice(0, 160)}` };
          const items = parseDomesticRenderedText(result.stdout, platform, keyword);
          if (!items.length) return { items: [], operated: true, note: `${DOMESTIC_META[platform].label}桌面端未读取到搜索结果（窗口结构可能变化或需要先在客户端登录）` };
          return { items, operated: true, note: `来自${DOMESTIC_META[platform].label}桌面客户端` };
        } catch (error) {
          return { items: [], operated: false, note: `桌面客户端自动搜索不可用：${error instanceof Error ? error.message : String(error)}` };
        }
      },
    };
  }
  if (ctx.permissions.has("browser.read")) {
    const canPersist = ctx.permissions.has("browser.profile.persist");
    const randomDelay = (base: number) => new Promise((resolve) => setTimeout(resolve, base + Math.floor(Math.random() * 900)));
    deps.browserDomestic = {
      search: async (platform, keyword) => {
        if (platform === "wx") return { items: [], operated: false, note: "视频号没有公开网页搜索，请优先使用桌面微信视频号或 Bing 公开索引" };
        const meta = DOMESTIC_META[platform];
        let session: { id: string } | null = null;
        try {
          session = await ctx.browser.sessions.create({
            ...(canPersist ? { profile: { type: "persistent" as const, id: browserLoginProfileId(platform) } } : {}),
            headed: false,
            allowedHosts: [...meta.hosts],
          });
        } catch (error) {
          return { items: [], operated: false, note: `宿主浏览器会话不可用：${error instanceof Error ? error.message : String(error)}` };
        }
        try {
          await ctx.browser.navigate(session.id, meta.webSearchUrl(keyword));
          await randomDelay(1400);
          const snapshot = await ctx.browser.snapshot(session.id).catch(() => null);
          const text = await ctx.browser.readText(session.id, { maxChars: 20_000 }).catch(() => null);
          const content = `${snapshot?.content ?? ""}\n${text?.text ?? ""}`.trim();
          if (detectLoginWall(content, platform)) {
            return {
              items: [],
              operated: true,
              loginRequired: true,
              note: `${meta.label}浏览器页面需要登录或出现安全验证；请先在插件侧栏「国内平台登录」里打开${meta.label}登录一次（使用持久登录态，自动搜集不会模拟登录或频繁访问）`,
            };
          }
          const items = parseDomesticRenderedText(content, platform, keyword);
          if (!items.length) {
            return {
              items: [],
              operated: true,
              note: canPersist
                ? `${meta.label}浏览器登录态页面未解析到结果（可能需要重新登录或页面结构变化）`
                : `${meta.label}浏览器页面未解析到结果；未授权 browser.profile.persist，无法保存登录态`,
            };
          }
          return { items, operated: true, note: canPersist ? `来自${meta.label}浏览器登录态` : `来自${meta.label}公开渲染页面（未持久登录态）` };
        } catch (error) {
          return { items: [], operated: true, note: `${meta.label}浏览器读取失败：${error instanceof Error ? error.message : String(error)}` };
        } finally {
          await ctx.browser.sessions.close(session.id).catch(() => undefined);
        }
      },
      openLogin: async (platform) => {
        if (!canPersist) return { ok: false, error: "缺少 browser.profile.persist 权限，请在插件设置中授权后重试" };
        const meta = DOMESTIC_META[platform];
        try {
          const session = await ctx.browser.sessions.create({ profile: { type: "persistent", id: browserLoginProfileId(platform) }, headed: true, allowedHosts: [...meta.hosts] });
          await ctx.browser.navigate(session.id, meta.webSearchUrl("热门"));
          return { ok: true, note: `已打开${meta.label}登录窗口：请完成登录（扫码/账号密码），之后关闭窗口即可，后续搜集会复用该登录态。` };
        } catch (error) {
          return { ok: false, error: `打开登录窗口失败：${error instanceof Error ? error.message : String(error)}` };
        }
      },
    };
  }
  return deps;
}
