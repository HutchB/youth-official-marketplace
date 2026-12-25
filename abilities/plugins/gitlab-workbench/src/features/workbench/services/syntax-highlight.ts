import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import css from "highlight.js/lib/languages/css";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import go from "highlight.js/lib/languages/go";
import ini from "highlight.js/lib/languages/ini";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import kotlin from "highlight.js/lib/languages/kotlin";
import markdown from "highlight.js/lib/languages/markdown";
import php from "highlight.js/lib/languages/php";
import plaintext from "highlight.js/lib/languages/plaintext";
import python from "highlight.js/lib/languages/python";
import ruby from "highlight.js/lib/languages/ruby";
import rust from "highlight.js/lib/languages/rust";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";

for (const [name, language] of [
    ["bash", bash],
    ["css", css],
    ["dockerfile", dockerfile],
    ["go", go],
    ["ini", ini],
    ["java", java],
    ["javascript", javascript],
    ["json", json],
    ["kotlin", kotlin],
    ["markdown", markdown],
    ["php", php],
    ["plaintext", plaintext],
    ["python", python],
    ["ruby", ruby],
    ["rust", rust],
    ["sql", sql],
    ["typescript", typescript],
    ["xml", xml],
    ["yaml", yaml],
] as const) {
    hljs.registerLanguage(name, language);
}

/** 后缀 → 语言。认不出来就按纯文本渲染，至少行号与缩进是对的。 */
const BY_EXTENSION: Record<string, string> = {
    bash: "bash",
    c: "cpp",
    conf: "ini",
    cpp: "cpp",
    cs: "csharp",
    css: "css",
    dockerfile: "dockerfile",
    go: "go",
    gradle: "groovy",
    groovy: "groovy",
    h: "cpp",
    hpp: "cpp",
    html: "xml",
    ini: "ini",
    java: "java",
    js: "javascript",
    json: "json",
    jsx: "javascript",
    kt: "kotlin",
    kts: "kotlin",
    md: "markdown",
    mdx: "markdown",
    php: "php",
    properties: "ini",
    py: "python",
    rb: "ruby",
    rs: "rust",
    scss: "css",
    sh: "bash",
    sql: "sql",
    toml: "ini",
    ts: "typescript",
    tsx: "typescript",
    vue: "xml",
    xml: "xml",
    yaml: "yaml",
    yml: "yaml",
};

export function languageOf(filePath: string): string {
    const name = filePath.split("/").pop() ?? "";
    if (/^dockerfile$/i.test(name)) return "dockerfile";
    const extension = name.includes(".") ? name.slice(name.lastIndexOf(".") + 1).toLowerCase() : "";
    return BY_EXTENSION[extension] ?? "plaintext";
}

/**
 * 语法高亮的颜色映射。
 *
 * 插件注入的 CSS 是全局的（会漏进宿主页面），所以这里不引任何主题文件，而是把 hljs 产出的
 * `hljs-*` 类名换成行内样式——只作用在这段 HTML 上。
 */
const TOKEN_STYLES: Record<string, string> = {
    keyword: "color:#8b5cf6",
    "selector-tag": "color:#8b5cf6",
    literal: "color:#8b5cf6",
    built_in: "color:#8b5cf6",
    type: "color:#8b5cf6",
    string: "color:#059669",
    regexp: "color:#059669",
    addition: "color:#059669",
    attribute: "color:#0284c7",
    number: "color:#d97706",
    symbol: "color:#d97706",
    bullet: "color:#d97706",
    link: "color:#d97706",
    comment: "color:#9ca3af;font-style:italic",
    quote: "color:#9ca3af;font-style:italic",
    doctag: "color:#9ca3af;font-style:italic",
    title: "color:#0284c7",
    section: "color:#0284c7",
    name: "color:#0284c7",
    function: "color:#0284c7",
    attr: "color:#0e7490",
    property: "color:#0e7490",
    variable: "color:#0e7490",
    "template-variable": "color:#0e7490",
    params: "color:#0e7490",
    deletion: "color:#dc2626",
    emphasis: "color:#dc2626;font-style:italic",
    strong: "font-weight:600",
};

/** 返回可直接放进 `<pre>` 的高亮 HTML（hljs 已做转义）。 */
export function highlightToHtml(code: string, language: string): string {
    let html: string;
    try {
        html =
            language && language !== "plaintext" && hljs.getLanguage(language)
                ? hljs.highlight(code, { language }).value
                : hljs.highlight(code, { language: "plaintext" }).value;
    } catch {
        return escapeHtml(code);
    }
    return html.replace(/class="([^"]*)"/g, (match, classes: string) => {
        const tokens = classes.split(/\s+/).filter(Boolean);
        const style = tokens.map((token) => TOKEN_STYLES[token.replace(/^hljs-/, "")]).find(Boolean);
        if (!style) return match;
        const kept = tokens.filter((token) => !token.startsWith("hljs-"));
        return kept.length ? `class="${kept.join(" ")}" style="${style}"` : `style="${style}"`;
    });
}

function escapeHtml(text: string): string {
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
