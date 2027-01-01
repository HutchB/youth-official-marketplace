import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ContainerSummary, StatsSample } from "../domain/docker-types";
import { TopologyPage } from "../features/topology/components/topology-page";
import { linkGeometry } from "../features/topology/services/link-geometry";
import { readableViewport } from "../features/topology/services/readable-viewport";
import {
	applyDraggedPositions,
	buildTopologyFlow,
	type TopologyFlow,
	type TopologyFlowNode,
} from "../features/topology/services/topology-flow";
import { relatedElements } from "../features/topology/services/topology-relation";
import {
	ALL_PROJECTS,
	layoutTopology,
	visibleContainers,
	type TopologyLayout,
} from "../features/topology/services/topology-layout";
import { hasTraffic, networkTrafficRates } from "../features/topology/services/topology-traffic";
import { container, id as fakeId } from "./fake-docker";
import { DockerWorkspace } from "../features/workspace/components/docker-workspace";
import { createHost, HostFrame, type Host } from "./host-double";

const hosts: Host[] = [];
const openHost = async (...input: Parameters<typeof createHost>): Promise<Host> => {
	const host = createHost(...input);
	hosts.push(host);
	await host.ready();
	return host;
};
afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
	for (const host of hosts.splice(0)) host.deck.dispose();
});

const summary = (name: string, changes: Partial<ContainerSummary> = {}): ContainerSummary => ({
	id: fakeId(name),
	name,
	image: `${name}:latest`,
	imageId: `sha256:${fakeId(name)}`,
	command: "run",
	createdAt: "2026-12-01T00:00:00Z",
	state: "running",
	health: null,
	healthLog: [],
	healthFailingStreak: 0,
	exitCode: 0,
	oomKilled: false,
	error: "",
	startedAt: null,
	finishedAt: null,
	restartCount: 0,
	restartPolicy: "no",
	memoryLimitBytes: 0,
	cpuLimit: 0,
	privileged: false,
	networkMode: "bridge",
	tty: false,
	ports: [],
	mounts: [],
	networks: [{ name: "bridge", ipAddress: null, aliases: [] }],
	labels: {},
	compose: null,
	...changes,
});

const compose = (
	project: string,
	service: string,
	dependsOn: string[] = [],
): NonNullable<ContainerSummary["compose"]> => ({
	project,
	service,
	workingDir: null,
	configFiles: [],
	environmentFiles: [],
	dependsOn,
});

const network = (name: string): ContainerSummary["networks"] => [{ name, ipAddress: null, aliases: [] }];

const layoutShop = (): ContainerSummary[] => [
	summary("shop-web-1", {
		compose: compose("shop", "web", ["cache"]),
		networks: [...network("shop_front"), ...network("shop_data")],
		ports: [{ containerPort: 8080, protocol: "tcp", hostPort: 38080, hostIp: "127.0.0.1" }],
	}),
	summary("shop-cache-1", { compose: compose("shop", "cache"), networks: network("shop_data") }),
	summary("shop-worker-1", {
		compose: compose("shop", "worker"),
		networks: network("shop_data"),
		mounts: [{ type: "volume", name: "shop_cache_data", source: "/v", destination: "/data", readOnly: false }],
	}),
];

const demoProject = (): ContainerSummary[] => [
	summary("vdc-demo-web-1", {
		compose: compose("vdc-demo", "web", ["cache"]),
		networks: [...network("vdc-demo_front"), ...network("vdc-demo_data")],
	}),
	summary("vdc-demo-cache-1", { compose: compose("vdc-demo", "cache"), networks: network("vdc-demo_data") }),
	summary("vdc-demo-crasher-1", {
		state: "restarting",
		compose: compose("vdc-demo", "crasher", ["cache"]),
		networks: network("vdc-demo_data"),
	}),
	summary("vdc-demo-hog-1", { compose: compose("vdc-demo", "hog"), networks: network("vdc-demo_front") }),
	summary("vdc-demo-sick-1", {
		health: "unhealthy",
		compose: compose("vdc-demo", "sick"),
		networks: network("vdc-demo_front"),
	}),
];

