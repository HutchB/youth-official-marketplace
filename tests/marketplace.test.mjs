import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = fileURLToPath(new URL("../", import.meta.url));
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const catalog = readJson(resolve(root, ".vetta/marketplace.source.json"));
const bySlug = new Map(catalog.abilities.map((ability) => [ability.slug, ability]));
const trackedFiles = new Set(
  execFileSync("git", ["ls-files", "-z"], { cwd: root, maxBuffer: 64 * 1024 * 1024 }).toString("utf8").split("\0"),
);

function assertTrackedPresentationResource(path) {
  const repositoryPath = relative(root, path).split(sep).join("/");
  assert.ok(trackedFiles.has(repositoryPath), `Presentation resource is not tracked: ${repositoryPath}`);
}

// Inspect only explicitly referenced packages; an unrelated directory is not a catalog entry.
for (const bundle of catalog.abilities.filter((ability) => ability.type === "bundle")) {
  for (const member of bundle.config.members) {
    if (!member.source) continue;
    assert.equal(catalog.schemaVersion, 3);
    const descriptor = readJson(packageFile(root, `${member.source.path}/ability.json`));
    assert.equal(descriptor.type, member.type);
    assert.equal(descriptor.slug, member.slug);
    if (bySlug.has(member.slug)) {
      assert.equal(bySlug.get(member.slug).source.path, member.source.path);
    } else {
      assert.equal("config" in descriptor, false);
      assert.equal("source" in descriptor, false);
      bySlug.set(member.slug, { ...descriptor, source: member.source, minAppVersion: member.minAppVersion });
    }
  }
}

// CI 只构建尚未发布的插件版本；已发布版本的制品在它发布那次已经检查过，本次没有 dist/ 可查。
// 找不到构建记录（例如本地用 --output 指到别处）时按全部已构建处理，保持原有的严格检查。
const publicationPath = resolve(root, ".marketplace-build/publication.json");
const builtSlugs = existsSync(publicationPath)
  ? new Set(readJson(publicationPath).packages.map((item) => item.slug))
  : null;
const builtThisRun = (slug) => builtSlugs === null || builtSlugs.has(slug);

