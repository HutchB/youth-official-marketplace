import { getViewportForBounds, type Dimensions, type Viewport } from "@xyflow/react";

export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 2.5;
/** Fitting never enlarges a small graph beyond this. */
export const MAX_FIT_ZOOM = 1.15;
export const READABLE_MIN_ZOOM = 0.9;
const PADDING = 24;

/**
 * First view: never zoomed out so far that names are unreadable. A graph larger than the canvas
 * starts at its top-left corner, where the layout puts the projects with problems.
 */
export function readableViewport(bounds: Dimensions, canvas: Dimensions): Viewport {
	const { x, y, zoom } = getViewportForBounds(
		{ x: 0, y: 0, ...bounds },
		canvas.width,
		canvas.height,
		READABLE_MIN_ZOOM,
		MAX_FIT_ZOOM,
		`${PADDING}px`,
	);
	return { zoom, x: Math.max(x, PADDING), y: Math.max(y, PADDING) };
}
