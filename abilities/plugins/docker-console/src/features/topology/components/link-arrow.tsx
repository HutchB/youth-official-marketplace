import type { ReactElement } from "react";

export const ARROW_MARKER_ID = "docker-console-topology-arrow";

/** The arrowhead takes the color of the line it ends. */
export function LinkArrow(): ReactElement {
	return (
		<svg aria-hidden="true" className="absolute size-0">
			<defs>
				<marker
					id={ARROW_MARKER_ID}
					viewBox="0 0 8 8"
					refX="7"
					refY="4"
					markerWidth="7"
					markerHeight="7"
					markerUnits="userSpaceOnUse"
					orient="auto-start-reverse"
				>
					<path d="M0 0.8 L7.2 4 L0 7.2 Z" fill="context-stroke" />
				</marker>
			</defs>
		</svg>
	);
}
