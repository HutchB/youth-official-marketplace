// @vitest-environment node
import AdmZip from "adm-zip";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const archive = new AdmZip(readFileSync(resolve(root, "service/billion-context-service.zip")));
const chunk = archive.getEntries().find((entry) =>
  entry.entryName.startsWith("node_modules/billion-context/dist/chunks/") &&
  entry.getData().toString("utf8").includes("function buildVisibilityMarker"));
if (!chunk) throw new Error("Built service archive is missing the billion-context marker chunk");
const bundle = chunk.getData().toString("utf8");
const between = (start: string, end: string): string => {
  const a = bundle.indexOf(start);
  const b = bundle.indexOf(end, a);
  if (a < 0 || b < 0) throw new Error(`Cannot slice ${start} .. ${end}`);
  return bundle.slice(a, b);
};

const api = new Function(
  "STATUS_REPORT_OPEN",
  "STATUS_REPORT_CLOSE",
  [
    between("var MARKER_HEAD=", "function mayStartMarkerLine"),
    `${between("var STATUS_HEAD=", ";var SECTION_HEADS=")};`,
    `${between("var STATUS_MARKER_HEAD=", ";function stripAcpPanelResponsesInput")};`,
    between("function buildVisibilityMarker(toolName,result){", "function recordProbeFailures("),
    "return { MARKER_HEAD, MARKER_HEAD_PREFIX, MARKER_LINE, MARKER_TAIL, STATUS_HEAD, STATUS_MARKER_HEAD, buildVisibilityMarker };"
  ].join("")
)("[acp-status]", "[/acp-status]") as {
  MARKER_HEAD: RegExp;
  MARKER_HEAD_PREFIX: RegExp;
  MARKER_LINE: RegExp;
  MARKER_TAIL: RegExp;
  STATUS_HEAD: RegExp;
  STATUS_MARKER_HEAD: RegExp;
  buildVisibilityMarker: (toolName: string, result: string) => string;
};

describe("ACP visibility marker format", () => {
  it("emits a quiet Markdown callout instead of emoji icons", () => {
    const success = api.buildVisibilityMarker("compress", "Compressed m001–m012 · saved 2.4K tokens");
    expect(success).toBe("\n> **[ACP]** `compress` · Compressed m001–m012 · saved 2.4K tokens\n");
    expect(success).not.toMatch(/\p{Extended_Pictographic}/u);

    expect(api.buildVisibilityMarker("compress", "FAILED: nothing to compress"))
      .toBe("\n> **[ACP]** `compress` · FAILED: nothing to compress\n");
    expect(api.buildVisibilityMarker("compress", "not found"))
      .toContain("**FAILED**");
  });

  it("keeps the acp_status header recognizable for report-body parsing", () => {
    const status = api.buildVisibilityMarker("acp_status", "ACTIVE SURFACE: main\nBLOCKS: 2");
    expect(status).toBe("\n> **[ACP]** acp_status result:\n[acp-status]\nACTIVE SURFACE: main\nBLOCKS: 2\n[/acp-status]\n");
    api.STATUS_HEAD.lastIndex = 0;
    expect(api.STATUS_HEAD.test(status.trimStart())).toBe(true);
    api.STATUS_MARKER_HEAD.lastIndex = 0;
    expect(api.STATUS_MARKER_HEAD.test("> **[ACP]** acp_status result:")).toBe(true);
  });

  it("strips both the new callout and legacy emoji marker lines", () => {
    const strip = (text: string) => text.replace(api.MARKER_LINE, "");
    expect(strip("> **[ACP]** `search_context` · found 2 hits\n")).toBe("");
    expect(strip("📦 [ACP] Compressed legacy\n")).toBe("");
    expect(api.MARKER_HEAD.test("> **[ACP]** `compress` · ok")).toBe(true);
    expect(api.MARKER_HEAD.test("📦 [ACP] Compressed legacy")).toBe(true);
    for (const partial of [">", "> ", "> *", "> **", "> **[", "> **[ACP", "> **[ACP]"] as const) {
      expect(api.MARKER_HEAD_PREFIX.test(partial), partial).toBe(true);
    }
    expect(api.MARKER_HEAD_PREFIX.test("> **bold text")).toBe(false);
  });
});