function packageFile(directory, path) {
  assert.equal(typeof path, "string");
  const target = resolve(directory, path);
  const rel = relative(directory, target);
  assert.ok(rel && !isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`), path);
  assert.ok(existsSync(target), `Missing package resource: ${path}`);
  assert.equal(lstatSync(target).isSymbolicLink(), false, path);
  return target;
}

test("plugin sources declare compatibility without tracking releases or build output", () => {
  assert.equal(catalog.schemaVersion, 3);
  assert.equal(catalog.minAppVersion, "0.5.59");
  for (const ability of bySlug.values()) {
    if (ability.type !== "plugin") continue;
    const source = packageFile(root, ability.source.path);
    const plugin = readJson(packageFile(source, "plugin.json"));
    assert.equal(ability.version, plugin.version);
    assert.match(ability.minAppVersion, /^\d+\.\d+\.\d+$/u);
    assert.equal(ability.releases, undefined);
    const tracked = execFileSync("git", ["ls-files", "--", `${ability.source.path}/dist`, `${ability.source.path}/release`], {
      cwd: root, encoding: "utf8",
    }).trim();
    assert.equal(tracked, "", `${ability.slug} build output is still tracked`);
  }
});

test("catalog identities are unique and display names do not contain ability types", () => {
  assert.equal(new Set(catalog.abilities.map((ability) => ability.slug)).size, catalog.abilities.length);
  for (const ability of bySlug.values()) {
    const names = [ability.name, ...Object.values(ability.detail?.i18n ?? {}).map((locale) => locale.name)];
    for (const name of names) {
      assert.ok(name?.trim(), ability.slug);
      assert.doesNotMatch(name, /\b(?:mcp|skill|plugin|bundle)\b|技能|插件|套装/iu, ability.slug);
    }
  }
});

test("categorized entries have consistent Chinese and English group labels", () => {
  const labels = new Map();
  for (const ability of bySlug.values()) {
    if (!ability.category) continue;
    assert.ok(ability.categoryI18n?.zh?.trim(), ability.slug);
    assert.ok(ability.categoryI18n?.en?.trim(), ability.slug);
    if (labels.has(ability.category)) {
      assert.deepEqual(ability.categoryI18n, labels.get(ability.category));
    }
    labels.set(ability.category, ability.categoryI18n);
  }
});

const OFFICIAL_CATEGORY_TAXONOMY = new Map([
  ["AI & Models", { zh: "AI 与模型", en: "AI & Models" }],
  ["Developer & Data", { zh: "开发与数据", en: "Developer & Data" }],
  ["Office & Business", { zh: "办公与业务", en: "Office & Business" }],
  ["Design & Creative", { zh: "设计与创意", en: "Design & Creative" }],
  ["Media & 3D", { zh: "影音与 3D", en: "Media & 3D" }],
  ["Web & Social", { zh: "网络与社交", en: "Web & Social" }],
  ["Security & Reverse Engineering", { zh: "安全与逆向", en: "Security & Reverse Engineering" }],
  ["Content & Writing", { zh: "内容与写作", en: "Content & Writing" }],
  ["Productivity & Growth", { zh: "效率与成长", en: "Productivity & Growth" }],
  ["System & Utilities", { zh: "系统工具", en: "System & Utilities" }],
  ["Entertainment", { zh: "休闲娱乐", en: "Entertainment" }],
]);

test("official abilities use the complete Youth category taxonomy", () => {
  const used = new Set();
  for (const ability of catalog.abilities) {
    const expected = OFFICIAL_CATEGORY_TAXONOMY.get(ability.category);
    assert.ok(expected, `${ability.slug} uses unknown category ${ability.category}`);
    assert.deepEqual(ability.categoryI18n, expected, ability.slug);
    used.add(ability.category);
  }
  assert.deepEqual([...used].sort(), [...OFFICIAL_CATEGORY_TAXONOMY.keys()].sort());
});

for (const ability of bySlug.values()) {
  test(`${ability.slug}: package identity and bilingual presentation resources match the catalog`, () => {
    const directory = packageFile(root, ability.source.path);
    const presentation = readJson(packageFile(directory, "ability.json"));
    for (const field of ["slug", "type", "version"]) {
      assert.equal(presentation[field], ability[field], field);
    }
    assert.ok(ability.detail?.i18n?.zh?.description?.trim());
    const detail = presentation.detail;
    assert.ok(detail.i18n?.zh?.path);
    for (const source of [detail, ...Object.values(detail.i18n)]) {
      const path = packageFile(directory, source.path);
      assertTrackedPresentationResource(path);
      if ((source.format ?? detail.format) === "blocks") {
        const document = readJson(path);
        assert.equal(document.schemaVersion, 1);
        assert.ok(document.blocks.length > 0);
      } else {
        assert.ok(readFileSync(path, "utf8").trim());
      }
      if (source.fallback) assertTrackedPresentationResource(packageFile(directory, source.fallback));
    }
    if (!/^(?:solar:|https:\/\/)/.test(presentation.icon)) {
      assertTrackedPresentationResource(packageFile(directory, presentation.icon));
    }
    if (ability.type === "mcp") {
      assert.equal("config" in ability, false);
      const mcp = readJson(packageFile(directory, "mcp.json"));
      assert.equal(mcp.slug, ability.slug);
      assert.equal(mcp.version, ability.version);
    }
    if (ability.type === "skill") {
      const skill = readFileSync(packageFile(directory, "SKILL.md"), "utf8");
      const frontmatter = skill.match(/^---\r?\n([\s\S]*?)\r?\n---/u)?.[1];
      assert.ok(frontmatter);
      const scalar = (key) => frontmatter.match(new RegExp(`^${key}:\\s*(.+)$`, "mu"))?.[1]
        .trim().replace(/^(["'])(.*)\1$/u, "$2");
      assert.equal(scalar("name"), ability.slug);
      assert.equal(scalar("version"), ability.version);
    }
  });
}

test("plugin manifests with %key% name or description resolve them in the default locale catalog", () => {
  const placeholder = /^%([^%]+)%$/u;
  for (const ability of bySlug.values()) {
    if (ability.type !== "plugin") continue;
    const directory = packageFile(root, ability.source.path);
    const plugin = readJson(packageFile(directory, "plugin.json"));
    const defaultLocale = typeof plugin.defaultLocale === "string" && plugin.defaultLocale.trim()
      ? plugin.defaultLocale.trim()
      : "zh";
    const keys = [plugin.name, plugin.description].flatMap((value) => {
      if (typeof value !== "string") return [];
      const match = placeholder.exec(value.trim());
      return match ? [match[1]] : [];
    });
    if (keys.length === 0) continue;
    const catalog = readJson(packageFile(directory, `locales/${defaultLocale}.json`));
    for (const key of keys) {
      assert.equal(typeof catalog[key], "string", `${ability.slug}: locales/${defaultLocale}.json missing ${key}`);
      assert.ok(catalog[key].trim(), `${ability.slug}: locales/${defaultLocale}.json has empty ${key}`);
    }
  }
});

test("bundles resolve distinct, separately installable packages without requiring independent listings", () => {
  for (const bundle of catalog.abilities.filter((ability) => ability.type === "bundle")) {
    const seen = new Set();
    assert.ok(bundle.config.members.length > 0);
    for (const member of bundle.config.members) {
      assert.ok(["skill", "mcp", "plugin"].includes(member.type));
      assert.equal(bySlug.get(member.slug)?.type, member.type);
      assert.equal(seen.has(member.slug), false);
      seen.add(member.slug);
    }
  }
});

test("Feishu provides the official CLI lifecycle without adding an Action, MCP server or Agent tool", () => {
  const ability = bySlug.get("feishu");
  assert.equal(ability?.type, "plugin");
  const directory = packageFile(root, ability.source.path);
  const plugin = readJson(packageFile(directory, "plugin.json"));
  assert.deepEqual(plugin.providers, {
    cli: [{
      id: "lark-cli",
      command: "lark-cli",
      probe: { args: ["--version"], timeoutMs: 10000 },
      install: {
        command: "npx",
        args: ["-y", "@larksuite/cli@latest", "install"],
        timeoutMs: 600000,
      },
    }],
  });
  assert.equal("commands" in plugin, false);
  assert.equal("mcpServers" in plugin, false);
  assert.equal("tools" in plugin.agent, false);
  assert.ok(plugin.permissions.includes("ui.slot.ability-detail"));

  const skill = readFileSync(packageFile(directory, "agent/skills/feishu/SKILL.md"), "utf8");
  assert.match(skill, /lark-cli skills list/u);
  assert.match(skill, /lark-cli skills read <skill-name>/u);
  assert.match(skill, /existing shell/u);
  assert.match(skill, /Do not invent a Youth tool or MCP layer/u);

  for (const detailPath of ["detail.json", "detail.zh.json"]) {
    const text = JSON.stringify(readJson(packageFile(directory, detailPath)));
    assert.match(text, /lark-cli/u);
    assert.match(text, /QR|二维码/u);
    assert.match(text, /Secret/u);
  }
});

test("Shimo ships its reader Skills inside the plugin package", () => {
  const ability = bySlug.get("shimo-reader");
  assert.equal(ability?.type, "plugin");
  const directory = packageFile(root, ability.source.path);
  const packageJson = readJson(packageFile(directory, "package.json"));
  assert.equal(packageJson.devDependencies["@vetta-org/ui"], "^0.1.1");
  const plugin = readJson(packageFile(directory, "plugin.json"));
  assert.ok(plugin.permissions.includes("agent.skills.control"));
  assert.ok(plugin.permissions.includes("ai.models.list"));
  assert.ok(plugin.permissions.includes("ai.complete"));
  assert.equal(plugin.permissions.includes("agent.session.read"), false);
  assert.equal(plugin.permissions.includes("agent.session.write"), false);
  assert.deepEqual(plugin.styles, ["dist/style.css"]);
  if (builtThisRun("shimo-reader")) packageFile(directory, "dist/style.css");
  assert.equal(readJson(packageFile(directory, "locales/en.json")).name, "Shimo");
  assert.equal(readJson(packageFile(directory, "locales/zh.json")).name, "拾墨");
    assert.deepEqual(plugin.agent?.skillPaths, [
      "agent/skills/shimo-reading-coach",
      "agent/skills/shimo-poetry-analysis",
      "agent/skills/shimo-reading-records",
    ]);
    packageFile(directory, "src/reader/useReaderController.ts");
    packageFile(directory, "src/reader/components/NoteComposer.tsx");
    packageFile(directory, "src/reader/components/PdfReader.tsx");
    const readerSources = readdirSync(packageFile(directory, "src/reader/components"))
      .filter((name) => name.endsWith(".tsx") && !name.endsWith(".test.tsx"))
      .map((name) => readFileSync(packageFile(directory, `src/reader/components/${name}`), "utf8"))
      .join("\n");
    assert.doesNotMatch(readerSources, /window\.prompt/u);
    assert.match(readerSources, /from "@vetta-org\/ui"/u);
    // Native filter buttons have an explicit type and keyboard semantics; text inputs use the UI package.
    assert.doesNotMatch(readerSources, /<(?:input|select)\b/u);
    assert.equal(existsSync(resolve(directory, "src/reader/components/icons.tsx")), false);

  const skillContracts = [
    ["agent/skills/shimo-reading-coach/SKILL.md", /selected reading model/u],
    ["agent/skills/shimo-poetry-analysis/SKILL.md", /Pinyin belongs above/u],
    ["agent/skills/shimo-reading-records/SKILL.md", /material title/u],
  ];
  for (const [path, marker] of skillContracts) {
    assert.match(readFileSync(packageFile(directory, path), "utf8"), marker);
  }
  const bundle = bySlug.get("shimo");
  assert.deepEqual(bundle.config.members.map((member) => member.slug), ["shimo-reader", "pdf"]);
});

test("CLIProxyAPI keeps service-specific behavior in the marketplace plugin and pins a five-platform runtime set", () => {
  const ability = bySlug.get("cli-proxy-api");
  assert.equal(ability?.type, "plugin");
  assert.equal(catalog.minAppVersion, "0.5.59");
  const directory = packageFile(root, ability.source.path);
  const presentation = readJson(packageFile(directory, "ability.json"));
  assert.equal(presentation.icon, "assets/icon.png");
  const icon = readFileSync(packageFile(directory, presentation.icon));
  assert.equal(icon.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  const plugin = readJson(packageFile(directory, "plugin.json"));
  assert.equal(plugin.pluginApiVersion, "^2.4.0");
  assert.deepEqual(plugin.permissions.sort(), ["media.provider.register", "models.manage", "network.fetch", "shell.openExternal", "storage.read", "storage.write", "ui.slot.ability-detail", "ui.slot.workspace-view"]);
  assert.deepEqual(plugin.network.allowedHosts.sort(), ["github.com", "release-assets.githubusercontent.com"]);

  const services = plugin.providers?.services;
  assert.equal(services?.length, 1);
  const service = services[0];
  assert.equal(service.id, "proxy");
  const upstream = readJson(packageFile(directory, "upstream.json"));
  const runtimeLock = readJson(packageFile(directory, "runtime-lock.json"));
  assert.equal(service.runtime.version, `${upstream.core.version}+gemini.${upstream.providerPlugins["gemini-cli"].version}`);
  assert.equal(runtimeLock.version, service.runtime.version);
  assert.equal(service.templates[0].mode, "render");
  assert.deepEqual(service.health.readiness, { mode: "plugin" });
  assert.ok(service.process.args.includes("${VETTA_SERVICE_CACHE_DIR}/config.yaml"));
  assert.deepEqual(Object.keys(service.runtime.platforms).sort(), [
    "darwin-arm64",
    "linux-arm64",
    "linux-x64",
    "win32-arm64",
    "win32-x64",
  ]);
  for (const [platform, definition] of Object.entries(service.runtime.platforms)) {
    assert.equal(definition.artifacts.length, 2, platform);
    assert.equal(new Set(definition.artifacts.map((artifact) => artifact.destination)).size, 2, platform);
    assert.equal(runtimeLock.platforms[platform].length, 2, platform);
    for (const [index, artifact] of definition.artifacts.entries()) {
      assert.equal("url" in artifact, false, platform);
      assert.match(artifact.sha256, /^[a-f0-9]{64}$/u, platform);
      assert.ok(["zip", "tar.gz"].includes(artifact.archive), platform);
      const source = runtimeLock.platforms[platform][index];
      assert.equal(source.destination, artifact.destination, platform);
      assert.equal(source.sha256, artifact.sha256, platform);
      assert.match(source.url, /^https:\/\/github\.com\/router-for-me\//u, platform);
      assert.doesNotMatch(source.url, /latest|no-plugin/u, platform);
    }
  }
  assert.deepEqual(service.credentials.map((item) => item.id).sort(), ["api-key", "management-key"]);
  assert.equal(service.health.path, "/v1/models");
  assert.equal(service.health.credentialId, "api-key");

  const template = readFileSync(packageFile(directory, "assets/config.yaml.tpl"), "utf8");
  if (builtThisRun("cli-proxy-api")) {
    assert.equal(readFileSync(packageFile(directory, service.templates[0].source), "utf8"), template);
    const federation = readJson(packageFile(directory, plugin.entry));
    assert.equal(federation.name, plugin.moduleFederation.remoteName);
    assert.deepEqual(plugin.styles, ["dist/style.css"]);
    packageFile(directory, "dist/style.css");
    const productionModules = federation.metaData.remoteEntry.path
      ? [packageFile(directory, `${federation.metaData.remoteEntry.path}/${federation.metaData.remoteEntry.name}`)]
      : [];
    for (const asset of federation.exposes.flatMap((entry) => entry.assets.js.sync)) {
      productionModules.push(packageFile(directory, `dist/${asset}`));
    }
    const productionCode = productionModules.map((path) => readFileSync(path, "utf8")).join("\n");
    assert.doesNotMatch(productionCode, /["']\/assets\/(?:gemini-cli|codex|claude|antigravity|kimi|xai)-/u);
    // plugin-vite 0.2.0 起小体积资源在生产构建内联成 data URL，六个 provider 图标因此不再
    // 落成独立 .svg 文件。这条断言要保的是「图标不经过任何 URL 解析、不会落到宿主 origin」，
    // 内联比原先的 new URL(..., import.meta.url) 更彻底地满足它。
    const inlinedProviderIcons = Array.from(
      productionCode.matchAll(/data:image\/svg\+xml,%3csvg[^"`]*?viewBox='0%200%2024%2024'/gu),
      (match) => match[0],
    );
    assert.ok(inlinedProviderIcons.length >= 6, `expected the provider icons to be inlined, got ${inlinedProviderIcons.length}`);
    const iconProvenance = readJson(packageFile(directory, "dist/assets/providers/lobe-icons.json"));
    assert.equal(iconProvenance.package, "@lobehub/icons-static-svg");
    assert.equal(iconProvenance.version, "1.94.0");
    assert.equal(Object.keys(iconProvenance.icons).length, 6);
    assert.match(readFileSync(packageFile(directory, "dist/assets/providers/LOBE-ICONS-LICENSE"), "utf8"), /MIT License/u);
    for (const detail of ["detail.json", "detail.zh.json"]) {
      assert.deepEqual(readJson(packageFile(directory, `dist/assets/${detail}`)), readJson(packageFile(directory, detail)));
    }
  }
  assert.match(template, /host: "127\.0\.0\.1"/u);
  assert.match(template, /allow-remote: false/u);
  assert.match(template, /disable-control-panel: true/u);
  assert.match(template, /passthrough-headers: true/u);
  assert.match(template, /request-retry: 0/u);
  assert.match(template, /max-retry-credentials: 1/u);
  assert.match(template, /max-retry-interval: 0/u);
  assert.match(template, /routing:[\s\S]*session-affinity: true/u);
  assert.match(template, /routing:[\s\S]*session-affinity-ttl: "1h"/u);
  assert.match(template, /^config-version: 8/mu);
  assert.match(template, /routing:[\s\S]*session-affinity-subagents: true/u);
  assert.match(template, /oauth:[\s\S]*antigravity-credits: false/u);
  assert.doesNotMatch(template, /quota-exceeded|remote-management/u);
  assert.match(template, /plugins:[\s\S]*gemini-cli:/u);
  assert.doesNotMatch(template, /0\.0\.0\.0/u);

  const providerContract = readFileSync(packageFile(directory, "src/provider-contract.ts"), "utf8");
  for (const provider of ["gemini-cli", "codex", "claude", "antigravity", "kimi", "xai", "meta", "devin", "kimi-ai"]) {
    assert.ok(providerContract.includes(`/v8/management/oauth/auth-url?provider=${provider}`));
  }

  const integration = ["src/index.tsx", "src/features/service/components/proxy-setup-slot.tsx", "src/features/console/hooks/use-proxy-console.ts", "src/features/console/components/proxy-workspace-view.tsx", "src/model-selection.ts", "src/provider-pools.ts", "src/media-provider.ts", "src/quota-probe.ts", "src/proxy-client.ts", "src/runtime-provisioner.ts"].map((path) => readFileSync(packageFile(directory, path), "utf8")).join("\n");
  assert.match(integration, /\/v8\/management\/oauth\/status/u);
  assert.match(integration, /\/v8\/management\/oauth\/session/u);
  assert.match(integration, /\/v8\/management\/credentials/u);
  assert.match(integration, /google-generative-ai/u);
  assert.match(integration, /anthropic-messages/u);
  assert.match(integration, /openai-responses/u);
  assert.match(integration, /openai-completions/u);
  assert.match(integration, /network\.request/u);
  assert.match(integration, /services\.install/u);
  // Models must carry the upstream context window; without it the host silently
  // falls back to 128k and 1M-token models are published eight times too small.
  assert.match(integration, /\/v8\/management\/routing\/model-definitions/u);
  assert.match(integration, /contextWindow/u);
  assert.match(integration, /registerWorkspaceView/u);
  // Quota is read through the gateway, which substitutes the token: the plugin
  // must never carry a provider credential itself.
  assert.match(integration, /\/v8\/management\/requests\/api-call/u);
  assert.match(integration, /\$TOKEN\$/u);
  // The published set is chosen by the user and must survive a restart, or the
  // service's own sync would put the unticked models back on the next start.
  assert.match(integration, /published-models/u);
  assert.match(integration, /modelRouteKey/u);
  assert.match(integration, /buildProviderPools/u);
  assert.match(integration, /\/v1\/images\/generations/u);
  assert.match(integration, /:generateContent/u);
  assert.match(integration, /readInput/u);

  if (builtThisRun("cli-proxy-api")) packageFile(directory, plugin.entry);
  packageFile(directory, "upstream.json");
  packageFile(directory, "LICENSE");
});