const crossingShop = (): ContainerSummary[] => [
	summary("p-app", {
		compose: compose("p", "app", ["api", "db"]),
		mounts: [{ type: "volume", name: "shared", source: "/v", destination: "/app", readOnly: false }],
	}),
	summary("p-web", { compose: compose("p", "web", ["api", "db"]) }),
	summary("p-cache", { compose: compose("p", "cache", ["db"]) }),
	summary("p-api", {
		compose: compose("p", "api", ["db"]),
		ports: [{ containerPort: 3000, protocol: "tcp", hostPort: 13000, hostIp: "127.0.0.1" }],
	}),
	summary("p-db", {
		compose: compose("p", "db"),
		mounts: [{ type: "volume", name: "shared", source: "/v", destination: "/db", readOnly: false }],
	}),
];

const crossGroup = (): ContainerSummary[] => [
	summary("alpha-one", {
		compose: compose("alpha", "one"),
		networks: network("shared_net"),
		mounts: [{ type: "volume", name: "shared_vol", source: "/v", destination: "/data", readOnly: false }],
	}),
	summary("alpha-two", { compose: compose("alpha", "two") }),
	summary("beta-one", {
		compose: compose("beta", "one"),
		networks: network("shared_net"),
		mounts: [{ type: "volume", name: "shared_vol", source: "/v", destination: "/data", readOnly: false }],
	}),
	summary("beta-two", { compose: compose("beta", "two") }),
];

const sample = (at: number, extra: Partial<StatsSample> = {}): StatsSample => ({
	at,
	cpuPercent: 0,
	memoryBytes: 0,
	memoryLimitBytes: 0,
	networkRxBytes: 0,
	networkTxBytes: 0,
	blockReadBytes: 0,
	blockWriteBytes: 0,
	pids: 1,
	...extra,
});

interface Point {
	x: number;
	y: number;
}
interface Rect {
	x: number;
	y: number;
	width: number;
	height: number;
}

function pathPoints(path: string): Point[] {
	const points: Point[] = [];
	for (const match of path.matchAll(/[ML]\s+(-?[\d.]+)\s+(-?[\d.]+)/gu)) {
		points.push({ x: Number(match[1]), y: Number(match[2]) });
	}
	return points;
}

function segmentHitsRect(from: Point, to: Point, rect: Rect, margin = 0.5): boolean {
	const left = rect.x + margin;
	const right = rect.x + rect.width - margin;
	const top = rect.y + margin;
	const bottom = rect.y + rect.height - margin;
	if (Math.abs(from.y - to.y) < 0.01) {
		const y = from.y;
		if (y <= top || y >= bottom) return false;
		const minX = Math.min(from.x, to.x);
		const maxX = Math.max(from.x, to.x);
		return maxX > left && minX < right;
	}
	if (Math.abs(from.x - to.x) < 0.01) {
		const x = from.x;
		if (x <= left || x >= right) return false;
		const minY = Math.min(from.y, to.y);
		const maxY = Math.max(from.y, to.y);
		return maxY > top && minY < bottom;
	}
	// Diagonal safety for any future curve: sample points along the segment.
	for (let step = 1; step < 20; step += 1) {
		const x = from.x + ((to.x - from.x) * step) / 20;
		const y = from.y + ((to.y - from.y) * step) / 20;
		if (x > left && x < right && y > top && y < bottom) return true;
	}
	return false;
}

function assertPathAvoids(path: string, rects: readonly Rect[], where: string): void {
	const points = pathPoints(path);
	expect(points.length, `${where}: no points in path`).toBeGreaterThanOrEqual(2);
	for (let index = 0; index < points.length - 1; index += 1) {
		for (const rect of rects) {
			expect(
				segmentHitsRect(points[index]!, points[index + 1]!, rect),
				`${where}: segment ${index} hits ${JSON.stringify(rect)}`,
			).toBe(false);
		}
	}
}

function assertLayoutEdgesAvoidNodes(layout: TopologyLayout): void {
	for (const edge of layout.edges) {
		const blockers: Rect[] = layout.nodes
			.filter((node) => node.id !== edge.from && node.id !== edge.to)
			.map((node) => ({ x: node.x, y: node.y, width: node.width, height: node.height }));
		assertPathAvoids(edge.path, blockers, `edge ${edge.id}`);
		assertPathAvoids(
			edge.path,
			layout.ports.map((port) => ({ x: port.x, y: port.y, width: port.width, height: port.height })),
			`edge ${edge.id} ports`,
		);
	}
	const nodeRects: Rect[] = layout.nodes.map((node) => ({
		x: node.x,
		y: node.y,
		width: node.width,
		height: node.height,
	}));
	for (const bridge of layout.bridges) assertPathAvoids(bridge.path, nodeRects, `bridge ${bridge.id}`);
	for (const bus of layout.buses) {
		for (const lane of bus.lanes) {
			assertPathAvoids(
				`M ${lane.x} ${lane.yTop} L ${lane.x} ${lane.yBottom}`,
				nodeRects.map((rect) => ({ ...rect, x: rect.x - 6, width: rect.width + 12 })),
				`lane ${bus.id}`,
			);
		}
	}
}

