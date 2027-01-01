import { useTranslation } from "@vetta-org/plugin-sdk";
import { ReactFlowProvider, useReactFlow } from "@xyflow/react";
import { type ReactElement, useMemo, useState } from "react";
import type { ConsoleDeck, WorkspaceParams } from "../../../console-deck";
import { findContainer } from "../../../domain/docker-store";
import { EmptyState } from "../../../shared/components/empty-state";
import { useObservable } from "../../../shared/state/observable";
import { latestSamples } from "../../overview/services/system-metrics";
import { useDraggedPositions } from "../hooks/use-dragged-positions";
import { useReadableViewport } from "../hooks/use-readable-viewport";
import { MAX_FIT_ZOOM } from "../services/readable-viewport";
import { applyDraggedPositions, buildTopologyFlow } from "../services/topology-flow";
import { ALL_PROJECTS, layoutTopology, projectOptions, visibleContainers } from "../services/topology-layout";
import { networkTrafficRates } from "../services/topology-traffic";
import { TopologyCanvas } from "./topology-canvas";
import { TopologySidePanel } from "./topology-side-panel";
import { TopologyToolbar } from "./topology-toolbar";

const ZOOM_DURATION = 150;

export function TopologyPage(props: { deck: ConsoleDeck; params: WorkspaceParams }): ReactElement {
	return (
		<ReactFlowProvider>
			<TopologyView {...props} />
		</ReactFlowProvider>
	);
}

function TopologyView({ deck, params }: { deck: ConsoleDeck; params: WorkspaceParams }): ReactElement {
	const { t } = useTranslation();
	const snapshot = useObservable(deck.store.state);
	const [showAll, setShowAll] = useState(false);
	const [focus, setFocus] = useState<string>(ALL_PROJECTS);
	const [hoveredId, setHoveredId] = useState<string | null>(null);
	const { zoomIn, zoomOut, fitView } = useReactFlow();

	const containers = snapshot.containers;
	const projects = useMemo(() => projectOptions(containers), [containers]);
	const visible = useMemo(
		() => visibleContainers(containers, { showAll, project: focus }),
		[containers, showAll, focus],
	);
	const layout = useMemo(() => layoutTopology(visible), [visible]);
	const planned = useMemo(() => buildTopologyFlow(layout), [layout]);
	const filterKey = `${showAll ? "all" : "active"}|${focus}`;
	const dragged = useDraggedPositions(deck, filterKey);
	const flow = useMemo(
		() => ({ nodes: applyDraggedPositions(planned.nodes, dragged.positions), edges: planned.edges }),
		[planned, dragged.positions],
	);
	useReadableViewport(layout.nodes.length > 0 ? layout : null, filterKey);
	const latest = useMemo(() => latestSamples(snapshot.stats), [snapshot.stats]);
	const trafficRates = useMemo(() => networkTrafficRates(snapshot.stats), [snapshot.stats]);
	const selected = params.container ? findContainer(containers, params.container) : null;

	if (snapshot.status === "loading") {
		return (
			<div className="flex h-full items-center justify-center gap-2 text-[12px] text-muted-foreground">
				<span
					aria-hidden="true"
					className="icon-[solar--server-2-linear] size-5 opacity-50 motion-safe:animate-pulse"
				/>
				{t("topology.loading")}
			</div>
		);
	}

	const select = (id: string | null): void => {
		if (!id) {
			deck.open({ tab: "topology" });
			return;
		}
		const node = layout.nodes.find((candidate) => candidate.id === id);
		if (node) deck.open({ tab: "topology", container: node.container.name });
	};

	return (
		<div className="flex h-full min-h-0 flex-col">
			<TopologyToolbar
				showAll={showAll}
				onShowAllChange={setShowAll}
				focus={focus}
				onFocusChange={setFocus}
				projects={projects}
				visibleCount={layout.nodes.length}
				totalCount={containers.length}
				onZoomIn={() => void zoomIn({ duration: ZOOM_DURATION })}
				onZoomOut={() => void zoomOut({ duration: ZOOM_DURATION })}
				onFit={() => void fitView({ padding: "28px", maxZoom: MAX_FIT_ZOOM, duration: ZOOM_DURATION })}
				onRestore={Object.keys(dragged.positions).length > 0 ? dragged.reset : null}
			/>
			<div className="flex min-h-0 flex-1">
				<div className="relative min-w-0 flex-1">
					<TopologyCanvas
						flow={flow}
						latest={latest}
						trafficRates={trafficRates}
						selectedId={selected?.id ?? null}
						hoveredId={hoveredId}
						onHover={setHoveredId}
						onSelect={select}
						onNodesChange={dragged.onNodesChange}
					/>
					{layout.nodes.length === 0 ? (
						<div className="pointer-events-none absolute inset-0 flex items-center justify-center">
							<EmptyState
								icon="icon-[solar--server-2-linear]"
								title={t("topology.empty.title")}
								detail={t("topology.empty.detail")}
							/>
						</div>
					) : null}
				</div>
				<TopologySidePanel
					deck={deck}
					selected={selected}
					sample={selected ? (latest.get(selected.id) ?? null) : null}
					engine={snapshot.engine}
					layout={layout}
					onClear={() => deck.open({ tab: "topology" })}
				/>
			</div>
		</div>
	);
}