test("Notion uses the official hosted endpoint with user browser authorization only", () => {
  const ability = bySlug.get("notion");
  assert.equal(ability?.type, "mcp");
  assert.equal(ability.author, "Notion");
  const directory = packageFile(root, ability.source.path);
  const presentation = readJson(packageFile(directory, "ability.json"));
  assert.equal(presentation.icon, "https://www.notion.so/images/favicon.ico");

  const mcp = readJson(packageFile(directory, "mcp.json"));
  assert.deepEqual(mcp.server, {
    type: "http",
    url: "https://mcp.notion.com/mcp",
  });
  assert.deepEqual(mcp.parameters, []);
  assert.equal(mcp.browserAuth, true);
  assert.equal("runtime" in mcp, false);

  for (const detailPath of ["detail.json", "detail.zh.json"]) {
    const text = JSON.stringify(readJson(packageFile(directory, detailPath)));
    assert.match(text, /browser|浏览器/u);
    assert.match(text, /no developer token|无需开发者 Token/u);
    assert.match(text, /workspace|工作区/u);
  }
});

test("deed.page uses its hosted endpoint, a bundled icon and an optional secret owner token", () => {
  const ability = bySlug.get("deed-page");
  assert.equal(ability?.type, "mcp");
  assert.equal(ability.author, "Avatar 8 LLC / @f-o-x11");
  const directory = packageFile(root, ability.source.path);
  const presentation = readJson(packageFile(directory, "ability.json"));
  assert.equal(presentation.icon, "assets/icon.svg");
  const icon = readFileSync(packageFile(directory, presentation.icon), "utf8");
  assert.match(icon, /^<svg[\s>]/u);
  assert.doesNotMatch(icon, /<script|\bon\w+=|href=/iu);

  const mcp = readJson(packageFile(directory, "mcp.json"));
  assert.deepEqual(mcp.server, {
    type: "http",
    url: "https://deed.page/mcp",
  });
  assert.equal(mcp.parameters.length, 1);
  const [token] = mcp.parameters;
  assert.equal(token.key, "Authorization");
  assert.equal(token.required, false);
  assert.equal(token.secret, true);
  assert.equal(token.valueTemplate, "Bearer {value}");
  assert.equal(mcp.browserAuth, false);
  assert.equal("runtime" in mcp, false);
  assert.equal("autoApprove" in mcp.server, false);

  for (const path of ["README.md", "README.zh.md"]) {
    const text = readFileSync(packageFile(directory, path), "utf8");
    assert.doesNotMatch(text, /permanent|长期保留|永久/u, path);
    assert.match(text, /no scheduled expiry|没有预定到期时间/u, path);
  }

  for (const path of ["detail.json", "detail.zh.json"]) {
    const { blocks } = readJson(packageFile(directory, path));
    const text = JSON.stringify(blocks);
    assert.match(text, /public|公开/u);
    assert.match(text, /payment|付款/u);
    assert.match(text, /confirm|确认/u);
    const showcase = blocks.find((block) => block.type === "showcase");
    assert.match(showcase.showcase.assistant_reply, /private|私密/u);
    assert.match(showcase.showcase.assistant_reply, /owner token|所有者令牌/u);
    assert.match(text, /connection settings|连接设置/u);
  }
});