describe("topology layout", () => {
	it("puts dependencies to the right and is deterministic", () => {
		const containers = layoutShop();
		const layout = layoutTopology(containers);
		const web = layout.nodes.find((node) => node.container.name === "shop-web-1")!;
		const cache = layout.nodes.find((node) => node.container.name === "shop-cache-1")!;
		expect(web.layer).toBe(0);
		expect(cache.layer).toBe(1);
		expect(web.x).toBeLessThan(cache.x);
		expect(layout.edges.some((edge) => edge.kind === "depends" && edge.from === web.id && edge.to === cache.id)).toBe(
			true,
		);
		expect(JSON.stringify(layoutTopology(containers))).toBe(JSON.stringify(layout));
	});

	it("breaks dependency cycles without looping", () => {
		const containers = [
			summary("a", { compose: compose("loop", "a", ["b"]) }),
			summary("b", { compose: compose("loop", "b", ["a"]) }),
			summary("c", { compose: compose("loop", "c", ["b"]) }),
		];
		const layout = layoutTopology(containers);
		expect(layout.nodes).toHaveLength(3);
		for (const node of layout.nodes) {
			expect(Number.isFinite(node.x)).toBe(true);
			expect(Number.isFinite(node.y)).toBe(true);
		}
		expect(layout.edges).toHaveLength(3);
	});

	it("routes every edge around non-endpoint nodes and port pills", () => {
		const layout = layoutTopology(crossingShop());
		expect(layout.edges.length).toBeGreaterThan(3);
		expect(layout.ports.length).toBe(1);
		assertLayoutEdgesAvoidNodes(layout);
	});

	it("routes cross-group volume edges and network bridges outside groups", () => {
		const layout = layoutTopology(crossGroup());
		expect(layout.edges.some((edge) => edge.kind === "volume")).toBe(true);
		expect(layout.bridges.some((bridge) => bridge.network === "shared_net")).toBe(true);
		assertLayoutEdgesAvoidNodes(layout);
	});

	it("puts each network on its own lane beside the column and taps only member nodes", () => {
		const layout = layoutTopology(demoProject());
		const byName = new Map(layout.nodes.map((node) => [node.container.name, node] as const));
		const front = layout.buses.find((bus) => bus.network === "vdc-demo_front")!;
		const data = layout.buses.find((bus) => bus.network === "vdc-demo_data")!;
		expect(front.label).toBe("front");
		expect(data.label).toBe("data");
		const names = (bus: typeof front) =>
			bus.taps.map((tap) => layout.nodes.find((node) => node.id === tap.nodeId)!.container.name).sort();
		expect(names(front)).toEqual(["vdc-demo-hog-1", "vdc-demo-sick-1", "vdc-demo-web-1"]);
		expect(names(data)).toEqual(["vdc-demo-cache-1", "vdc-demo-crasher-1", "vdc-demo-web-1"]);
		for (const bus of [front, data]) {
			for (const tap of bus.taps) {
				const node = byName.get(layout.nodes.find((item) => item.id === tap.nodeId)!.container.name)!;
				expect(tap.fromX).toBe(node.x + node.width);
				expect(tap.toX).toBeGreaterThan(tap.fromX);
				expect(bus.lanes.some((lane) => lane.x === tap.toX && tap.y >= lane.yTop && tap.y <= lane.yBottom)).toBe(true);
			}
		}
		// Lanes never run through a node; they live in the lane strip right of the column.
		for (const node of layout.nodes) {
			for (const lane of [...front.lanes, ...data.lanes]) {
				expect(lane.x > node.x + node.width || lane.x < node.x).toBe(true);
			}
		}
		expect(layout.edges.filter((edge) => edge.kind === "depends")).toHaveLength(2);
	});

	it("links containers that share a volume", () => {
		const mount = (destination: string) => [
			{ type: "volume", name: "shared", source: "/v", destination, readOnly: false },
		];
		const containers = [
			summary("a", { compose: compose("p", "a"), mounts: mount("/a") }),
			summary("b", { compose: compose("p", "b"), mounts: mount("/b") }),
		];
		const edges = layoutTopology(containers).edges.filter((edge) => edge.kind === "volume");
		expect(edges).toHaveLength(1);
		expect(edges[0]!.label).toBe("shared");
	});

	it("puts published ports in a gutter left of their own container", () => {
		const layout = layoutTopology(layoutShop());
		const web = layout.nodes.find((node) => node.container.name === "shop-web-1")!;
		expect(layout.ports).toHaveLength(1);
		const port = layout.ports[0]!;
		expect(port.hostPort).toBe(38080);
		expect(port.containerPort).toBe(8080);
		expect(port.containerId).toBe(web.id);
		expect(port.x + port.width).toBeLessThan(web.x);
		expect(web.x - (port.x + port.width)).toBe(40);
		expect(port.y).toBeGreaterThanOrEqual(web.y + 14);
	});

	it("shows active and problematic containers by default and everything when asked", () => {
		const containers = [
			summary("running", { state: "running" }),
			summary("old", { state: "exited", exitCode: 0 }),
			summary("failed", { state: "exited", exitCode: 1 }),
			summary("dead", { state: "running", oomKilled: true }),
			summary("other", { state: "exited", exitCode: 0, compose: compose("other", "api") }),
		];
		expect(visibleContainers(containers, { showAll: false, project: ALL_PROJECTS }).map((item) => item.name)).toEqual([
			"dead",
			"running",
		]);
		expect(visibleContainers(containers, { showAll: true, project: ALL_PROJECTS })).toHaveLength(5);
		expect(visibleContainers(containers, { showAll: true, project: "other" }).map((item) => item.name)).toEqual([
			"other",
		]);
	});

	it("orders problem projects first", () => {
		const containers = [
			summary("alpha-one", { compose: compose("alpha", "one") }),
			summary("zeta-one", { health: "unhealthy", compose: compose("zeta", "one") }),
		];
		expect(layoutTopology(containers).groups.map((group) => group.project)).toEqual(["zeta", "alpha"]);
	});
});

