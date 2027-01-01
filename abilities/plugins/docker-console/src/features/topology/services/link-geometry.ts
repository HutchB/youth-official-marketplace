import { getSmoothStepPath, getStraightPath, Position, type Rect, type XYPosition } from "@xyflow/react";
import type { LinkFlowEdge } from "./topology-flow";

export interface LinkGeometry {
	path: string;
	/** How far to shift the planned route, when both ends moved together. */
	offset: XYPosition;
	planned: boolean;
}

/** Closer than this, a link leaves from the top or bottom instead of squeezing between the sides. */
const SIDE_CLEARANCE = 24;
/** Closer than this in both directions, a bent link would only loop around itself. */
const BEND_CLEARANCE = 24;

function facingEnds(source: Rect, target: Rect) {
	const sourceMiddle = { x: source.x + source.width / 2, y: source.y + source.height / 2 };
	const targetMiddle = { x: target.x + target.width / 2, y: target.y + target.height / 2 };
	if (target.x - (source.x + source.width) >= SIDE_CLEARANCE) {
		return {
			sourceX: source.x + source.width,
			sourceY: sourceMiddle.y,
			sourcePosition: Position.Right,
			targetX: target.x,
			targetY: targetMiddle.y,
			targetPosition: Position.Left,
		};
	}
	if (source.x - (target.x + target.width) >= SIDE_CLEARANCE) {
		return {
			sourceX: source.x,
			sourceY: sourceMiddle.y,
			sourcePosition: Position.Left,
			targetX: target.x + target.width,
			targetY: targetMiddle.y,
			targetPosition: Position.Right,
		};
	}
	return targetMiddle.y >= sourceMiddle.y
		? {
				sourceX: sourceMiddle.x,
				sourceY: source.y + source.height,
				sourcePosition: Position.Bottom,
				targetX: targetMiddle.x,
				targetY: target.y,
				targetPosition: Position.Top,
			}
		: {
				sourceX: sourceMiddle.x,
				sourceY: source.y,
				sourcePosition: Position.Top,
				targetX: targetMiddle.x,
				targetY: target.y + target.height,
				targetPosition: Position.Bottom,
			};
}

/** The planned route while it still fits, otherwise a direct link between the sides that face each other. */
export function linkGeometry(data: NonNullable<LinkFlowEdge["data"]>, source: Rect, target: Rect): LinkGeometry {
	const offset = { x: source.x - data.sourceOrigin.x, y: source.y - data.sourceOrigin.y };
	const drift = Math.hypot(target.x - data.targetOrigin.x - offset.x, target.y - data.targetOrigin.y - offset.y);
	if (drift < 0.5) return { path: data.route, offset, planned: true };
	const ends = facingEnds(source, target);
	const gap = Math.max(
		target.x - (source.x + source.width),
		source.x - (target.x + target.width),
		target.y - (source.y + source.height),
		source.y - (target.y + target.height),
	);
	const [path] = gap < BEND_CLEARANCE ? getStraightPath(ends) : getSmoothStepPath({ ...ends, borderRadius: 6 });
	return { path, offset: { x: 0, y: 0 }, planned: false };
}
