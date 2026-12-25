import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../locales/en.json";
import { ProjectStatsCard } from "../features/current-project/components/project-stats-card";
import { compactNumber } from "../shared/formatters/compact-number";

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

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

const project = {
    id: 1,
    name: "proj",
    path_with_namespace: "group/proj",
    web_url: "https://gitlab.com/group/proj",
    default_branch: "main",
    description: "Offline-first editor",
    star_count: 1250,
    forks_count: 42,
    open_issues_count: 7,
};

/**
 * 活动栏要长得像 GitHub 那份面板：统计塔（图标 + 标签 + 数字，可点进 GitLab）、
 * 列表行（图标 + 标题 + !编号 / 分支 / 作者 / 时间 + 右侧流水线状态）。
 */
describe("project stats card", () => {
    it("shows all six numbers, zeros included, and opens the matching GitLab page", async () => {
        const onOpen = vi.fn();
        render(
            <ProjectStatsCard
                baseUrl="https://gitlab.example.com/group/proj"
                openIssues={7}
                openMergeRequests={12}
                assignedToMe={3}
                members={["zhaoyue", "liwei"]}
                stars={0}
                forks={0}
                locale="en"
                onOpen={onOpen}
            />,
        );

        expect(screen.getByText("12")).toBeTruthy();
        expect(screen.getByText("7")).toBeTruthy();
        // 0 也要显示：隐藏会让人以为「没这项」，而不是「就是 0」。
        expect(screen.getAllByText("0").length).toBe(2);

        await userEvent.click(screen.getByTitle(/Stars/));
        expect(onOpen).toHaveBeenCalledWith("https://gitlab.example.com/group/proj/-/stargazers");
        await userEvent.click(screen.getByTitle(/Open issues/));
        expect(onOpen).toHaveBeenCalledWith("https://gitlab.example.com/group/proj/-/issues");
        // 必须带 `/-/`：本实例把 `/issues` 301 到 `/-/issues`，而星标 / 派生 / 成员三页
        // 在经典路由下已移除（点开 404）。
        expect(onOpen.mock.calls.every(([url]) => String(url).includes("/-/"))).toBe(true);
    });
});