const flowOf = (containers: ContainerSummary[]): TopologyFlow => buildTopologyFlow(layoutTopology(containers));
const nodeNamed = (flow: TopologyFlow, name: string): TopologyFlowNode =>
	flow.nodes.find(
		(node) =>
			(node.type === "container" && node.data.node.container.name === name) ||
			(node.type === "network" && node.data.bus.label === name) ||
			(node.type === "project" && node.data.group.project === name),
	)!;
const absolute = (nodes: readonly TopologyFlowNode[], id: string): Rect => {
	const node = nodes.find((candidate) => candidate.id === id)!;
	const parent = node.parentId ? absolute(nodes, node.parentId) : { x: 0, y: 0 };
	return { x: parent.x + node.position.x, y: parent.y + node.position.y, width: node.width!, height: node.height! };
};

describe("topology flow", () => {
	it("nests containers and networks in their project and ports in their container, at the planned places", () => {
		const layout = layoutTopology(layoutShop());
		const { nodes } = buildTopologyFlow(layout);
		for (const [index, node] of nodes.entries()) {
			if (node.parentId) expect(nodes.findIndex((candidate) => candidate.id === node.parentId)).toBeLessThan(index);
		}
		for (const planned of layout.nodes)
			expect(absolute(nodes, planned.id)).toMatchObject({ x: planned.x, y: planned.y });
		for (const port of layout.ports) {
			expect(absolute(nodes, `port:${port.id}`)).toMatchObject({ x: port.x, y: port.y });
			expect(nodes.find((node) => node.id === `port:${port.id}`)!.parentId).toBe(port.containerId);
		}
		expect(new Set(nodes.map((node) => node.id)).size).toBe(nodes.length);
	});

	it("links every member to its network, along routes that avoid other containers", () => {
		const flow = flowOf(demoProject());
		const data = nodeNamed(flow, "data");
		const links = flow.edges.filter((edge) => edge.target === data.id);
		expect(links.map((edge) => edge.ariaLabel).sort()).toEqual([
			"vdc-demo-cache-1 → data",
			"vdc-demo-crasher-1 → data",
			"vdc-demo-web-1 → data",
		]);
		for (const edge of flow.edges) {
			const others = flow.nodes
				.filter((node) => node.type === "container" && node.id !== edge.source && node.id !== edge.target)
				.map((node) => absolute(flow.nodes, node.id));
			assertPathAvoids(edge.data!.route, others, edge.id);
		}
	});

	it("keeps every link between existing nodes, across projects too", () => {
		for (const containers of [layoutShop(), demoProject(), crossingShop(), crossGroup()]) {
			const flow = flowOf(containers);
			const ids = new Set(flow.nodes.map((node) => node.id));
			for (const edge of flow.edges) expect(ids.has(edge.source) && ids.has(edge.target), edge.id).toBe(true);
			expect(new Set(flow.edges.map((edge) => edge.id)).size).toBe(flow.edges.length);
		}
	});

	it("grows the project around a dragged container and leaves the other nodes untouched", () => {
		const flow = flowOf(demoProject());
		const cache = nodeNamed(flow, "vdc-demo-cache-1");
		const project = nodeNamed(flow, "vdc-demo");
		const nodes = applyDraggedPositions(flow.nodes, { [cache.id]: { x: 2_000, y: 900 } });
		const grown = nodes.find((node) => node.id === project.id)!;
		expect(grown.width).toBeGreaterThanOrEqual(2_000 + cache.width!);
		expect(grown.height).toBeGreaterThanOrEqual(900 + cache.height!);
		expect(grown.handles![0]!.x).toBe(grown.width);
		expect(
			nodes
				.filter((node, index) => node !== flow.nodes[index])
				.map((node) => node.id)
				.sort(),
		).toEqual([cache.id, project.id].sort());
		expect(applyDraggedPositions(flow.nodes, {}).every((node, index) => node === flow.nodes[index])).toBe(true);
	});

	it("follows the planned route until the two ends move apart", () => {
		const flow = flowOf(layoutShop());
		const edge = flow.edges.find((candidate) => candidate.data?.kind === "depends")!;
		const source = absolute(flow.nodes, edge.source);
		const target = absolute(flow.nodes, edge.target);
		const shifted = (rect: Rect, x: number, y: number): Rect => ({ ...rect, x: rect.x + x, y: rect.y + y });
		expect(linkGeometry(edge.data!, source, target)).toEqual({
			path: edge.data!.route,
			offset: { x: 0, y: 0 },
			planned: true,
		});
		expect(linkGeometry(edge.data!, shifted(source, 30, -20), shifted(target, 30, -20))).toEqual({
			path: edge.data!.route,
			offset: { x: 30, y: -20 },
			planned: true,
		});

		const right = linkGeometry(edge.data!, source, shifted(target, 0, 200));
		expect(right.planned).toBe(false);
		expect(right.path.startsWith(`M${source.x + source.width} ${source.y + source.height / 2}`)).toBe(true);
		const left = linkGeometry(edge.data!, source, { ...target, x: source.x - target.width - 100 });
		expect(left.path.startsWith(`M${source.x} ${source.y + source.height / 2}`)).toBe(true);
		const below = linkGeometry(edge.data!, source, { ...target, x: source.x, y: source.y + 200 });
		expect(below.path.startsWith(`M${source.x + source.width / 2} ${source.y + source.height}`)).toBe(true);
		expect(
			linkGeometry(edge.data!, source, { ...target, x: source.x, y: source.y + source.height + 2 }).path,
		).not.toContain("Q");
	});

	it("lights up a container's links and network neighbors, or a network's members", () => {
		const flow = flowOf(demoProject());
		const names = (ids: ReadonlySet<string>) =>
			flow.nodes
				.flatMap((node) => (node.type === "container" && ids.has(node.id) ? [node.data.node.container.name] : []))
				.sort();
		const front = relatedElements(flow, nodeNamed(flow, "front").id)!;
		expect(names(front.nodes)).toEqual(["vdc-demo-hog-1", "vdc-demo-sick-1", "vdc-demo-web-1"]);
		expect(
			[...front.edges].every((id) => flow.edges.find((edge) => edge.id === id)!.data!.network === "vdc-demo_front"),
		).toBe(true);
		const cache = relatedElements(flow, nodeNamed(flow, "vdc-demo-cache-1").id)!;
		expect(names(cache.nodes)).toEqual(["vdc-demo-cache-1", "vdc-demo-crasher-1", "vdc-demo-web-1"]);
		expect(cache.nodes.has(nodeNamed(flow, "front").id)).toBe(false);
		expect(relatedElements(flow, null)).toBeNull();
		expect(relatedElements(flow, "gone")).toBeNull();
	});
});

