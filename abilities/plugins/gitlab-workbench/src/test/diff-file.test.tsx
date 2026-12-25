import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../locales/en.json";

vi.mock("@vetta-org/plugin-sdk", () => ({
    useTranslation: () => ({
        locale: "en",
        t: (key: string, params?: Record<string, string | number>) => {
            const text = (en as Record<string, string>)[key];
            if (text === undefined) throw new Error(`Missing locale key: ${key}`);
            return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(params?.[name] ?? ""));
        },
    }),
}));

const { DiffFile } = await import("../features/workbench/components/diff-file");

afterEach(cleanup);

const file = {
    old_path: "src/app.ts",
    new_path: "src/app.ts",
    new_file: false,
    deleted_file: false,
    renamed_file: false,
    diff: "@@ -1 +1 @@\n-const answer = 41;\n+const answer = 42;",
};

describe("diff file", () => {
    it("starts collapsed with the file name and line counts", () => {
        render(<DiffFile file={file} />);
        expect(screen.getByText("src/app.ts")).toBeTruthy();
        expect(screen.getByText("+1")).toBeTruthy();
        expect(screen.getByText("−1")).toBeTruthy();
    });

    it("expands on click and shows the highlighted change", async () => {
        const { container } = render(<DiffFile file={file} />);
        const header = screen.getByRole("button");
        expect(header.getAttribute("aria-expanded")).toBe("false");
        await userEvent.click(header);
        expect(header.getAttribute("aria-expanded")).toBe("true");
        // 高亮后 token 被 <span> 包裹，文本仍应完整出现在容器里。
        expect(container.textContent).toContain("const answer = 41;");
        expect(container.textContent).toContain("const answer = 42;");
    });
});
