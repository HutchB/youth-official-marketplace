/**
 * Small HTML tokenizer for the source view of `render_html`.
 *
 * Model-written pages are small (≤ 200 KB) and viewed inside a single card; a full
 * highlighter would add a second large dependency next to the sandbox libs. This
 * tokenizer understands tags, attributes, comments and the contents of `<style>`
 * blocks — enough for HTML views — and always degrades to plain text on odd input
 * instead of throwing.
 */

export type HtmlTokenKind =
    | "comment"
    | "doctype"
    | "tag"
    | "attr"
    | "string"
    | "punct"
    | "css-selector"
    | "css-property"
    | "css-value"
    | "css-number"
    | "text";

export interface HtmlToken {
    readonly kind: HtmlTokenKind;
    readonly value: string;
}

const TAG_START = /^<(\/?)([a-zA-Z][\w:-]*)/u;

function pushToken(tokens: HtmlToken[], kind: HtmlTokenKind, value: string): void {
    if (!value) return;
    const previous = tokens[tokens.length - 1];
    if (previous && previous.kind === kind) {
        tokens[tokens.length - 1] = { kind, value: previous.value + value };
        return;
    }
    tokens.push({ kind, value });
}

function pushCssSelector(chunk: string, push: (kind: HtmlTokenKind, value: string) => void): void {
    const match = /^([\s\S]*?)(\s*)$/u.exec(chunk)!;
    push("css-selector", match[1]!);
    push("text", match[2]!);
}