test("Cloudflare is one listed bundle with five independently installable members", () => {
  const bundle = bySlug.get("cloudflare-developer-platform");
  assert.equal(bundle?.type, "bundle");
  assert.deepEqual(bundle.config.members, [
    { type: "skill", slug: "cloudflare", source: { path: "abilities/skills/cloudflare" } },
    { type: "skill", slug: "wrangler", source: { path: "abilities/skills/wrangler" } },
    { type: "skill", slug: "workers-best-practices", source: { path: "abilities/skills/workers-best-practices" } },
    { type: "mcp", slug: "cloudflare-docs", source: { path: "abilities/mcp/cloudflare-docs" } },
    { type: "mcp", slug: "cloudflare-api", source: { path: "abilities/mcp/cloudflare-api" } },
  ]);

  const listed = new Set(catalog.abilities.map((ability) => ability.slug));
  assert.equal(listed.has(bundle.slug), true);
  const memberVersions = new Map([
    ["cloudflare", "1.0.0"],
    ["wrangler", "1.0.0"],
    ["workers-best-practices", "1.0.0"],
    ["cloudflare-docs", "1.0.1"],
    ["cloudflare-api", "1.0.1"],
  ]);
  for (const member of bundle.config.members) {
    assert.equal(listed.has(member.slug), false, member.slug);
    const ability = bySlug.get(member.slug);
    assert.equal(ability.version, memberVersions.get(member.slug));
    assert.equal(ability.configVersion, 1);
    assert.deepEqual(ability.categoryI18n, { zh: "开发与数据", en: "Developer & Data" });
  }
});

