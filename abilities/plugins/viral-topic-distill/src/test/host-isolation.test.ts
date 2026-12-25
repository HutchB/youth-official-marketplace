import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const PLUGIN_ROOT = process.cwd();
const SRC = join(PLUGIN_ROOT, "src");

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

describe("host isolation (theme / DOM pollution guards)", () => {
  it("never defines host global CSS variables or html/body rules in plugin stylesheet", () => {
    const css = readFileSync(join(SRC, "style.css"), "utf8");
    // 不改宿主 html / body / :root 级规则（:root 在构建期会被映射到插件 scope，但也不应写宿主 token 赋值）
    expect(css).not.toMatch(/(^|\n)\s*(html|body)\b[^{]*\{/);
    const hostTokens = ["--background", "--foreground", "--card", "--popover", "--muted", "--border", "--primary", "--secondary", "--accent", "--input", "--ring"];
    for (const token of hostTokens) {
      const re = new RegExp(`(^|\\n)\\s*${token.replace("-", "\\-")}\\s*:`, "m");
      expect(css, `plugin must not define host token ${token}`).not.toMatch(re);
    }
    // @theme 只能映射插件自有名称，且必须带回退到宿主同名 token，避免 @scope 根元素出现无效值
    const colorDefs = [...css.matchAll(/--color-[\w-]+\s*:\s*([^;]+);/g)].map((m) => m[0].trim());
    expect(colorDefs.length).toBeGreaterThan(0);
    for (const def of colorDefs) {
      expect(def).toMatch(/var\(--vt-[\w-]+,\s*var\(--[\w-]+\)\)/);
    }
  });

  it("does not mutate host documentElement / head / arbitrary body styles from plugin code", () => {
    const offenders: string[] = [];
    for (const file of sourceFiles) {
      if (!/\.(tsx?)$/.test(file)) continue;
      const rel = relative(SRC, file).split(sep).join("/");
      const text = readFileSync(file, "utf8");
      if (/document\.head\.(appendChild|insertAdjacentHTML)/.test(text)) offenders.push(`${rel}: document.head mutation`);
      if (/document\.documentElement\.(classList|setAttribute|style)/.test(text)) offenders.push(`${rel}: documentElement mutation`);
      const bodyStyle = [...text.matchAll(/document\.body\.style\.(\w+)/g)].map((m) => m[1]);
      for (const prop of bodyStyle) {
        if (prop !== "userSelect" && prop !== "cursor") offenders.push(`${rel}: document.body.style.${prop}`);
      }
      if (/document\.documentElement\.style\.setProperty/.test(text)) offenders.push(`${rel}: documentElement style token write`);
    }
    expect(offenders).toEqual([]);
  });

  it("compiles the stylesheet into scoped blocks when a build is present", () => {
    const dist = join(PLUGIN_ROOT, "dist", "style.css");
    if (!existsSync(dist)) return;
    const css = readFileSync(dist, "utf8");
    expect(css).toContain("@scope ([data-vetta-plugin-root=");
    expect(css).not.toContain(":root{");
    // 每一个 --color-card 赋值都必须落在 @scope 块内
    const idx = css.indexOf("--color-card:");
    expect(idx).toBeGreaterThan(-1);
    expect(css.lastIndexOf("@scope", idx)).toBeGreaterThan(css.lastIndexOf("}", css.lastIndexOf("@scope", idx)));
  });
});
