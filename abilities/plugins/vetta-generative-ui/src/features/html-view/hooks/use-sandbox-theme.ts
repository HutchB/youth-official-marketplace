import { type RefObject, useEffect, useState } from "react";
import { type HostPalette, themeMessage } from "../../../domain/html-document";

/**
 * Builds the sandbox document once from the first palette; later host theme switches are
 * pushed in with a `postMessage`, so the iframe keeps its state instead of reloading.
 */
export function useSandboxTheme(
    frameRef: RefObject<HTMLIFrameElement | null>,
    palette: HostPalette | null,
): HostPalette | null {
    const [basePalette, setBasePalette] = useState<HostPalette | null>(null);
    useEffect(() => {
        if (!palette) return;
        if (!basePalette) {
            setBasePalette(palette);
            return;
        }
        frameRef.current?.contentWindow?.postMessage(themeMessage(palette), "*");
    }, [palette, basePalette, frameRef]);
    return basePalette;
}