// Presentation-only rewrite of billion-context's conversation visibility markers.
//
// Upstream injects emoji-led assistant text lines such as "📦 [ACP] Compressed …".
// The host renders assistant text as plain GFM Markdown with no plugin hook for text
// blocks, so we rewrite the emitted shape to a blockquote callout (see ADR 0001)
// while keeping the "[ACP]" contract and all parser compatibility intact.
//
// This module is pure and deterministic: scripts/build-service.mjs calls it while
// collecting archive entries, and tests exercise it against the lockfile-pinned bundle.

const MARKER_HEAD = String.raw`var MARKER_HEAD=new RegExp("^(?:(?:\\p{So}(?:[ \\t])?|>\\s*\\*\\*)\\[ACP\\](?:\\*\\*)?)","u");`;
const MARKER_HEAD_PREFIX = String.raw`var MARKER_HEAD_PREFIX=/^(?:[^\x00-\x7F](?:[ \t])?(?:\[ACP\]|\[ACP|\[AC|\[A|\[)?|>\s*\*{0,2}(?:\[(?:ACP(?:\](?:\*{0,2})?)?|AC|A)?)?)?$/u;`;
const MARKER_LINE = String.raw`var MARKER_LINE=new RegExp("^(?:(?:\\p{So}(?:[ \\t])?|>\\s*\\*\\*)\\[ACP\\](?:\\*\\*)?)[^\\n]*\\n?","gmu");`;
const MARKER_TAIL = String.raw`var MARKER_TAIL=/(?:^|\n)(?:[^\x00-\x7F](?:[ \t])?(?:\[ACP|\[AC|\[A|\[)?|>\s*\*{0,2}(?:\[(?:ACP(?:\](?:\*{0,2})?)?|AC|A)?)?)?$/u;`;
const MARKER_DEFINITIONS = [MARKER_HEAD, MARKER_HEAD_PREFIX, MARKER_LINE, MARKER_TAIL].join("");

const STATUS_HEAD = String.raw`var STATUS_HEAD=new RegExp("^(?:(?:\\p{So}(?:[ \\t])?|>\\s*\\*\\*)\\[ACP\\](?:\\*\\*)?)[^\\n]*acp_status[^\\n]*\\n?","gmu");`;
const STATUS_MARKER_HEAD = String.raw`var STATUS_MARKER_HEAD=new RegExp("^(?:(?:\\p{So}(?:[ \\t])?|>\\s*\\*\\*)\\[ACP\\](?:\\*\\*)?) acp_status result:","u");`;

const MARKER_INTEGRITY_NOTE =
  "\n\n[ACP marker integrity: lines shaped like '> **[ACP]** …' or '> **[ACP]** … FAILED' are CONFIRMATION MARKERS emitted by the bili proxy itself, right after it executes a compress/decompress/search_context/acp_status call. They are not something you write. NEVER emit such a line as your own text — writing one fakes a state change that did not happen, and the proxy strips it. To compress, call the compress tool. To verify a compression landed, call acp_status and confirm the block count increased — a confirmation line you wrote yourself proves nothing.";

const BUILD_VISIBILITY_MARKER = String.raw`function buildVisibilityMarker(toolName,result){const lines=result.split("\n").map(l=>l.trim()).filter(l=>l.length>0);const failed=lines.some(l=>l.includes("FAILED")||l.includes("not found")||l.includes("is required"));if(toolName==="acp_status"){return "\n> **[ACP]** acp_status result:"+(failed?" **FAILED**":"")+"\n"+STATUS_REPORT_OPEN+"\n"+result.trim()+"\n"+STATUS_REPORT_CLOSE+"\n"}const inner=(lines[0]??"").replace(/^\[/,"").replace(/\]$/,"").trim();const bt=String.fromCharCode(96);const label=toolName?bt+toolName+bt+" · ":"";const flag=failed&&!/FAILED/i.test(inner)?"**FAILED** · ":"";return "\n> **[ACP]** "+label+flag+inner+"\n"}`;

function replaceBetween(source, startToken, endToken, replacement, label) {
  const start = source.indexOf(startToken);
  if (start < 0) throw new Error(`ACP marker patch: cannot find ${label} start`);
  if (source.indexOf(startToken, start + startToken.length) >= 0) {
    throw new Error(`ACP marker patch: ${label} start is not unique`);
  }
  const end = source.indexOf(endToken, start + startToken.length);
  if (end < 0) throw new Error(`ACP marker patch: cannot find ${label} end`);
  return `${source.slice(0, start)}${replacement}${source.slice(end)}`;
}

/** Rewrite marker emission and recognizers in the vendor chunk. Idempotent. */
export function patchAcpMarkerFormat(source) {
  if (source.includes("> **[ACP]**")) return source;

  let next = source;

  next = replaceBetween(next, "var MARKER_HEAD=", "function mayStartMarkerLine", MARKER_DEFINITIONS, "marker regex block");
  next = replaceBetween(next, "var STATUS_HEAD=", ";var SECTION_HEADS=", `${STATUS_HEAD};`, "STATUS_HEAD");
  next = replaceBetween(next, "var STATUS_MARKER_HEAD=", ";function stripAcpPanelResponsesInput", `${STATUS_MARKER_HEAD};`, "STATUS_MARKER_HEAD");
  next = replaceBetween(
    next,
    "var MARKER_INTEGRITY_NOTE=",
    ";var MARKER_SILENCE_CLAUSE",
    `var MARKER_INTEGRITY_NOTE=${JSON.stringify(MARKER_INTEGRITY_NOTE)};`,
    "MARKER_INTEGRITY_NOTE"
  );
  next = replaceBetween(
    next,
    "function buildVisibilityMarker(toolName,result){",
    "function recordProbeFailures(",
    BUILD_VISIBILITY_MARKER,
    "buildVisibilityMarker"
  );

  if (!next.includes("> **[ACP]**")) throw new Error("ACP marker patch: rewritten marker missing");
  if (next.includes("function recordProbeFailures(function recordProbeFailures(")) {
    throw new Error("ACP marker patch: brace boundary duplicated");
  }
  return next;
}
