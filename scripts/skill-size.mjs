import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 顶层 SKILL.md 每次 invoke_skill 都会整份注入上下文；长细节应放在 references/*.md
 * 并在 SKILL.md 里路由，避免每次触发都占用上万 token。
 *
 * 存量超限文件登记在 skill-size-baseline.json（上限 = 当前字节数，只减不增），
 * 不因为守卫上线就强迫修改已发布能力的分发内容；拆到 ≤16 KiB 后须移除 baseline 条目。
 */
export const MAX_SKILL_BYTES = 16 * 1024;
export const TARGET_SKILL_BYTES = 12 * 1024;
export const SKILL_SIZE_BASELINE_PATH = fileURLToPath(new URL('./skill-size-baseline.json', import.meta.url));

const IGNORED_SEGMENTS = new Set(['references', 'node_modules', '.git', '.marketplace-build', 'dist']);

export function isTopLevelSkillPath(path) {
  const normalized = path.replaceAll('\\', '/');
  if (!normalized.endsWith('/SKILL.md') && normalized !== 'SKILL.md') return false;
  return !normalized.split('/').slice(0, -1).some(segment => IGNORED_SEGMENTS.has(segment));
}

/** Count UTF-8 bytes after normalizing CRLF to LF so Windows autocrlf and Linux CI agree. */
export function skillByteLength(content) {
  return Buffer.byteLength(content.replaceAll('\r\n', '\n'), 'utf8');
}

export function listTrackedTopLevelSkillPaths(root) {
  const out = execFileSync('git', ['ls-files', '--cached', '-z', '--', '*SKILL.md'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return out
    .split('\0')
    .filter(Boolean)
    .filter(isTopLevelSkillPath)
    .filter(path => existsSync(join(root, path)))
    .sort();
}

export function readSkillSizeBaseline(path = SKILL_SIZE_BASELINE_PATH) {
  const parsed = JSON.parse(readFileSync(path, 'utf8'));
  if (!parsed || typeof parsed !== 'object' || !parsed.baseline || typeof parsed.baseline !== 'object' || Array.isArray(parsed.baseline)) {
    throw new Error(`Invalid skill-size baseline: ${path}`);
  }
  for (const [key, value] of Object.entries(parsed.baseline)) {
    if (!isTopLevelSkillPath(key) || !Number.isInteger(value) || value <= MAX_SKILL_BYTES) {
      throw new Error(`Invalid skill-size baseline entry for ${key}: ${value}; baseline only holds existing oversized entry SKILL.md files`);
    }
  }
  return parsed.baseline;
}

/** Pure ratchet check; files is Map<relativePath, utf8ByteLength>. Returns error strings. */
export function findSkillSizeViolations(files, baseline) {
  const problems = [];
  const sortedPaths = [...files.keys()].sort();
  for (const file of sortedPaths) {
    const bytes = files.get(file);
    const recorded = baseline[file];
    if (bytes > MAX_SKILL_BYTES) {
      if (recorded === undefined) {
        problems.push(`${file}: ${bytes} bytes exceeds the ${MAX_SKILL_BYTES}-byte top-level SKILL.md limit; move detail sections into references/*.md and route them from SKILL.md (target ≤ ${TARGET_SKILL_BYTES} bytes)`);
      } else if (bytes > recorded) {
        problems.push(`${file}: ${bytes} bytes grew past its baseline budget of ${recorded} bytes; shrink the entry SKILL.md instead of raising the baseline`);
      }
    } else if (recorded !== undefined) {
      problems.push(`${file}: ${bytes} bytes is now within ${MAX_SKILL_BYTES} bytes; remove its entry from scripts/skill-size-baseline.json so it cannot grow back above the limit`);
    }
  }
  for (const file of Object.keys(baseline).sort()) {
    if (!files.has(file)) {
      problems.push(`${file}: listed in scripts/skill-size-baseline.json but missing; remove the stale baseline entry`);
    }
  }
  return problems;
}

export function assertSkillSizes(root, { listPaths = listTrackedTopLevelSkillPaths, baselinePath = SKILL_SIZE_BASELINE_PATH } = {}) {
  const baseline = readSkillSizeBaseline(baselinePath);
  const files = new Map();
  for (const path of listPaths(root)) {
    files.set(path, skillByteLength(readFileSync(join(root, path), 'utf8')));
  }
  const problems = findSkillSizeViolations(files, baseline);
  if (problems.length > 0) {
    throw new Error(`Top-level SKILL.md size guard failed:\n${problems.map(item => `  - ${item}`).join('\n')}`);
  }
  return { checked: files.size, baselined: Object.keys(baseline).length };
}
