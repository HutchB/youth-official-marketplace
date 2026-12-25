import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/style.css"), "utf8");

describe("workbench UI safety", () => {
  it("keeps plugin text selectable while buttons stay non-selectable", () => {
    expect(css).toMatch(/\.vt-root,\s*\n\s*\.vt-root \* \{[\s\S]*?user-select: text !important/);
    expect(css).toMatch(/\.vt-root button,[\s\S]*?user-select: none !important/);
  });

  it("constrains the wide workbench grid row so the main sheet scrolls to the bottom", () => {
    expect(css).toMatch(/\.vt-workbench-body\.vt-body-wide \{[\s\S]*?grid-template-rows: minmax\(0, 1fr\) !important/);
    expect(css).toMatch(/\.vt-workbench-body\.vt-body-wide > \.vt-sheet \{[\s\S]*?overflow-y: auto !important/);
  });

  it("positions toast feedback at the bottom-right and keeps the plugin icon packaged locally", () => {
    const workbench = readFileSync(join(process.cwd(), "src/features/workbench/components/viral-workbench.tsx"), "utf8");
    expect(workbench).toMatch(/vt-toast[^`]*right-4[^`]*bottom-4/);
    expect(workbench).not.toMatch(/vt-toast[^`]*left-1\/2/);
    const manifest = JSON.parse(readFileSync(join(process.cwd(), "plugin.json"), "utf8")) as { icon?: string };
    expect(manifest.icon).toBe("agent/skills/viral-topic-distill/assets/icon.png");
    expect(existsSync(join(process.cwd(), manifest.icon!))).toBe(true);
  });
});
