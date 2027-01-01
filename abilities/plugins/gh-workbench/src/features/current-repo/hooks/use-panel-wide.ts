import { useEffect, useRef, useState, type RefObject } from "react";

/**
 * Returns `{ ref, wide }`: attach `ref` to the panel root, and `wide` is true while the
 * panel sits inside Youth's full-view (maximized) activity panel.
 *
 * Youth's host does not expose `layout` on `useActivityTab()`, but marks the full-view
 * activity panel container with `data-activity-panel-full-view="true"`. Observing that
 * ancestor attribute means a manually widened docked panel keeps the single-column
 * layout, while toggling full view switches layouts without remounting the list.
 */
export function usePanelWide(): { ref: RefObject<HTMLDivElement | null>; wide: boolean } {
    const ref = useRef<HTMLDivElement | null>(null);
    const [wide, setWide] = useState(false);

    useEffect(() => {
        const element = ref.current;
        const doc = element?.ownerDocument;
        const MutationObserverCtor = doc?.defaultView?.MutationObserver;
        if (!element || !doc || !MutationObserverCtor) return;

        const recompute = () => {
            const next = element.closest('[data-activity-panel-full-view="true"]') !== null;
            setWide((previous) => (previous === next ? previous : next));
        };
        const observer = new MutationObserverCtor(recompute);
        observer.observe(doc.documentElement, {
            subtree: true,
            attributes: true,
            attributeFilter: ["data-activity-panel-full-view"],
        });
        recompute();

        return () => observer.disconnect();
    }, []);

    return { ref, wide };
}