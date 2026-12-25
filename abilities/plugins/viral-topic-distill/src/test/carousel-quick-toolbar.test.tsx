import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { imageBlock, textBlock } from "../domain/carousel";
import { CarouselQuickToolbar } from "../features/workbench/components/carousel-quick-toolbar";

afterEach(cleanup);

function baseProps() {
  return {
    pageSelected: false,
    scale: 0.4,
    pageWidth: 432,
    pageHeight: 540,
    onPatch: vi.fn(),
    onEditText: vi.fn(),
    onDuplicate: vi.fn(),
    onDelete: vi.fn(),
    onAiEdit: vi.fn(),
    onPreviewImage: vi.fn(),
    onAddText: vi.fn(),
    onAddImage: vi.fn(),
    onCopyStyle: vi.fn(),
    onPasteStyle: vi.fn(),
    canPasteStyle: false,
  };
}

describe("CarouselQuickToolbar", () => {
  it("renders nothing when no block and no page is selected", () => {
    const { container } = render(<CarouselQuickToolbar {...baseProps()} block={null} />);
    expect(container.firstChild).toBeNull();
  });

  it("places a text toolbar above the block and patches font size / weight / align / color", () => {
    const props = baseProps();
    const block = textBlock({ text: "标题", x: 40, y: 200, width: 300, height: 80, fontSize: 48, fontWeight: 500, align: "left", color: "#11141a" });
    render(<CarouselQuickToolbar {...props} block={block} />);
    const toolbar = screen.getByRole("toolbar", { name: "选中元素快捷操作" });
    expect(toolbar.style.top).toBe(`${Math.round(200 * 0.4 - 36 - 8)}px`);

    fireEvent.click(screen.getByRole("button", { name: "增大字号" }));
    expect(props.onPatch).toHaveBeenCalledWith({ fontSize: 50 });
    fireEvent.click(screen.getByRole("button", { name: "减小字号" }));
    expect(props.onPatch).toHaveBeenCalledWith({ fontSize: 46 });

    const bold = screen.getByRole("button", { name: "加粗" });
    expect(bold.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(bold);
    expect(props.onPatch).toHaveBeenCalledWith({ fontWeight: 800 });

    fireEvent.click(screen.getByRole("button", { name: "居中对齐" }));
    expect(props.onPatch).toHaveBeenCalledWith({ align: "center" });
    expect(screen.getByRole("button", { name: "左对齐" }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "文字颜色 #e0583c" }));
    expect(props.onPatch).toHaveBeenCalledWith({ color: "#e0583c" });

    fireEvent.click(screen.getByRole("button", { name: "复制元素" }));
    fireEvent.click(screen.getByRole("button", { name: "删除元素" }));
    fireEvent.click(screen.getByRole("button", { name: "让宿主 AI 修改" }));
    expect(props.onDuplicate).toHaveBeenCalled();
    expect(props.onDelete).toHaveBeenCalled();
    expect(props.onAiEdit).toHaveBeenCalled();
    expect((screen.getByRole("button", { name: "粘贴样式" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("falls below the block when there is no room above", () => {
    const props = baseProps();
    const block = textBlock({ text: "顶部", x: 0, y: 10, width: 200, height: 60, fontSize: 32, fontWeight: 500, align: "left", color: "#11141a" });
    render(<CarouselQuickToolbar {...props} block={block} />);
    const toolbar = screen.getByRole("toolbar", { name: "选中元素快捷操作" });
    expect(Number.parseFloat(toolbar.style.top)).toBeGreaterThan(block.y * 0.4 + block.height * 0.4);
  });

  it("renders image controls for fit / zoom / preview", () => {
    const props = baseProps();
    const block = imageBlock({ x: 20, y: 220, width: 300, height: 200, fit: "cover", zoom: 1.5 });
    render(<CarouselQuickToolbar {...props} block={block} />);
    fireEvent.click(screen.getByRole("button", { name: "切换填充方式" }));
    expect(props.onPatch).toHaveBeenCalledWith({ fit: "contain" });
    expect(screen.getByLabelText("当前缩放 150%")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "放大图片" }));
    expect(props.onPatch).toHaveBeenCalledWith({ zoom: 1.6 });
    fireEvent.click(screen.getByRole("button", { name: "缩小图片" }));
    expect(props.onPatch).toHaveBeenCalledWith({ zoom: 1.4 });
    expect((screen.getByRole("button", { name: "预览大图" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "预览大图" }));
    expect(props.onPreviewImage).not.toHaveBeenCalled();
  });

  it("renders page-level actions when the whole page is selected", () => {
    const props = baseProps();
    render(<CarouselQuickToolbar {...props} pageSelected block={null} />);
    fireEvent.click(screen.getByRole("button", { name: /文字/ }));
    fireEvent.click(screen.getByRole("button", { name: /图片/ }));
    fireEvent.click(screen.getByRole("button", { name: /AI 重排/ }));
    expect(props.onAddText).toHaveBeenCalled();
    expect(props.onAddImage).toHaveBeenCalled();
    expect(props.onAiEdit).toHaveBeenCalled();
  });

  it("never overlaps a tall block when the toolbar cannot fit above or below", () => {
    const props = baseProps();
    const block = textBlock({ text: "长文", x: 0, y: 0, width: 300, height: 1300, fontSize: 32, fontWeight: 500, align: "left", color: "#11141a" });
    render(<CarouselQuickToolbar {...props} block={block} scale={0.4} pageWidth={432} pageHeight={540} />);
    const toolbar = screen.getByRole("toolbar", { name: "选中元素快捷操作" });
    const top = Number.parseFloat(toolbar.style.top);
    expect(top).toBeLessThanOrEqual(block.y * 0.4 - 36);
  });
});
