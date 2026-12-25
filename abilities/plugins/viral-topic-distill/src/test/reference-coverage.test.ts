import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** 46 个主题文件与对应的按需技能目录（无遗漏对照基准）。 */
const TOPICS = [
  "asset-architecture", "create", "design-system", "editor-contract", "execution-contract",
  "fonts", "generic-scenes", "host-editor", "image-workflow", "imagery",
  "onboarding", "own-services", "platform-adaptation", "post-bundle", "project-manifest",
  "providers", "quality-review", "reproduce", "scene-templates", "social-series",
  "video-continuity", "video-draft-export", "video-editing", "video-effects", "video-elements",
  "video-motion", "video-native-observation", "video-overlays", "video-performers", "video-product",
  "video-project", "video-replication", "video-scenes", "video-sfx", "video-sound",
  "video-step-0-machine", "video-step-1-read", "video-step-2-structure", "video-step-3-content",
  "video-step-4-lines", "video-step-5-scenes", "video-step-6-voice", "video-step-7-deliver",
  "video-templates", "video-tools", "video",
] as const;

const skillsRoot = join(process.cwd(), "agent/skills");
const mainSkillDir = join(skillsRoot, "viral-topic-distill");
const refsDir = join(mainSkillDir, "references");

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

describe("on-demand skill set coverage", () => {
  it("ships one independent skill per topic plus the main routing skill", () => {
    const dirs = readdirSync(skillsRoot, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
    expect(dirs).toHaveLength(TOPICS.length + 1);
    for (const topic of TOPICS) {
      const dir = join(skillsRoot, `viral-${topic}`);
      expect(existsSync(join(dir, "SKILL.md")), `viral-${topic}/SKILL.md`).toBe(true);
    }
    expect(existsSync(join(mainSkillDir, "SKILL.md"))).toBe(true);
  });

  it("every topic skill has valid frontmatter matching its directory and a routed description", () => {
    for (const topic of TOPICS) {
      const name = `viral-${topic}`;
      const text = readFileSync(join(skillsRoot, name, "SKILL.md"), "utf8");
      expect(text.startsWith("---\n"), `${name} frontmatter`).toBe(true);
      expect(text).toContain(`name: ${name}\n`);
      const desc = /^description: (.+)$/m.exec(text)?.[1] ?? "";
      expect(desc.length, `${name} description`).toBeGreaterThan(20);
      expect(desc).toMatch(/当|用于|需要/);
      expect(text.split("\n").length, `${name} body`).toBeGreaterThan(8);
    }
  });

  it("main skill routes all 46 topic skills and links the index", () => {
    const main = readFileSync(join(mainSkillDir, "SKILL.md"), "utf8");
    const missing = TOPICS.filter((topic) => !main.includes(`\`viral-${topic}\``));
    expect(missing).toEqual([]);
    const index = readFileSync(join(refsDir, "index.md"), "utf8");
    const missingTopics = TOPICS.filter((topic) => !index.includes(`${topic}.md`));
    expect(missingTopics).toEqual([]);
    for (const topic of TOPICS) {
      expect(index).toContain(`\`viral-${topic}\``);
    }
  });

  it("every handbook linked in the index exists on disk", () => {
    const index = readFileSync(join(refsDir, "index.md"), "utf8");
    const linked = [...index.matchAll(/\]\(\.\/([^)]+\.md)\)/g)].map((m) => m[1]!);
    expect(linked.length).toBeGreaterThan(8);
    for (const file of linked) {
      expect(() => readFileSync(join(refsDir, file), "utf8"), file).not.toThrow();
    }
  });

  it("skills and docs use own wording without provenance references", () => {
    const banned = ["popost", "上游", "参考项目", "改编自", "upstream", "参考谁"];
    const problems: string[] = [];
    for (const file of walk(skillsRoot)) {
      if (!file.endsWith(".md")) continue;
      const text = readFileSync(file, "utf8").toLowerCase();
      for (const word of banned) {
        if (text.includes(word.toLowerCase())) problems.push(`${file.slice(process.cwd().length + 1)}: ${word}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("every skill has real content and its cross-references resolve to existing skills", () => {
    const names = new Set(readdirSync(skillsRoot, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name));
    const problems: string[] = [];
    for (const topic of TOPICS) {
      const name = `viral-${topic}`;
      const text = readFileSync(join(skillsRoot, name, "SKILL.md"), "utf8");
      const body = text.replace(/^---[\s\S]*?---\n/, "").trim();
      if (body.length < 300) problems.push(`${name}: body too short (${body.length})`);
      if (!/^## /m.test(body)) problems.push(`${name}: no section headings`);
      for (const match of text.matchAll(/`(viral-[a-z0-9-]+)`/g)) {
        if (!names.has(match[1]!)) problems.push(`${name}: dangling reference ${match[1]}`);
      }
    }
    expect(problems).toEqual([]);
  });
});