describe("first view and traffic", () => {
	it("starts readable at the top-left when the graph does not fit, and centered when it does", () => {
		const large = readableViewport({ width: 1400, height: 1000 }, { width: 1000, height: 700 });
		expect(large).toEqual({ x: 24, y: 24, zoom: 0.9 });
		const small = readableViewport({ width: 300, height: 200 }, { width: 1000, height: 700 });
		expect(small.zoom).toBe(1.15);
		expect(small.x).toBeCloseTo((1000 - 300 * 1.15) / 2);
		expect(small.y).toBeCloseTo((700 - 200 * 1.15) / 2);
	});

	it("measures traffic from the last two samples and ignores counter resets", () => {
		const rates = networkTrafficRates(
			new Map<string, StatsSample[]>([
				[
					"a",
					[
						sample(0, { networkRxBytes: 0, networkTxBytes: 0 }),
						sample(2_000, { networkRxBytes: 4_000, networkTxBytes: 2_000 }),
					],
				],
				[
					"b",
					[
						sample(0, { networkRxBytes: 5_000, networkTxBytes: 0 }),
						sample(2_000, { networkRxBytes: 100, networkTxBytes: 0 }),
					],
				],
			]),
		);
		expect(rates.get("a")).toBeCloseTo(3_000);
		expect(rates.get("b")).toBeUndefined();
		expect(hasTraffic(rates, "a")).toBe(true);
		expect(hasTraffic(rates, "b")).toBe(false);
	});
});