test("Cloudflare skills retain pinned official sources, licenses and the project-local Wrangler contract", () => {
  const revision = "f96bff754e428838818017f75817f0f9428acd48";
  const licenseSha256 = "58d1e17ffe5109a7ae296caafcadfdbe6a7d176f0bc4ab01e12a689b0499d8bd";
  const sourcePaths = new Map([
    ["cloudflare", "skills/cloudflare"],
    ["wrangler", "skills/wrangler"],
    ["workers-best-practices", "skills/workers-best-practices"],
  ]);
  const officialLogo = readFileSync(packageFile(root, "abilities/bundles/cloudflare-developer-platform/assets/icon.svg"));

  for (const [slug, sourcePath] of sourcePaths) {
    const ability = bySlug.get(slug);
    const directory = packageFile(root, ability.source.path);
    const provenance = readJson(packageFile(directory, "upstream.json"));
    assert.equal(provenance.repository, "https://github.com/cloudflare/skills");
    assert.equal(provenance.revision, revision);
    assert.equal(provenance.sourcePath, sourcePath);
    assert.equal(provenance.license, "Apache-2.0");
    assert.equal(provenance.licenseSha256, licenseSha256);
    const license = readFileSync(packageFile(directory, "LICENSE"), "utf8").replace(/\r\n/gu, "\n");
    assert.equal(createHash("sha256").update(license).digest("hex"), licenseSha256);
    assert.deepEqual(readFileSync(packageFile(directory, "assets/icon.svg")), officialLogo);
  }

  const wrangler = readFileSync(packageFile(root, "abilities/skills/wrangler/SKILL.md"), "utf8");
  assert.match(wrangler, /npm install -D wrangler@latest/u);
  assert.doesNotMatch(wrangler, /npm install -g/u);
});

test("Cloudflare hosted MCP connections separate public documentation from browser-authorized account access", () => {
  const docsDirectory = packageFile(root, bySlug.get("cloudflare-docs").source.path);
  const docs = readJson(packageFile(docsDirectory, "mcp.json"));
  assert.deepEqual(docs.server, {
    type: "http",
    url: "https://docs.mcp.cloudflare.com/mcp",
  });
  assert.deepEqual(docs.parameters, []);
  assert.equal(docs.browserAuth, false);
  assert.equal("runtime" in docs, false);

  const apiDirectory = packageFile(root, bySlug.get("cloudflare-api").source.path);
  const api = readJson(packageFile(apiDirectory, "mcp.json"));
  assert.deepEqual(api.server, {
    type: "http",
    url: "https://mcp.cloudflare.com/mcp",
  });
  assert.deepEqual(api.parameters, []);
  assert.equal(api.browserAuth, true);
  assert.equal("runtime" in api, false);
  assert.equal("autoApprove" in api, false);
  assert.equal("headers" in api.server, false);

  for (const path of ["detail.json", "detail.zh.json"]) {
    const docsText = JSON.stringify(readJson(packageFile(docsDirectory, path)));
    assert.match(docsText, /public|公开/u);
    assert.match(docsText, /does not grant access|不会获得.*账号/u);

    const apiText = JSON.stringify(readJson(packageFile(apiDirectory, path)));
    assert.match(apiText, /browser|浏览器/u);
    assert.match(apiText, /least-privilege|最小权限/u);
    assert.match(apiText, /charges|费用/u);
  }
});

for (const slug of [
  "cloudflare-developer-platform",
  "cloudflare",
  "wrangler",
  "workers-best-practices",
  "cloudflare-docs",
  "cloudflare-api",
]) {
  test(`${slug}: Cloudflare details provide a short Youth journey in both languages`, () => {
    const ability = bySlug.get(slug);
    const directory = packageFile(root, ability.source.path);
    const presentation = readJson(packageFile(directory, "ability.json"));
    const detail = presentation.detail;
    for (const source of [detail, detail.i18n.zh]) {
      assert.equal(source.format ?? detail.format, "blocks");
      assert.equal(source.fallback, undefined);
      const { blocks } = readJson(packageFile(directory, source.path));
      assert.ok(blocks.some((block) => block.type === "hero"));
      assert.ok(blocks.some((block) => block.type === "showcase"));
      const steps = blocks.find((block) => block.type === "steps");
      assert.ok(steps?.items.length > 0 && steps.items.length <= 3);
      assert.match(JSON.stringify(blocks), /Youth/u);
    }
  });
}

test("Zhihu research combines its guide with a pinned, credential-parameterized search server", () => {
  const bundle = bySlug.get("zhihu-research");
  assert.equal(bundle?.type, "bundle");
  assert.deepEqual(bundle.config.members, [
    { type: "skill", slug: "zhihu-search", source: { path: "abilities/skills/zhihu-search" } },
    { type: "mcp", slug: "zhihu-search-mcp", source: { path: "abilities/mcp/zhihu-search-mcp" } },
  ]);
  const ability = bySlug.get("zhihu-search-mcp");
  const mcp = readJson(packageFile(root, `${ability.source.path}/mcp.json`));
  assert.deepEqual(mcp.server, {
    type: "stdio",
    command: "uvx",
    args: ["--from", "zhihu-search==2.0.0", "zhihu-search", "serve", "--tools", "compact"],
  });
  assert.deepEqual(mcp.parameters, [{
    key: "ZHIHU_ACCESS_SECRET",
    label: "Zhihu Access Secret",
    required: true,
    secret: true,
    helpUrl: "https://developer.zhihu.com/",
  }]);
  assert.equal(mcp.browserAuth, false);
  assert.equal("runtime" in mcp, false);
});

test("Xiaohongshu plugin owns its managed service, account UI and service-backed MCP", () => {
  const ability = bySlug.get("xiaohongshu");
  assert.ok(ability);
  assert.equal(ability.type, "plugin");
  assert.equal(ability.configVersion, 1);
  const plugin = readJson(packageFile(root, `${ability.source.path}/plugin.json`));
  assert.equal(plugin.id, "xiaohongshu");
  assert.equal(plugin.providers.services[0].runtime.kind, "host-node");
  assert.equal(plugin.providers.services[0].runtime.entry, "service/dist/main.js");
  assert.deepEqual(plugin.providers.services[0].process, {
    args: [],
    env: {
      VETTA_SERVICE_PORT: "${VETTA_SERVICE_PORT}",
      VETTA_SERVICE_DATA_DIR: "${VETTA_SERVICE_DATA_DIR}",
      XHS_HEADLESS: "false",
    },
  });
  assert.ok(existsSync(packageFile(root, `${ability.source.path}/service/src/main.ts`)));
  assert.deepEqual(plugin.agent.mcpServers.xiaohongshu, {
    type: "service",
    serviceId: "xhs",
    path: "/mcp",
    displayName: "Xiaohongshu tools",
    description: "Use a selected Xiaohongshu account for search, note and interaction operations; omit account_id to use the active account.",
  });
  const qrSource = readFileSync(packageFile(root, `${ability.source.path}/src/features/account-connection/services/qr-code.ts`), "utf8");
  assert.match(qrSource, /from "qrcode"/);
  assert.doesNotMatch(qrSource, /createQrCode/);
});

