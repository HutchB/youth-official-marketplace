import { type Dimensions, useReactFlow, useStore } from "@xyflow/react";
import { useEffect, useRef } from "react";
import { readableViewport } from "../services/readable-viewport";

/** Set the first view once there is something to show, and again when the filter changes. Live updates never move the canvas. */
export function useReadableViewport(bounds: Dimensions | null, resetKey: string): void {
	const { setViewport, viewportInitialized } = useReactFlow();
	const width = useStore((state) => state.width);
	const height = useStore((state) => state.height);
	const applied = useRef<string | null>(null);

	useEffect(() => {
		if (!viewportInitialized || !bounds || width <= 0 || height <= 0 || applied.current === resetKey) return;
		applied.current = resetKey;
		void setViewport(readableViewport(bounds, { width, height }));
	}, [bounds, height, resetKey, setViewport, viewportInitialized, width]);
}
