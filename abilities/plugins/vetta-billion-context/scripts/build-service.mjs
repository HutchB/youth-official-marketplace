#!/usr/bin/env node
// Packages the lockfile-pinned billion-context runtime into service/billion-context-service.zip
// and pins its SHA-256 in plugin.json. The marketplace pins every byte, so the archive is built
// from `npm ci` (never `npm install`), without lifecycle scripts or optional dependencies,
// and with fixed entry order, timestamps and modes.
//
//   node scripts/build-service.mjs           build the archive and update plugin.json
//   node scripts/build-service.mjs --check   rebuild in memory and fail if the committed archive differs
//
// The browser dashboard served by the vendor bundle gets a presentation-only
// stylesheet (service/web-ui-theme.css) and shell enhancement
// (service/web-ui-enhance.js) injected into the page it renders, and its conversation
// markers rewritten into Markdown callouts (scripts/acp-marker-format.mjs).
import AdmZip from "adm-zip";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { patchAcpMarkerFormat } from "./acp-marker-format.mjs";

const pluginRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const serviceRoot = join(pluginRoot, "service");
const archivePath = join(serviceRoot, "billion-context-service.zip");
const manifestPath = join(pluginRoot, "plugin.json");
const webThemePath = join(serviceRoot, "web-ui-theme.css");
const webEnhancePath = join(serviceRoot, "web-ui-enhance.js");
const SKIPPED_NAMES = new Set([".bin", ".package-lock.json", ".cache"]);
const FILE_MODE = 0o644; // adm-zip takes permission bits and adds the regular-file type itself

function installDependencies() {
  const args = ["ci", "--ignore-scripts", "--omit=optional", "--no-audit", "--no-fund"];
  if (process.platform === "win32") {
    const npmCli = join(dirname(process.execPath), "node_modules/npm/bin/npm-cli.js");
    execFileSync(process.execPath, [npmCli, ...args], { cwd: serviceRoot, stdio: "inherit" });
  } else {
    execFileSync("npm", args, { cwd: serviceRoot, stdio: "inherit" });
  }
}

function* walk(directory, prefix) {
  for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (SKIPPED_NAMES.has(entry.name)) continue;
    const path = join(directory, entry.name);
    if (lstatSync(path).isSymbolicLink()) throw new Error(`Symlink in service dependencies: ${path}`);
    const name = posix.join(prefix, entry.name);
    if (entry.isDirectory()) yield* walk(path, name);
    else yield { name, path };
  }
}

const WEB_STYLE_MARKER = "<style>${WEB_STYLES}</style>";
const WEB_CLIENT_MARKER = "<script>${WEB_CLIENT}</script>";

function injectWebTheme(entries) {
  // Normalize line endings so the archive built on Windows matches the LF checkout
  // used by Linux CI and by the package contract test.
  const css = readFileSync(webThemePath, "utf8").replace(/\r\n/g, "\n");
  if (css.includes("`") || css.includes("${")) {
    throw new Error("service/web-ui-theme.css must not contain backticks or ${ because it is spliced into a template literal");
  }
  let patched = 0;
  const next = entries.map((entry) => {
    if (!entry.name.startsWith("node_modules/billion-context/dist/chunks/") || !entry.name.endsWith(".js")) return entry;
    const source = entry.data.toString("utf8");
    const occurrences = source.split(WEB_STYLE_MARKER).length - 1;
    if (occurrences === 0) return entry;
    if (occurrences !== 1) throw new Error(`Expected one web style marker in ${entry.name}, found ${occurrences}`);
    patched += 1;
    const themePayload = `${WEB_STYLE_MARKER}<style data-bili-web-theme="true">${css}</style>`;
    return { ...entry, data: Buffer.from(source.replace(WEB_STYLE_MARKER, () => themePayload), "utf8") };
  });
  if (patched !== 1) throw new Error(`Expected to inject the web theme into one bundle chunk, patched ${patched}`);
  return next;
}

