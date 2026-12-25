/**
 * 每个测试文件跑之前先做全局兜底。
 *
 * jsdom 缺几个浏览器 API（指针捕获、滚动、ResizeObserver）；组件在挂载时会碰到它们。
 */
Object.assign(Element.prototype, {
    scrollIntoView: () => {},
    hasPointerCapture: () => false,
    setPointerCapture: () => {},
    releasePointerCapture: () => {},
});

globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
} as never;
