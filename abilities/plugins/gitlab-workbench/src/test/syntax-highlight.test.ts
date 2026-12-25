import { describe, expect, it } from "vitest";
import { highlightToHtml, languageOf } from "../features/workbench/services/syntax-highlight";

describe("syntax highlight", () => {
    it("picks a language from the file name", () => {
        expect(languageOf("src/app.tsx")).toBe("typescript");
        expect(languageOf("scripts/build.sh")).toBe("bash");
        expect(languageOf("docs/notes.md")).toBe("markdown");
        expect(languageOf("Dockerfile")).toBe("dockerfile");
        expect(languageOf("data/blob.unknownext")).toBe("plaintext");
    });

    it("colours tokens inline instead of relying on global stylesheet classes", () => {
        const html = highlightToHtml("const answer = 42;", "typescript");
        expect(html).toContain("style=");
        // 类名会被换掉：插件注入的 CSS 是全局的，不能靠 hljs-* 类着色。
        expect(html).not.toContain('class="hljs-keyword"');
        expect(html).toContain("42");
    });

    it("keeps markup escaped so a file cannot inject HTML", () => {
        const html = highlightToHtml('<script>alert(1)</script>', "xml");
        expect(html).not.toContain("<script>");
        expect(html).toContain("&lt;");
    });
});
