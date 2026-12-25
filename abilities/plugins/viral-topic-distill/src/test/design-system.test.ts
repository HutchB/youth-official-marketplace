import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(process.cwd(), "src");
const ROOT = process.cwd();

/** design.md 第 12 节列出的内容例外文件。 */
const CONTENT_EXCEPTIONS = new Set([
  "features/workbench/components/template-cover.tsx",
  "features/workbench/components/intro-hero.tsx",
  "shared/components/platform-icon.tsx",
  "features/workbench/components/carousel-editor.tsx",
]);

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const sourceFiles = walk(SRC)
  .filter((file) => /\.(tsx?|css)$/.test(file))
  .filter((file) => !file.includes(`${sep}test${sep}`))
  .filter((file) => !file.includes(`${sep}reference${sep}`));

const rel = (file: string) => relative(SRC, file).split(sep).join("/");
const read = (file: string) => readFileSync(file, "utf8");
const violations = (check: (file: string, text: string) => string[]): string[] =>
  sourceFiles.flatMap((file) => check(rel(file), read(file)).map((hit) => `${rel(file)}: ${hit}`));

describe("design system audit (design.md)", () => {
  it("has no text size below the 11px floor", () => {
    const hits = violations((name, text) => {
      if (!name.endsWith(".tsx")) return [];
      return Array.from(text.matchAll(/text-\[(\d+(?:\.\d+)?)px\]/g))
        .filter((match) => Number(match[1]) < 11)
        .map((match) => match[0]);
    });
    expect(hits).toEqual([]);
  });

  it("uses the 10/6/4 token scale, not arbitrary pixel radii", () => {
    const hits = violations((name, text) => {
      if (!name.endsWith(".tsx") || CONTENT_EXCEPTIONS.has(name)) return [];
      return Array.from(text.matchAll(/rounded(?:-[btlrse]{1,2})?-\[(\d+(?:\.\d+)?)px\]/g)).map((match) => match[0]);
    });
    expect(hits).toEqual([]);
  });

  it("keeps shadow-* out of UI skins (only the template preview may cast one)", () => {
    const hits = violations((name, text) => {
      if (!name.endsWith(".tsx")) return [];
      if (CONTENT_EXCEPTIONS.has(name)) return [];
      return Array.from(text.matchAll(/\bshadow-(?!none\b)[a-z0-9-[\]/]+/g))
        .map((match) => match[0])
        .filter((token) => !token.startsWith("shadow-[var("))
        .filter((token) => !text.includes("vt-toast") && !text.includes("vt-pop") && !text.includes("vt-model-dialog"));
    });
    expect(hits).toEqual([]);
  });

  it("does not hardcode interface hex colours outside content exceptions", () => {
    const hits = violations((name, text) => {
      if (!name.endsWith(".tsx")) return [];
      if (CONTENT_EXCEPTIONS.has(name)) return [];
      return Array.from(text.matchAll(/(?:bg|text|border)-\[#[0-9a-fA-F]{3,8}\]/g)).map((match) => match[0]);
    });
    expect(hits).toEqual([]);
  });

  it("pairs every semantic emerald/red text colour with a dark variant", () => {
    const hits = violations((name, text) => {
      if (!name.endsWith(".tsx")) return [];
      const out: string[] = [];
      for (const match of text.matchAll(/text-(emerald|red)-\d{3}(?![0-9/])(?!\s+dark:text-(?:emerald|red)-\d{3})/g)) {
        // 同一字符串字面量里必须紧跟 dark: 变体；跨行时按整文件检查该 class 是否出现过 dark 变体。
        const cls = match[0];
        const family = match[1];
        if (!new RegExp(`dark:text-${family}-`).test(text)) out.push(cls);
      }
      return out;
    });
    expect(hits).toEqual([]);
  });

  it("uses text-primary-foreground (not text-white) on primary-coloured chips", () => {
    const hits = violations((name, text) => {
      if (!name.endsWith(".tsx")) return [];
      return Array.from(text.matchAll(/className=(?:\{\`|")[^"\`]*\bbg-primary\b[^"\`]*\btext-white\b[^"\`]*/g))
        .map((match) => match[0])
        .filter((hit) => !/bg-black|black\//.test(hit));
    });
    expect(hits).toEqual([]);
  });

  it("does not use the removed dark button variant", () => {
    const hits = violations((name, text) => {
      if (!name.endsWith(".tsx")) return [];
      return Array.from(text.matchAll(/variant="dark"|:\s*"dark"/g)).map((match) => match[0]);
    });
    expect(hits).toEqual([]);
  });

  it("keeps layout out of inline flexDirection / gridTemplateColumns", () => {
    const hits = violations((name, text) => {
      if (!name.endsWith(".tsx")) return [];
      return Array.from(text.matchAll(/flexDirection\s*:|gridTemplateColumns\s*:/g)).map((match) => match[0]);
    });
    expect(hits).toEqual([]);
  });

  it("keeps business CSS inside @layer utilities and without backdrop-filter", () => {
    const css = read(join(SRC, "style.css"));
    expect(css).not.toMatch(/backdrop-filter:\s*blur/);
    expect(css).not.toMatch(/backdrop-blur/);
    const utilities = css.indexOf("@layer utilities {");
    expect(utilities).toBeGreaterThan(-1);
    const businessRules = css.slice(utilities);
    expect(businessRules).toContain(".vt-root");
    // 业务规则段之外不允许再写 .vt-root 规则
    expect(css.slice(0, utilities)).not.toContain(".vt-root");
  });

  it("maps the design.md spacing numbers to style.css", () => {
    const css = read(join(SRC, "style.css"));
    expect(css).toMatch(/\.vt-workbench-body\s*\{[^}]*gap:\s*8px !important/);
    expect(css).toContain(".vt-workbench-stack");
    expect(css).toContain(".vt-page-frame");
    expect(read(join(ROOT, "design.md"))).toContain("`gap: 8px`");
  });
});