function injectWebEnhance(entries) {
  const js = readFileSync(webEnhancePath, "utf8").replace(/\r\n/g, "\n");
  if (js.includes("`") || js.includes("${") || js.includes("\\") || /<\/script/iu.test(js)) {
    throw new Error("service/web-ui-enhance.js must not contain backticks, ${, backslashes or </script because it is spliced into a template literal");
  }
  let patched = 0;
  const next = entries.map((entry) => {
    if (!entry.name.startsWith("node_modules/billion-context/dist/chunks/") || !entry.name.endsWith(".js")) return entry;
    const source = entry.data.toString("utf8");
    const occurrences = source.split(WEB_CLIENT_MARKER).length - 1;
    if (occurrences === 0) return entry;
    if (occurrences !== 1) throw new Error(`Expected one web client marker in ${entry.name}, found ${occurrences}`);
    patched += 1;
    const payload = `${WEB_CLIENT_MARKER}<script data-bili-web-enhance="true">${js}</script>`;
    return { ...entry, data: Buffer.from(source.replace(WEB_CLIENT_MARKER, () => payload), "utf8") };
  });
  if (patched !== 1) throw new Error(`Expected to inject the web enhancement into one bundle chunk, patched ${patched}`);
  return next;
}

function injectAcpMarkerFormat(entries) {
  let patched = 0;
  const next = entries.map((entry) => {
    if (!entry.name.startsWith("node_modules/billion-context/dist/chunks/") || !entry.name.endsWith(".js")) return entry;
    const source = entry.data.toString("utf8");
    if (!source.includes("function buildVisibilityMarker(toolName,result){")) return entry;
    patched += 1;
    return { ...entry, data: Buffer.from(patchAcpMarkerFormat(source), "utf8") };
  });
  if (patched !== 1) throw new Error(`Expected to patch ACP markers in one bundle chunk, patched ${patched}`);
  return next;
}

function collectEntries() {
  const license = join(serviceRoot, "node_modules/billion-context/LICENSE");
  const entries = [
    { name: "LICENSE-billion-context", data: readFileSync(license) },
    { name: "package.json", data: readFileSync(join(serviceRoot, "package.json")) },
    { name: "package-lock.json", data: readFileSync(join(serviceRoot, "package-lock.json")) },
    ...[...walk(join(serviceRoot, "node_modules"), "node_modules")].map(({ name, path }) => ({ name, data: readFileSync(path) }))
  ];
  return injectAcpMarkerFormat(injectWebEnhance(injectWebTheme(entries.sort((a, b) => (a.name < b.name ? -1 : 1)))));
}

function buildArchive(entries) {
  const zip = new AdmZip();
  const stamp = new Date(1980, 0, 1, 0, 0, 0); // local-time fields, so the DOS timestamp does not depend on the time zone
  for (const { name, data } of entries) {
    zip.addFile(name, data, "", FILE_MODE);
    zip.getEntry(name).header.time = stamp;
  }
  return zip.toBuffer();
}

function signature(buffer) {
  return new Map(new AdmZip(buffer).getEntries().map((entry) => [entry.entryName, entry.header.crc]));
}

function pinDigest(sha256) {
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  for (const service of manifest.providers.services) {
    for (const platform of Object.values(service.runtime.platforms)) {
      for (const artifact of platform.artifacts) artifact.sha256 = sha256;
    }
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
}

const check = process.argv.includes("--check");
installDependencies();
const entries = collectEntries();
const built = buildArchive(entries);
const sha256 = createHash("sha256").update(built).digest("hex");

if (check) {
  if (!existsSync(archivePath)) throw new Error("service/billion-context-service.zip is missing");
  const committed = readFileSync(archivePath);
  const expected = signature(built);
  const actual = signature(committed);
  const differing = [...new Set([...expected.keys(), ...actual.keys()])].filter((name) => expected.get(name) !== actual.get(name));
  if (differing.length > 0) throw new Error(`Committed archive differs from the lockfile install in ${differing.length} entries, e.g. ${differing.slice(0, 5).join(", ")}`);
  console.log(`Archive contents match the lockfile (${entries.length} files). Committed sha256 ${createHash("sha256").update(committed).digest("hex")}; fresh build ${sha256}.`);
} else {
  writeFileSync(archivePath, built);
  pinDigest(sha256);
  console.log(`Wrote ${archivePath}\n  files   ${entries.length}\n  bytes   ${built.length}\n  sha256  ${sha256}`);
}