const renderTopology = (host: Host, containerName?: string) =>
	render(
		<HostFrame>
			<TopologyPage
				deck={host.deck}
				params={{ tab: "topology", ...(containerName ? { container: containerName } : {}) }}
			/>
		</HostFrame>,
	);

const shop = () => [
	container("shop-web-1", {
		project: "shop",
		service: "web",
		dependsOn: "cache",
		networks: ["shop_front", "shop_data"],
		ports: { "8080/tcp": [{ HostIp: "127.0.0.1", HostPort: "38080" }] },
	}),
	container("shop-cache-1", { project: "shop", service: "cache", networks: ["shop_data"] }),
	container("shop-worker-1", {
		project: "shop",
		service: "worker",
		networks: ["shop_data"],
		mounts: [{ Type: "volume", Name: "shop_cache_data", Source: "/v", Destination: "/data", RW: true }],
	}),
];

describe("topology page", () => {
	it("shows a loading line until containers arrive", () => {
		const host = createHost([]);
		hosts.push(host);
		renderTopology(host);
		expect(screen.getByText("正在读取容器…")).toBeTruthy();
	});

	it("renders nodes with state and CPU, and selects a container into the address", async () => {
		const host = await openHost(shop());
		act(() => {
			host.deck.store.state.update((state) => ({
				...state,
				stats: new Map([[host.deck.store.find("shop-web-1")!.id, [sample(1, { cpuPercent: 4.5 })]]]),
			}));
		});
		renderTopology(host);
		const node = screen.getByRole("button", { name: /shop-web-1.*运行中.*4\.5%/ });
		// Not userEvent: its mouse events have no `view`, which the drag handling of React Flow reads.
		fireEvent.click(node);
		expect(host.ui.openWorkspaceView).toHaveBeenLastCalledWith("docker", {
			params: { tab: "topology", container: "shop-web-1" },
		});
	});

	it("shows the selected container summary and jumps to its detail page", async () => {
		const host = await openHost(shop());
		renderTopology(host, "shop-web-1");
		const panel = screen.getByRole("complementary", { name: "shop-web-1" });
		expect(within(panel).getByText("shop / web")).toBeTruthy();
		expect(within(panel).getByText(/127\.0\.0\.1:38080 → 8080\/tcp/)).toBeTruthy();
		expect(within(panel).getByText("cache")).toBeTruthy();
		await userEvent.click(within(panel).getByRole("button", { name: /打开容器详情/ }));
		expect(host.ui.openWorkspaceView).toHaveBeenLastCalledWith("docker", {
			params: { tab: "containers", container: "shop-web-1" },
		});
		await userEvent.click(within(panel).getByRole("button", { name: "取消选择" }));
		expect(host.ui.openWorkspaceView).toHaveBeenLastCalledWith("docker", { params: { tab: "topology" } });
	});

	it("uses plain filter copy and visible plus and minus zoom icons", async () => {
		const host = await openHost(shop());
		renderTopology(host);
		expect(screen.getByRole("button", { name: "运行中和异常" })).toBeTruthy();
		expect(screen.getByRole("button", { name: "缩小" }).innerHTML).toContain("minus-circle-linear");
		expect(screen.getByRole("button", { name: "放大" }).innerHTML).toContain("add-circle-linear");
	});

	it("hides clean stopped containers until All is chosen", async () => {
		const host = await openHost([...shop(), container("old-job", { status: "exited", exitCode: 0 })]);
		renderTopology(host);
		expect(screen.queryByRole("button", { name: /old-job/ })).toBeNull();
		await userEvent.click(screen.getByRole("button", { name: "全部" }));
		expect(screen.getByRole("button", { name: /old-job/ })).toBeTruthy();
	});

	it("shows an empty state when nothing can be drawn", async () => {
		const host = await openHost([]);
		renderTopology(host);
		expect(screen.getByText("没有可以显示的容器")).toBeTruthy();
	});

	it("draws every link and keeps them through live updates", async () => {
		const host = await openHost(shop());
		const view = renderTopology(host);
		const links = () => view.container.querySelectorAll(".react-flow__edge-path").length;
		// One dependency, three members of shop_data, and one published port.
		expect(links()).toBe(5);
		await act(() => host.deck.store.refresh());
		expect(links()).toBe(5);
	});

	it("selects with the keyboard and clears with Escape", async () => {
		const host = await openHost(shop());
		renderTopology(host);
		screen.getByRole("button", { name: /shop-cache-1/ }).focus();
		await userEvent.keyboard("{Enter}");
		expect(host.ui.openWorkspaceView).toHaveBeenLastCalledWith("docker", {
			params: { tab: "topology", container: "shop-cache-1" },
		});
		await userEvent.keyboard("{Escape}");
		expect(host.ui.openWorkspaceView).toHaveBeenLastCalledWith("docker", { params: { tab: "topology" } });
	});

	it("shows the map only while part of the graph is off screen", async () => {
		const host = await openHost([container("solo", {})]);
		renderTopology(host);
		expect(screen.queryByRole("img", { name: "缩略图" })).toBeNull();
		const solo = host.deck.store.find("solo")!.id;
		act(() =>
			host.deck.topologyArrangement.set({ filterKey: "active|__all__", positions: { [solo]: { x: 3_000, y: 60 } } }),
		);
		expect(screen.getByRole("img", { name: "缩略图" })).toBeTruthy();
	});

	it("offers to restore the layout only after something was dragged, and only for that filter", async () => {
		const host = await openHost(shop());
		const view = renderTopology(host);
		const restore = () => screen.queryByRole("button", { name: "恢复自动布局" });
		expect(restore()).toBeNull();
		const cache = host.deck.store.find("shop-cache-1")!.id;
		act(() =>
			host.deck.topologyArrangement.set({ filterKey: "active|__all__", positions: { [cache]: { x: 700, y: 300 } } }),
		);
		const moved = (): string => view.container.querySelector<HTMLElement>(`[data-id="${cache}"]`)!.style.transform;
		const dragged = moved();
		await userEvent.click(screen.getByRole("button", { name: "全部" }));
		expect(restore()).toBeNull();
		expect(moved()).not.toBe(dragged);
		await userEvent.click(screen.getByRole("button", { name: "运行中和异常" }));
		expect(moved()).toBe(dragged);
		await userEvent.click(restore()!);
		expect(restore()).toBeNull();
		expect(moved()).not.toBe(dragged);
	});

	it("loads the page on demand inside the workspace", async () => {
		const host = await openHost(shop());
		render(
			<HostFrame>
				<DockerWorkspace deck={host.deck} params={{ tab: "topology" }} />
			</HostFrame>,
		);
		expect(await screen.findByRole("button", { name: /shop-web-1/ })).toBeTruthy();
	});
});
