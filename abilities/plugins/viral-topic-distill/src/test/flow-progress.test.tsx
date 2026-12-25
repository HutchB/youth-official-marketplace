import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FlowProgress } from "../features/workbench/components/flow-progress";

afterEach(cleanup);

describe("FlowProgress", () => {
  it("exposes minimize and cancel actions on generation progress", () => {
    const onMinimize = vi.fn();
    const onCancel = vi.fn();
    render(<FlowProgress label="正在生成" progress={0.45} startedAt={Date.now()} compact onMinimize={onMinimize} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole("button", { name: "最小化生成进度" }));
    expect(onMinimize).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("hides minimize when no handler is supplied", () => {
    render(<FlowProgress label="正在生成" progress={0.3} compact />);
    expect(screen.queryByRole("button", { name: "最小化生成进度" })).toBeNull();
  });
});