test("Billion Context runs a pinned, self-contained proxy and credits its author on every user-facing surface", () => {
  const ability = bySlug.get("vetta-billion-context");
  assert.equal(ability?.type, "plugin");
  assert.equal(ability.minAppVersion, "0.6.38");
  assert.deepEqual(ability.categoryI18n, { zh: "AI 与模型", en: "AI & Models" });
  assert.ok(ability.detail.i18n.zh.name.trim() && ability.detail.i18n.zh.description.trim());
  const directory = packageFile(root, ability.source.path);
  const plugin = readJson(packageFile(directory, "plugin.json"));
  assert.equal(plugin.id, "vetta-billion-context");
  assert.equal(plugin.version, ability.version);
  assert.equal(ability.version, "0.2.10");
  for (const file of ["package.json", "ability.json"]) assert.equal(readJson(packageFile(directory, file)).version, ability.version, file);
  assert.equal(readJson(packageFile(directory, "package-lock.json")).packages[""].version, ability.version);
  assert.equal(plugin.pluginApiVersion, "^2.19.0");
  // Routes providers the user already configured; no provider of its own, no API keys in plugin hands.
  assert.deepEqual([...plugin.permissions].sort(), [
    "models.gateway", "shell.openExternal", "storage.read", "storage.write", "ui.slot.ability-detail", "ui.slot.turn-card", "ui.slot.workspace-view"
  ]);
  assert.equal("network" in plugin, false);
  assert.equal("agent" in plugin, false);
  const [service] = plugin.providers.services;
  assert.equal(service.runtime.kind, "host-node");
  assert.equal(service.runtime.entry, "service/node_modules/billion-context/dist/index.js");
  assert.deepEqual(service.process.args.slice(-1), ["--no-auto-update"]);
  assert.equal(service.process.env.XDG_CONFIG_HOME, "${VETTA_SERVICE_DATA_DIR}/config");
  const archive = readFileSync(packageFile(directory, "service/billion-context-service.zip"));
  const digest = createHash("sha256").update(archive).digest("hex");
  for (const [platform, definition] of Object.entries(service.runtime.platforms)) {
    assert.deepEqual(definition.artifacts, [{ sha256: digest, archive: "zip", destination: "service" }], platform);
  }
  const lock = readJson(packageFile(directory, "service/package-lock.json"));
  assert.equal(lock.packages["node_modules/billion-context"].version, "0.1.219");
  for (const file of ["README.md", "detail.json", "detail.zh.json", "LICENSE"]) {
    assert.match(readFileSync(packageFile(directory, file), "utf8"), /https:\/\/github\.com\/ranxianglei\/billion-context/u, file);
  }
  const constants = readFileSync(packageFile(directory, "src/constants.ts"), "utf8");
  assert.match(constants, /https:\/\/github\.com\/ranxianglei\/billion-context"/u);
  assert.match(constants, /https:\/\/github\.com\/ranxianglei\/acp-kernel"/u);
});
test("only the Zhihu bundle is independently listed; both members retain bilingual metadata and stable identities", () => {
  const listed = new Set(catalog.abilities.map((ability) => ability.slug));
  assert.equal(listed.has("zhihu-research"), true);
  for (const slug of ["zhihu-search", "zhihu-search-mcp"]) {
    assert.equal(listed.has(slug), false);
    const member = bySlug.get(slug);
    assert.equal(member.version, "2.0.1");
    assert.equal(member.configVersion, 1);
    assert.ok(member.name.trim());
    assert.ok(member.detail.i18n.zh.name.trim());
    assert.deepEqual(member.categoryI18n, { zh: "网络与社交", en: "Web & Social" });
  }
});

test("Zhihu guide pins CLI fallback, references local setup and preserves upstream provenance", () => {
  const ability = bySlug.get("zhihu-search");
  assert.equal(ability?.type, "skill");
  const directory = packageFile(root, ability.source.path);
  const skill = readFileSync(packageFile(directory, "SKILL.md"), "utf8");
  assert.match(skill, /zhihu-search-mcp/u);
  assert.match(skill, /uvx --from zhihu-search==2\.0\.0 zhihu-search search/u);
  assert.doesNotMatch(skill, /uvx (?!--from zhihu-search==2\.0\.0 zhihu-search)/u);
  assert.match(skill, /Never read Youth.*credentials/u);
  const setup = readFileSync(packageFile(directory, "references/setup.md"), "utf8");
  assert.doesNotMatch(setup, /npx |install-skill|codex mcp|dsh plugin/u);
  assert.match(setup, /not shared with.*CLI/u);
  const license = readFileSync(packageFile(directory, "LICENSE"), "utf8");
  assert.match(license, /Star And Thank Author License/u);
  assert.match(license, /Copyright © 2026 Klarkxy/u);
  const provenance = readJson(packageFile(directory, "upstream.json"));
  assert.equal(provenance.repository, "https://github.com/klarkxy/zhihu-search");
  assert.match(provenance.revision, /^[a-f0-9]{40}$/u);
  for (const path of Object.keys(provenance.files)) packageFile(directory, path);
  assert.ok(dirname(directory).endsWith("skills"));
});

for (const slug of ["zhihu-research", "zhihu-search", "zhihu-search-mcp"]) {
  test(`${slug}: Youth product details separate the user journey from integration instructions in both languages`, () => {
    const ability = bySlug.get(slug);
    const directory = packageFile(root, ability.source.path);
    const presentation = readJson(packageFile(directory, "ability.json"));
    const detail = presentation.detail;
    for (const source of [detail, detail.i18n.zh]) {
      assert.equal(source.format ?? detail.format, "blocks");
      assert.doesNotMatch(source.path, /README/iu);
      assert.equal(source.fallback, undefined, "Do not silently fall back to the technical README");
      const { blocks } = readJson(packageFile(directory, source.path));
      assert.ok(blocks.some((block) => block.type === "hero"));
      assert.ok(blocks.some((block) => block.type === "showcase"));
      const steps = blocks.find((block) => block.type === "steps");
      assert.ok(steps?.items.length > 0 && steps.items.length <= 3);
      const text = JSON.stringify(blocks);
      assert.match(text, /Youth/u);
      assert.doesNotMatch(text, /uvx|--from|stdio|ZHIHU_ACCESS_SECRET|PyPI|SHA-256|configVersion/u);
      const links = blocks.filter((block) => block.type === "links").flatMap((block) => block.items);
      assert.ok(links.some((link) => link.href.includes("youth-official-marketplace") && link.href.includes("README")));
      if (slug !== "zhihu-search") {
        assert.match(text, /\buv\b/u, "Do not hide the current runtime prerequisite");
        assert.match(text, /Access Secret/u, "Name the credential the installation dialog asks for");
        assert.ok(links.some((link) => link.href === "https://developer.zhihu.com/"));
        assert.ok(links.some((link) => link.href === "https://docs.astral.sh/uv/getting-started/installation/"));
      }
    }
  });
}

test("REA refuses to repackage upstream and keeps the conversation as its only surface", () => {
  const ability = bySlug.get("rea");
  assert.equal(ability?.type, "plugin");
  const directory = packageFile(root, ability.source.path);
  const plugin = readJson(packageFile(directory, "plugin.json"));
  const presentation = readJson(packageFile(directory, "ability.json"));

  // Upstream stays upstream: the server is launched from npm, never vendored.
  const server = plugin.agent?.mcpServers?.rea;
  assert.ok(server, "the bundled REA MCP server is what makes the plugin useful");
  assert.equal(server.command, "npx");
  assert.deepEqual(server.args, ["-y", "rea-agents@latest", "mcp"]);
  assert.equal(server.type, "stdio");

  // The differentiator is the case: tools to write it, hooks to fill it, a report
  // to take away. No page competes with the agent that already owns that flow.
  for (const permission of [
    "agent.tools.register",
    "agent.toolHandler.execute",
    "agent.hooks.register",
    "agent.hookHandler.execute",
  ]) {
    assert.ok(plugin.permissions.includes(permission), permission);
  }
  // The conversation is the interface. No page of its own: no workspace view, no
  // detail slot, no URL opening, no filesystem writes — the agent does those.
  for (const absent of ["ui.slot.workspace-view", "ui.slot.ability-detail", "shell.openExternal", "fs.write"]) {
    assert.equal(plugin.permissions.includes(absent), false, absent);
  }
  assert.equal(existsSync(resolve(directory, "src/features/case-board")), false);
  assert.equal(existsSync(resolve(directory, "src/features/readiness")), false);
  assert.equal(existsSync(resolve(directory, "src/shared")), false);
  assert.deepEqual(plugin.agent.skillPaths, ["agent/skills/rea-investigation"]);
  const skillPresentation = plugin.agent.skillPresentation;
  assert.equal(skillPresentation.skills["rea-investigation"].displayName, "%skill.investigation.name%");
  assert.equal(readJson(packageFile(directory, "locales/zh.json"))["skill.investigation.name"], "REA");
  packageFile(directory, "agent/skills/rea-investigation/SKILL.md");
  assert.equal(plugin.agent.agents?.[0]?.id, "rea-investigator");
  assert.equal(plugin.agent.agents[0].abilities, "own");
  packageFile(directory, plugin.agent.agents[0].avatar);
  packageFile(directory, plugin.agent.agents[0].systemPromptPath);

  // Only local probes: a reverse-engineering plugin must not ask for a shell.
  assert.deepEqual([...plugin.commands].sort(), ["java", "node", "npm", "rea"]);
  assert.equal("network" in plugin, false);
  for (const tool of ["case-open", "case-record", "case-status", "case-report"]) {
    packageFile(directory, `src/tools/${tool}.ts`);
  }

  // File-tree intake must cover bundle directories, or `.app` never matches.
  const intake = readFileSync(
    packageFile(directory, "src/features/target-intake/services/investigate-command.ts"),
    "utf8",
  );
  assert.match(intake, /resourceType: "file"/u);
  assert.match(intake, /resourceType: "directory"/u);
  assert.match(intake, /DIRECTORY_TARGET_EXTENSIONS = \[[\s\S]*?"app"/u);
  // Over-broad suffixes would put the entry on unrelated files.
  assert.doesNotMatch(intake, /"zip"|"dat"|"db"/u);

  // Card and plugin identity share the REA artwork, and nothing else declares an
  // icon: with no navigation entry there is no second glyph to keep in sync.
  assert.equal(presentation.icon, "assets/icon.png");
  assert.equal(plugin.icon, "assets/icon.png");
  const icon = readFileSync(packageFile(directory, plugin.icon));
  assert.equal(icon.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  const entry = readFileSync(packageFile(directory, "src/index.ts"), "utf8");
  assert.doesNotMatch(entry, /registerWorkspaceView|registerAbilityDetailSlot|style\.css/u);
  // No components, no stylesheet, no Tailwind: nothing to render means nothing to ship.
  assert.equal(existsSync(resolve(directory, "src/style.css")), false);
  assert.equal("styles" in plugin, false);

  for (const [path, markers] of [
    ["detail.json", [/REA/u, /evidence/u, /authoris|authoriz/u]],
    ["detail.zh.json", [/REA/u, /证据/u, /授权/u]],
  ]) {
    const text = JSON.stringify(readJson(packageFile(directory, path)));
    for (const marker of markers) assert.match(text, marker, `${path} ${marker}`);
    assert.doesNotMatch(text, /README/iu);
  }
});

// Hongguo Player needs plugin API 2.11 (`ctx.env`, `ctx.processes`), which has no
// npm release yet; the fork cannot publish under the upstream @vetta-org scope, so
// the tarballs stay in-repo. Pin them to the locked bytes so a silent swap fails CI.
test("Hongguo Player pins its unpublished SDK tarballs to the locked bytes", () => {
  const directory = resolve(root, bySlug.get("hongguo-player").source.path);
  const manifest = readJson(packageFile(directory, "package.json"));
  const lock = readJson(packageFile(directory, "package-lock.json"));
  const vendored = [
    {
      name: "@vetta-org/plugin-sdk",
      version: "0.4.0",
      file: "vetta-org-plugin-sdk-0.4.0.tgz",
      declaredAt: manifest.devDependencies["@vetta-org/plugin-sdk"],
    },
    {
      name: "@vetta-org/capability-sdk",
      version: "0.2.0",
      file: "vetta-org-capability-sdk-0.2.0.tgz",
      declaredAt: manifest.overrides["@vetta-org/capability-sdk"],
    },
  ];
  for (const { name, version, file, declaredAt } of vendored) {
    if (!String(declaredAt).startsWith("file:")) {
      // Registry migration is done per package: the unused tarball must go too.
      assert.match(declaredAt, /^\^\d+\.\d+\.\d+$/u, `${name} must be a registry range once published`);
      assert.equal(existsSync(resolve(directory, "vendor", file)), false, `remove unused vendor/${file}`);
      continue;
    }
    assert.equal(declaredAt, `file:./vendor/${file}`, name);
    const locked = lock.packages[`node_modules/${name}`];
    assert.equal(locked.version, version, name);
    assert.equal(locked.resolved, `file:vendor/${file}`, name);
    const digest = createHash("sha512").update(readFileSync(packageFile(directory, `vendor/${file}`))).digest("base64");
    assert.equal(locked.integrity, `sha512-${digest}`, `${name} tarball changed without a lockfile update`);
  }
  if (String(manifest.devDependencies["@vetta-org/plugin-sdk"]).startsWith("file:")) {
    // plugin-vite still peers on the SDK the plugin compiles against.
    assert.equal(manifest.overrides["@vetta-org/plugin-vite"]["@vetta-org/plugin-sdk"], "$@vetta-org/plugin-sdk");
  }
});

test("display content carries no Vetta brand remnants in any language", () => {
  const collectStrings = (value, out = []) => {
    if (typeof value === "string") out.push(value);
    else if (Array.isArray(value)) for (const item of value) collectStrings(item, out);
    else if (value && typeof value === "object") for (const item of Object.values(value)) collectStrings(item, out);
    return out;
  };
  const documentationFiles = (directory) => {
    const files = [];
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        // Vendored packages and build output are third-party or generated artifacts.
        if (["node_modules", "dist", "release", "vendor"].includes(entry.name)) continue;
        files.push(...documentationFiles(resolve(directory, entry.name)));
      } else if (entry.name.endsWith(".md")) {
        files.push(resolve(directory, entry.name));
      }
    }
    return files;
  };
  const displayFiles = new Set([resolve(root, ".vetta/marketplace.source.json")]);
  const addDetail = (directory) => {
    const descriptor = readJson(resolve(directory, "ability.json"));
    displayFiles.add(resolve(directory, "ability.json"));
    if (descriptor.detail?.path) displayFiles.add(resolve(directory, descriptor.detail.path));
    for (const locale of Object.values(descriptor.detail?.i18n ?? {})) {
      if (locale.path) displayFiles.add(resolve(directory, locale.path));
    }
    // The installed manifest and the ability's own docs are user-facing too: a new
    // upstream plugin must be rebranded before it ships, not only its detail pages.
    const manifest = resolve(directory, "plugin.json");
    if (existsSync(manifest)) displayFiles.add(manifest);
    for (const file of documentationFiles(directory)) displayFiles.add(file);
  };
  for (const ability of catalog.abilities) {
    const directory = resolve(root, ability.source.path);
    addDetail(directory);
    if (ability.type === "plugin") {
      const locales = resolve(directory, "locales");
      if (existsSync(locales)) {
        for (const name of readdirSync(locales)) displayFiles.add(resolve(locales, name));
      }
    }
    if (ability.type === "skill") {
      displayFiles.add(resolve(directory, "SKILL.md"));
    }
    for (const member of ability.config?.members ?? []) {
      if (member.source) addDetail(resolve(root, member.source.path));
    }
  }
  const offenders = [];
  for (const file of displayFiles) {
    const raw = readFileSync(file, "utf8");
    const texts = /\.json$/.test(file) ? collectStrings(JSON.parse(raw)) : [raw];
    for (const text of texts) {
      if (/\bVetta\b/.test(text) || /VETTA(?!_)/.test(text)) {
        offenders.push(`${relative(root, file).split(sep).join("/")}: ${text.slice(0, 80)}`);
      }
    }
  }
  assert.deepEqual(offenders, []);
});

test("declared icon files ship valid image signatures", () => {
  const signatures = { png: [0x89, 0x50, 0x4e, 0x47], ico: [0x00, 0x00, 0x01, 0x00], jpg: [0xff, 0xd8], gif: [0x47, 0x49, 0x46] };
  const entries = catalog.abilities.flatMap((ability) => [
    ability,
    ...(ability.type === "bundle" ? ability.config.members.filter((member) => member.source) : []),
  ]);
  const offenders = [];
  const seen = new Set();
  for (const entry of entries) {
    const directory = resolve(root, entry.source.path);
    const descriptor = readJson(resolve(directory, "ability.json"));
    const icon = descriptor.icon;
    if (!icon || icon.includes("://") || icon.startsWith("solar:") || icon.startsWith("data:")) continue;
    const file = resolve(directory, icon);
    if (seen.has(file)) continue;
    seen.add(file);
    if (!existsSync(file)) { offenders.push(`missing: ${icon} (${entry.slug})`); continue; }
    const bytes = readFileSync(file);
    const extension = icon.split(".").pop().toLowerCase();
    if (extension === "svg") {
      if (!bytes.toString("utf8", 0, 5).trimStart().startsWith("<")) offenders.push(`invalid svg signature: ${icon} (${entry.slug})`);
      continue;
    }
    const expected = signatures[extension];
    if (!expected) continue;
    if (!expected.every((byte, index) => bytes[index] === byte)) offenders.push(`corrupted image signature: ${icon} (${entry.slug})`);
  }
  assert.deepEqual(offenders, []);
});

// 发布门禁按 `v<version>` 查 GitHub Release，而 Youth 的发布 tag 是 `youth-v<version>`，
// 所以除已钉定的候选外，任何 minAppVersion 都会在 verify 阶段 404。这条回归把「索引里
// 每个 minAppVersion 都必须能解析到宿主」变成构建期失败，而不是等 CI 跑到 verify 才发现。
test("every listed minAppVersion resolves to a published Desktop or a pinned candidate", () => {
  const settings = readJson(resolve(root, ".vetta/publish.json"));
  const pinned = settings.candidateAppCommits ?? {};
  const versions = new Set();
  for (const ability of catalog.abilities) {
    if (ability.minAppVersion) versions.add(ability.minAppVersion);
    for (const member of ability.config?.members ?? []) {
      if (member.minAppVersion) versions.add(member.minAppVersion);
    }
  }
  const unresolved = [...versions].filter((version) => !(version in pinned));
  assert.deepEqual(unresolved, [], `minAppVersion without a pinned candidate commit (release tag check would 404): ${unresolved.join(", ")}`);
  for (const [version, commit] of Object.entries(pinned)) {
    assert.match(commit, /^[a-f0-9]{40}$/u, `${version} candidate must be a full commit`);
  }
});

// 清单里声明的宿主能力必须真的在 minAppVersion 上存在，否则插件装上也用不了。
// `themes` / `backgrounds` / `ornaments` 与 `models.gateway` 都是较新的宿主能力，登记前
// 先确认对应版本已发布；未落地时把插件留在目录里但不登记索引（见 docs/upstream-merge.md）。
test("listed plugins only declare manifest features the host already ships", () => {
  // 能力的宿主落地版本：清单 themes/backgrounds/ornaments 与 models.gateway 随 0.6.38
  // 进入宿主；appIcons、后台任务、OAuth 连接、系统通知、项目与能力目录读取随 0.6.64
  // 进入宿主。市场允许领先于用户已安装的版本，但 minAppVersion 不得低于落地版本，
  // 否则登记出来的条目在宿主上会让清单校验直接拒绝。新增能力落地后在此更新。
  const APPEARANCE_FLOORS = { themes: "0.6.38", backgrounds: "0.6.38", ornaments: "0.6.38", appIcons: "0.6.64" };
  const GATEWAY_FLOOR = "0.6.38";
  const HOST_CAPABILITY_FLOOR = "0.6.64";
  const HOST_CAPABILITY_PERMISSIONS = ["schedule.register", "connections.manage", "notifications.system", "projects.read", "abilities.read"];
  const atLeast = (version, floor) => {
    const left = version.split(".").map(Number);
    const right = floor.split(".").map(Number);
    return (left[0] - right[0]) || (left[1] - right[1]) || (left[2] - right[2]) >= 0;
  };
  const GATEWAY_PERMISSION = "models.gateway";
  const offenders = [];
  for (const ability of catalog.abilities) {
    if (ability.type !== "plugin") continue;
    const manifest = readJson(packageFile(root, `${ability.source.path}/plugin.json`));
    for (const [field, floor] of Object.entries(APPEARANCE_FLOORS)) {
      if (manifest[field] && !atLeast(ability.minAppVersion, floor)) {
        offenders.push(`${ability.slug} declares ${field} below the host floor ${floor}: ${ability.minAppVersion}`);
      }
    }
    if ((manifest.permissions ?? []).includes(GATEWAY_PERMISSION) && !atLeast(ability.minAppVersion, GATEWAY_FLOOR)) {
      offenders.push(`${ability.slug} needs ${GATEWAY_PERMISSION} below the host floor ${GATEWAY_FLOOR}: ${ability.minAppVersion}`);
    }
    const gatedPermissions = (manifest.permissions ?? []).filter((permission) => HOST_CAPABILITY_PERMISSIONS.includes(permission));
    if (gatedPermissions.length > 0 && !atLeast(ability.minAppVersion, HOST_CAPABILITY_FLOOR)) {
      offenders.push(`${ability.slug} needs ${gatedPermissions.join("/")} below the host floor ${HOST_CAPABILITY_FLOOR}: ${ability.minAppVersion}`);
    }
  }
  assert.deepEqual(offenders, []);
});
