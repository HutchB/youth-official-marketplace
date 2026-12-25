import { describe, expect, it } from "vitest";
import { tokenizeHtml, tokenizeHtmlLines } from "../domain/highlight-html";

describe("highlight-html", () => {
    it("tokenizes tags, attributes, strings, comments and doctype", () => {
        const source = `<!doctype html>\n<!-- note -->\n<div class="a b" data-x=1>hi</div>`;
        const tokens = tokenizeHtml(source);
        expect(tokens).toContainEqual({ kind: "doctype", value: "<!doctype html>" });
        expect(tokens).toContainEqual({ kind: "comment", value: "<!-- note -->" });
        expect(tokens.filter((token) => token.kind === "tag").map((token) => token.value)).toEqual(["div", "div"]);
        expect(tokens).toContainEqual({ kind: "attr", value: "class" });
        expect(tokens).toContainEqual({ kind: "string", value: '"a b"' });
        expect(tokens).toContainEqual({ kind: "string", value: "1" });
        expect(tokens.map((token) => token.value).join("")).toBe(source);
    });

    it("highlights CSS selectors, properties and numbers inside <style>", () => {
        const tokens = tokenizeHtml("<style>.banner a:hover { color: #fff; width: 12px; }</style>");
        expect(tokens.some((token) => token.kind === "css-selector" && token.value.includes(".banner a:hover"))).toBe(
            true,
        );
        expect(tokens).toContainEqual({ kind: "css-property", value: "color" });
        expect(tokens).toContainEqual({ kind: "css-number", value: "#fff" });
        expect(tokens).toContainEqual({ kind: "css-property", value: "width" });
        expect(tokens).toContainEqual({ kind: "css-number", value: "12px" });
    });

    it("keeps script bodies intact and splits tokens by display line", () => {
        const source = '<div>\n  <span>x</span>\n  <script>const a = 1 < 2;</script>\n</div>';
        expect(tokenizeHtml(source).map((token) => token.value).join("")).toBe(source);
        const lines = tokenizeHtmlLines(source);
        expect(lines).toHaveLength(4);
        expect(lines.map((line) => line.map((token) => token.value).join(""))).toEqual(source.split("\n"));
    });

    it("round-trips malformed input without throwing", () => {
        for (const source of ["<div", "<style>body { color: red", "<!-- unclosed", "<a href='x", "1 < 2"]) {
            expect(() => tokenizeHtml(source)).not.toThrow();
            expect(tokenizeHtml(source).map((token) => token.value).join("")).toBe(source);
        }
    });
});