const CSS_VALUE_TOKEN =
    /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(#[0-9a-fA-F]{3,8}\b)|(-?(?:\d+\.?\d*|\.\d+)(?:px|%|em|rem|vh|vw|vmin|vmax|s|ms|deg|fr)?\b)|(--?[a-zA-Z][\w-]*)|([a-zA-Z_][\w-]*)|(\s+)|([(),/])|([\s\S])/gu;

function pushCssValue(value: string, push: (kind: HtmlTokenKind, value: string) => void): void {
    for (const match of value.matchAll(CSS_VALUE_TOKEN)) {
        const raw = match[0];
        const [, quoted, hex, number, variable, identifier, space, punct] = match;
        if (quoted) push("string", raw);
        else if (hex || number) push("css-number", raw);
        else if (variable || identifier) push("css-value", raw);
        else if (space) push("text", raw);
        else if (punct) push("punct", raw);
        else push("css-value", raw);
    }
}

function pushCss(css: string, push: (kind: HtmlTokenKind, value: string) => void): void {
    let index = 0;
    let depth = 0;
    while (index < css.length) {
        const rest = css.slice(index);
        const comment = /^\/\*[\s\S]*?(?:\*\/|$)/u.exec(rest);
        if (comment) {
            push("comment", comment[0]);
            index += comment[0].length;
            continue;
        }
        const whitespace = /^\s+/u.exec(rest);
        if (whitespace) {
            push("text", whitespace[0]);
            index += whitespace[0].length;
            continue;
        }
        const char = css[index]!;
        if (char === "{") {
            push("punct", char);
            depth += 1;
            index += 1;
            continue;
        }
        if (char === "}") {
            push("punct", char);
            depth = Math.max(0, depth - 1);
            index += 1;
            continue;
        }
        if (char === ";" || char === ":") {
            push("punct", char);
            index += 1;
            continue;
        }
        if (char === '"' || char === "'") {
            const quote = char;
            let end = index + 1;
            while (end < css.length) {
                const current = css[end]!;
                if (current === "\\") {
                    end += 2;
                    continue;
                }
                if (current === quote) {
                    end += 1;
                    break;
                }
                end += 1;
            }
            push("string", css.slice(index, end));
            index = end;
            continue;
        }
        if (depth === 0) {
            let end = index;
            while (end < css.length) {
                const current = css[end]!;
                if (current === "{" || (current === "/" && css[end + 1] === "*")) break;
                end += 1;
            }
            pushCssSelector(css.slice(index, end), push);
            index = end;
            continue;
        }
        // Inside a block: `property: value;` — stop at the first `:`, `;`, `}` or nested `{`.
        let colon = -1;
        let end = index;
        while (end < css.length) {
            const current = css[end]!;
            if (current === ":") {
                colon = end;
                break;
            }
            if (current === ";" || current === "}" || current === "{") break;
            if (current === "/" && css[end + 1] === "*") break;
            end += 1;
        }
        if (colon === -1) {
            if (end === index) {
                index += 1;
                continue;
            }
            const chunk = css.slice(index, end);
            if (end < css.length && css[end] === "{") pushCssSelector(chunk, push);
            else push("css-value", chunk);
            index = end;
            continue;
        }
        const property = css.slice(index, colon);
        const propertyMatch = /^([\s\S]*?)(\s*)$/u.exec(property)!;
        push("css-property", propertyMatch[1]!);
        push("text", propertyMatch[2]!);
        push("punct", ":");
        index = colon + 1;
        let valueEnd = index;
        while (valueEnd < css.length) {
            const current = css[valueEnd]!;
            if (current === ";" || current === "}" || current === "{") break;
            if (current === "/" && css[valueEnd + 1] === "*") break;
            valueEnd += 1;
        }
        pushCssValue(css.slice(index, valueEnd), push);
        index = valueEnd;
    }
}

/** Tokenizes one HTML document into syntax-highlighting runs. Never throws. */
export function tokenizeHtml(source: string): HtmlToken[] {
    const tokens: HtmlToken[] = [];
    const push = (kind: HtmlTokenKind, value: string): void => pushToken(tokens, kind, value);
    const lower = source.toLowerCase();
    let index = 0;

    while (index < source.length) {
        const char = source[index]!;
        if (char !== "<") {
            const next = source.indexOf("<", index);
            const end = next === -1 ? source.length : next;
            push("text", source.slice(index, end));
            index = end;
            continue;
        }
        if (source.startsWith("<!--", index)) {
            const close = source.indexOf("-->", index + 4);
            const end = close === -1 ? source.length : close + 3;
            push("comment", source.slice(index, end));
            index = end;
            continue;
        }
        if (source.startsWith("<!", index) || source.startsWith("<?", index)) {
            const close = source.indexOf(">", index + 2);
            const end = close === -1 ? source.length : close + 1;
            const raw = source.slice(index, end);
            push(/^<!doctype/iu.test(raw) ? "doctype" : "comment", raw);
            index = end;
            continue;
        }
        const tagMatch = TAG_START.exec(source.slice(index));
        if (!tagMatch) {
            push("text", char);
            index += 1;
            continue;
        }
        const closing = tagMatch[1] === "/";
        const tagName = tagMatch[2]!;
        push("punct", closing ? "</" : "<");
        push("tag", tagName);
        index += tagMatch[0].length;

        let selfClosing = false;
        let expectValue = false;
        while (index < source.length) {
            const current = source[index]!;
            if (current === ">") {
                push("punct", ">");
                index += 1;
                break;
            }
            if (current === "/" && source[index + 1] === ">") {
                push("punct", "/>");
                index += 2;
                selfClosing = true;
                break;
            }
            if (/\s/u.test(current)) {
                const match = /^\s+/u.exec(source.slice(index))!;
                push("text", match[0]);
                index += match[0].length;
                continue;
            }
            if (expectValue) {
                if (current === '"' || current === "'") {
                    const close = source.indexOf(current, index + 1);
                    const end = close === -1 ? source.length : close + 1;
                    push("string", source.slice(index, end));
                    index = end;
                } else {
                    const match = /^[^\s>]+/u.exec(source.slice(index))!;
                    push("string", match[0]);
                    index += match[0].length;
                }
                expectValue = false;
                continue;
            }
            if (current === "=") {
                push("punct", "=");
                expectValue = true;
                index += 1;
                continue;
            }
            if (current === '"' || current === "'") {
                const close = source.indexOf(current, index + 1);
                const end = close === -1 ? source.length : close + 1;
                push("string", source.slice(index, end));
                index = end;
                continue;
            }
            const attrMatch = /^[^\s=/>]+/u.exec(source.slice(index));
            if (attrMatch) {
                push("attr", attrMatch[0]);
                index += attrMatch[0].length;
                continue;
            }
            push("punct", current);
            index += 1;
        }

        if (!closing && !selfClosing) {
            const lowerTag = tagName.toLowerCase();
            if (lowerTag === "script" || lowerTag === "style") {
                const closingStart = lower.indexOf(`</${lowerTag}`, index);
                const end = closingStart === -1 ? source.length : closingStart;
                const raw = source.slice(index, end);
                if (lowerTag === "style") pushCss(raw, push);
                else push("text", raw);
                index = end;
            }
        }
    }
    return tokens;
}

/** Same tokens split into display lines, preserving every source line for line numbers. */
export function tokenizeHtmlLines(source: string): HtmlToken[][] {
    const normalized = source.replace(/\r\n?/gu, "\n");
    const lines: HtmlToken[][] = [[]];
    for (const token of tokenizeHtml(normalized)) {
        const parts = token.value.split("\n");
        parts.forEach((part, partIndex) => {
            if (partIndex > 0) lines.push([]);
            if (!part) return;
            const line = lines[lines.length - 1]!;
            const previous = line[line.length - 1];
            if (previous && previous.kind === token.kind) {
                line[line.length - 1] = { kind: token.kind, value: previous.value + part };
            } else {
                line.push({ kind: token.kind, value: part });
            }
        });
    }
    return lines;
}