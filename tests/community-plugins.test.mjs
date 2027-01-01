import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = fileURLToPath(new URL("../", import.meta.url));
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const catalog = readJson(resolve(root, ".vetta/marketplace.source.json"));
const record = readJson(resolve(root, "docs/community-plugins-import.json"));
const KNOWN_META_KEYS = new Set(["homepage", "repository", "docs", "license"]);

function compareVersion(left, right) {
  const a = left.split(".").map(Number);
  const b = right.split(".").map(Number);
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

test("community-imported plugins stay registered even when upstream official listings drop them", () => {
  const doc = readFileSync(resolve(root, "docs/community-plugins-import.md"), "utf8");
  assert.ok(doc.includes(record.sourcePlugins.commit), "import record commit missing from docs/community-plugins-import.md");
  assert.ok(doc.includes(record.sourceCommunity.commit), "community index commit missing from docs/community-plugins-import.md");
  for (const imported of record.plugins) {
    assert.ok(doc.includes(imported.slug), `docs/community-plugins-import.md misses ${imported.slug}`);
    const entry = catalog.abilities.find((ability) => ability.slug === imported.slug);
    assert.ok(entry, `community-imported plugin was dropped from the catalog: ${imported.slug}`);
    assert.equal(entry.type, "plugin", imported.slug);
    assert.equal(entry.author, "Youth", imported.slug);
    assert.equal(entry.minAppVersion, "0.6.68", imported.slug);
    assert.ok(
      compareVersion(entry.version, imported.upstreamVersion) >= 0,
      `${imported.slug} version ${entry.version} went below upstream ${imported.upstreamVersion}`,
    );
    assert.ok(existsSync(resolve(root, entry.source.path, "plugin.json")), `${imported.slug} source directory is missing`);
  }
  const pinned = readJson(resolve(root, ".vetta/publish.json")).candidateAppCommits;
  assert.equal(pinned["0.6.68"], "28255bc03a3b4210e4e3cc1dc00ca93c9370c5f8");
});

test("ability metadata uses known keys or a custom label so clients accept every catalog", () => {
  const offenders = [];
  for (const ability of catalog.abilities) {
    if (!ability.source) continue;
    const directory = resolve(root, ability.source.path);
    if (!existsSync(join(directory, "ability.json"))) continue;
    const presentation = readJson(join(directory, "ability.json"));
    for (const entry of presentation.detail?.meta ?? []) {
      if (entry.key && !KNOWN_META_KEYS.has(entry.key) && !entry.label) {
        offenders.push(`${ability.slug}: custom meta key "${entry.key}" without a label`);
      }
    }
  }
  assert.deepEqual(offenders, []);
});

test("imported community plugin sources carry no Vetta brand remnants", () => {
  const offenders = [];
  for (const imported of record.plugins) {
    const directory = resolve(root, "abilities/plugins", imported.slug);
    const visit = (current) => {
      for (const item of readdirSync(current, { withFileTypes: true })) {
        if (["node_modules", "dist", "release", ".git", "vendor"].includes(item.name)) continue;
        const target = join(current, item.name);
        if (item.isDirectory()) { visit(target); continue; }
        if (!/\.(md|json)$/u.test(item.name) || item.name === "package-lock.json") continue;
        const text = readFileSync(target, "utf8");
        if (/\bVetta\b/.test(text) || /VETTA(?!_)/.test(text) || /openvetta\/vetta-official-marketplace/iu.test(text)) {
          offenders.push(target.slice(root.length));
        }
      }
    };
    visit(directory);
  }
  assert.deepEqual(offenders, []);
});