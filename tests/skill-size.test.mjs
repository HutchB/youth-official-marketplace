import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  assertSkillSizes,
  findSkillSizeViolations,
  isTopLevelSkillPath,
  MAX_SKILL_BYTES,
  readSkillSizeBaseline,
  skillByteLength,
} from "../scripts/skill-size.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));

test("repository top-level SKILL.md files respect the size limit and ratchet baseline", () => {
  const result = assertSkillSizes(root);
  assert.ok(result.checked > 100, `expected tracked top-level SKILL.md files, got ${result.checked}`);
});

test("only top-level entry SKILL.md files are subject to the size limit", () => {
  assert.equal(isTopLevelSkillPath("abilities/skills/xlsx/SKILL.md"), true);
  assert.equal(isTopLevelSkillPath("abilities/plugins/p/agent/skills/s/SKILL.md"), true);
  assert.equal(isTopLevelSkillPath("abilities/skills/xlsx/references/SKILL.md"), false);
  assert.equal(isTopLevelSkillPath("abilities/skills/xlsx/references/deep/a.md"), false);
  assert.equal(isTopLevelSkillPath("abilities/plugins/p/node_modules/dep/SKILL.md"), false);
  assert.equal(isTopLevelSkillPath("abilities/skills/xlsx/README.md"), false);
});

test("oversized entries not in the baseline are rejected and baseline growth is rejected", () => {
  const files = new Map([
    ["abilities/skills/new/SKILL.md", MAX_SKILL_BYTES],
    ["abilities/skills/big/SKILL.md", 20_000],
  ]);
  assert.deepEqual(findSkillSizeViolations(files, { "abilities/skills/big/SKILL.md": 20_000 }), []);

  files.set("abilities/skills/new/SKILL.md", MAX_SKILL_BYTES + 1);
  const problems = findSkillSizeViolations(files, { "abilities/skills/big/SKILL.md": 20_000 });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /abilities\/skills\/new\/SKILL\.md/);
  assert.match(problems[0], /references\/\*\.md/);

  const grown = new Map([["abilities/skills/big/SKILL.md", 20_001]]);
  const grownProblems = findSkillSizeViolations(grown, { "abilities/skills/big/SKILL.md": 20_000 });
  assert.equal(grownProblems.length, 1);
  assert.match(grownProblems[0], /grew past its baseline budget/);
});

test("shrinking a baselined file below the limit or deleting it requires removing its baseline entry", () => {
  const shrunk = findSkillSizeViolations(
    new Map([["abilities/skills/big/SKILL.md", MAX_SKILL_BYTES]]),
    { "abilities/skills/big/SKILL.md": 20_000 },
  );
  assert.equal(shrunk.length, 1);
  assert.match(shrunk[0], /remove its entry/);

  const removed = findSkillSizeViolations(new Map(), { "abilities/skills/big/SKILL.md": 20_000 });
  assert.equal(removed.length, 1);
  assert.match(removed[0], /missing/);
});

test("committed baseline only contains valid oversized top-level paths", () => {
  const baseline = readSkillSizeBaseline();
  assert.ok(Object.keys(baseline).length > 0);
  for (const [key, value] of Object.entries(baseline)) {
    assert.equal(isTopLevelSkillPath(key), true, key);
    assert.ok(value > MAX_SKILL_BYTES, `${key}: ${value}`);
  }
});

test("skillByteLength normalizes CRLF so Windows and Linux count the same bytes", () => {
  assert.equal(skillByteLength("中\r\nabc\r\n"), skillByteLength("中\nabc\n"));
  assert.equal(skillByteLength("中\nabc\n"), 8);
});

test("assertSkillSizes fails on oversized files on disk and passes once split down", () => {
  const dir = mkdtempSync(join(tmpdir(), "marketplace-skill-size-"));
  try {
    const skillPath = join(dir, "abilities", "skills", "demo", "SKILL.md");
    mkdirSync(join(dir, "abilities", "skills", "demo"), { recursive: true });
    writeFileSync(skillPath, "x".repeat(MAX_SKILL_BYTES + 10));
    const options = { listPaths: () => ["abilities/skills/demo/SKILL.md"], baselinePath: join(dir, "baseline.json") };
    writeFileSync(options.baselinePath, JSON.stringify({ maxSkillBytes: MAX_SKILL_BYTES, baseline: {} }));
    assert.throws(() => assertSkillSizes(dir, options), /exceeds the 16384-byte top-level SKILL\.md limit/u);

    writeFileSync(skillPath, "x".repeat(MAX_SKILL_BYTES - 10));
    assert.deepEqual(assertSkillSizes(dir, options), { checked: 1, baselined: 0 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
