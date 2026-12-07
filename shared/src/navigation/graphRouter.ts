import type {
  ComputedRoute,
  DestinationId,
  EdgeMode,
  FloorSpec,
  GraphEdge,
  GraphNode,
  Language,
  LevelId,
  MapStep,
  StationDestination,
  StationGraph,
  StationLandmark,
} from '../types/navigation';

interface AdjEntry {
  to: string;
  edge: GraphEdge;
}

interface FloorSegment {
  level: LevelId;
  nodes: GraphNode[];
  transitionOut: {
    mode: EdgeMode;
    toLevel: LevelId;
  } | null;
}

const PREFIX_YOU_ARE_HERE: Record<Language, string> = {
  en: 'You are here: {place}',
  mr: 'तुम्ही येथे आहात: {place}',
  hi: 'आप यहाँ हैं: {place}',
};

const MODE_LABELS: Record<Language, Record<Exclude<EdgeMode, 'walk'>, string>> = {
  en: { lift: 'lift', escalator: 'escalator', stairs: 'stairs' },
  mr: { lift: 'लिफ्ट', escalator: 'एस्कॅलेटर', stairs: 'पायऱ्या' },
  hi: { lift: 'लिफ़्ट', escalator: 'एस्केलेटर', stairs: 'सीढ़ियाँ' },
};

function formatFloorTransitionStep(
  language: Language,
  isStart: boolean,
  startLocation: string,
  floorName: string,
  mode: Exclude<EdgeMode, 'walk'>,
  direction: 'up' | 'down',
  nextFloorName: string,
  walkedOnFloor: boolean,
): string {
  const modeLabel = MODE_LABELS[language][mode];
  if (language === 'mr') {
    const dir = direction === 'up' ? 'वर' : 'खाली';
    const prefix = isStart
      ? `${PREFIX_YOU_ARE_HERE.mr.replace('{place}', startLocation)} `
      : `${floorName} येथे, `;
    const walkPart = walkedOnFloor ? 'हिरव्या मार्गाने पुढे जा आणि ' : '';
    return `${prefix}${walkPart}${modeLabel} ने 1 मजला ${dir} (${nextFloorName}) जा.`;
  }
  if (language === 'hi') {
    const dir = direction === 'up' ? 'ऊपर' : 'नीचे';
    const prefix = isStart
      ? `${PREFIX_YOU_ARE_HERE.hi.replace('{place}', startLocation)} `
      : `${floorName} पर, `;
    const walkPart = walkedOnFloor ? 'हरे मार्ग पर चलें और ' : '';
    return `${prefix}${walkPart}${modeLabel} से 1 मंज़िल ${dir} (${nextFloorName}) जाएँ।`;
  }
  const dir = direction === 'up' ? 'up' : 'down';
  const prefix = isStart
    ? `${PREFIX_YOU_ARE_HERE.en.replace('{place}', startLocation)} `
    : `On ${floorName}, `;
  const walkPart = walkedOnFloor ? 'follow the green path and ' : '';
  return `${prefix}${walkPart}take the ${modeLabel} ${dir} 1 floor to ${nextFloorName}.`;
}

function formatArrivalStep(
  language: Language,
  isStart: boolean,
  startLocation: string,
  floorName: string,
  walkedOnFloor: boolean,
  arrivalInstruction: string,
): string {
  if (language === 'mr') {
    if (isStart) {
      const prefix = PREFIX_YOU_ARE_HERE.mr.replace('{place}', startLocation);
      return walkedOnFloor
        ? `${prefix} हिरव्या मार्गाने चाला. ${arrivalInstruction}`
        : `${prefix} ${arrivalInstruction}`;
    }
    return walkedOnFloor
      ? `${floorName} येथे हिरव्या मार्गाने चाला. ${arrivalInstruction}`
      : `${floorName} येथे: ${arrivalInstruction}`;
  }
  if (language === 'hi') {
    if (isStart) {
      const prefix = PREFIX_YOU_ARE_HERE.hi.replace('{place}', startLocation);
      return walkedOnFloor
        ? `${prefix} हरे मार्ग पर चलें। ${arrivalInstruction}`
        : `${prefix} ${arrivalInstruction}`;
    }
    return walkedOnFloor
      ? `${floorName} पर हरे मार्ग पर चलें। ${arrivalInstruction}`
      : `${floorName} पर: ${arrivalInstruction}`;
  }
  if (isStart) {
    const prefix = PREFIX_YOU_ARE_HERE.en.replace('{place}', startLocation);
    return walkedOnFloor
      ? `${prefix} Follow the green path. ${arrivalInstruction}`
      : `${prefix} ${arrivalInstruction}`;
  }
  return walkedOnFloor
    ? `On ${floorName}, follow the green path. ${arrivalInstruction}`
    : `On ${floorName}: ${arrivalInstruction}`;
}

export function buildAdjacency(edges: GraphEdge[], liftFirst: boolean): Map<string, AdjEntry[]> {
  const adj = new Map<string, AdjEntry[]>();
  const add = (from: string, to: string, edge: GraphEdge) => {
    const list = adj.get(from);
    if (list) list.push({ to, edge });
    else adj.set(from, [{ to, edge }]);
  };

  for (const edge of edges) {
    if (liftFirst && (edge.mode === 'stairs' || edge.mode === 'escalator')) {
      continue;
    }
    add(edge.from, edge.to, edge);
    if (edge.bidirectional !== false) {
      add(edge.to, edge.from, edge);
    }
  }
  return adj;
}

export interface DijkstraResult {
  nodeIds: string[];
  edges: GraphEdge[];
  totalCost: number;
}

export function runDijkstra(
  graph: StationGraph,
  startNodeId: string,
  goalNodeIds: string[],
  liftFirst: boolean,
): DijkstraResult | null {
  const goalSet = new Set(goalNodeIds);
  const adj = buildAdjacency(graph.edges, liftFirst);
  const dist = new Map<string, number>();
  const prevNode = new Map<string, string>();
  const prevEdge = new Map<string, GraphEdge>();
  const visited = new Set<string>();

  dist.set(startNodeId, 0);
  const queue = new Set<string>([startNodeId]);

  while (queue.size > 0) {
    let current: string | null = null;
    let bestDist = Infinity;
    for (const id of queue) {
      const d = dist.get(id) ?? Infinity;
      if (d < bestDist) {
        bestDist = d;
        current = id;
      }
    }
    if (!current || bestDist === Infinity) break;
    queue.delete(current);

    if (goalSet.has(current)) {
      const nodeIds: string[] = [];
      const edges: GraphEdge[] = [];
      let cursor: string | undefined = current;
      while (cursor) {
        nodeIds.unshift(cursor);
        const edge = prevEdge.get(cursor);
        if (edge) edges.unshift(edge);
        cursor = prevNode.get(cursor);
      }
      return { nodeIds, edges, totalCost: bestDist };
    }

    visited.add(current);
    for (const neighbor of adj.get(current) ?? []) {
      if (visited.has(neighbor.to)) continue;
      const alt = bestDist + neighbor.edge.cost;
      if (alt < (dist.get(neighbor.to) ?? Infinity)) {
        dist.set(neighbor.to, alt);
        prevNode.set(neighbor.to, current);
        prevEdge.set(neighbor.to, neighbor.edge);
        queue.add(neighbor.to);
      }
    }
  }

  return null;
}

function dedupePoints(points: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const pt of points) {
    const prev = out[out.length - 1];
    if (!prev || prev[0] !== pt[0] || prev[1] !== pt[1]) {
      out.push(pt);
    }
  }
  return out;
}

export class UnreachableRouteError extends Error {
  constructor(
    public readonly landmarkId: string,
    public readonly destinationId: string,
    public readonly liftFirst: boolean,
  ) {
    super(
      `No ${liftFirst ? 'lift-accessible ' : ''}route from "${landmarkId}" to "${destinationId}".`,
    );
    this.name = 'UnreachableRouteError';
  }
}

export function computeGraphRoute(
  graph: StationGraph,
  landmarkId: string,
  destinationId: DestinationId | string,
  liftFirst: boolean,
  language: Language = 'en',
): ComputedRoute {
  const landmark: StationLandmark =
    graph.landmarks.find((item) => item.id === landmarkId) ?? graph.landmarks[0];
  const destination: StationDestination | undefined = graph.destinations.find(
    (item) => item.id === destinationId,
  );
  if (!destination) {
    throw new UnreachableRouteError(landmark.id, destinationId, liftFirst);
  }

  const nodeById = new Map<string, GraphNode>(graph.nodes.map((node) => [node.id, node]));
  const floorByLevel = new Map<LevelId, FloorSpec>(
    graph.floors.map((floor) => [floor.level, floor]),
  );

  const path = runDijkstra(graph, landmark.nodeId, destination.goalNodeIds, liftFirst);
  if (!path) {
    throw new UnreachableRouteError(landmark.id, destination.id, liftFirst);
  }

  // Group contiguous nodes on the same floor into aligned floor segments.
  const segments: FloorSegment[] = [];
  for (let i = 0; i < path.nodeIds.length; i++) {
    const node = nodeById.get(path.nodeIds[i]);
    if (!node) continue;
    const prevSeg = segments[segments.length - 1];
    if (!prevSeg || prevSeg.level !== node.level) {
      if (prevSeg && i > 0) {
        const transitionEdge = path.edges[i - 1];
        prevSeg.transitionOut = {
          mode: transitionEdge?.mode ?? (liftFirst ? 'lift' : 'escalator'),
          toLevel: node.level,
        };
      }
      segments.push({ level: node.level, nodes: [node], transitionOut: null });
    } else {
      prevSeg.nodes.push(node);
    }
  }

  const routeId = `${destination.routeIdPrefix}-${liftFirst ? 'lift' : 'standard'}`;
  const locationText = landmark.plainLanguageLocation[language];
  const plainLanguageLocation = PREFIX_YOU_ARE_HERE[language].replace('{place}', locationText);

  const steps: string[] = [];
  const mapSteps: MapStep[] = [];

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const isStart = i === 0;
    const isLast = i === segments.length - 1;
    const curFloor = floorByLevel.get(seg.level);
    const floorName = curFloor?.plainName[language] ?? seg.level;
    const pathPoints = dedupePoints(seg.nodes.map((n) => [n.x, n.y]));
    const walkedOnFloor = pathPoints.length > 1;
    const pinNode = isStart
      ? seg.nodes[0]
      : isLast
        ? seg.nodes[seg.nodes.length - 1]
        : seg.nodes[0];

    mapSteps.push({
      station: graph.station.id,
      level: seg.level,
      pathId: `path-${routeId}`,
      pin: [pinNode.x, pinNode.y],
      ...(isStart ? { isStart: true } : {}),
      pathPoints,
    });

    if (seg.transitionOut) {
      const nextFloor = floorByLevel.get(seg.transitionOut.toLevel);
      const direction: 'up' | 'down' =
        (nextFloor?.rank ?? 0) > (curFloor?.rank ?? 0) ? 'up' : 'down';
      const transitionMode: Exclude<EdgeMode, 'walk'> =
        seg.transitionOut.mode === 'walk'
          ? liftFirst
            ? 'lift'
            : 'escalator'
          : seg.transitionOut.mode;
      steps.push(
        formatFloorTransitionStep(
          language,
          isStart,
          locationText,
          floorName,
          transitionMode,
          direction,
          nextFloor?.plainName[language] ?? seg.transitionOut.toLevel,
          walkedOnFloor,
        ),
      );
    } else {
      steps.push(
        formatArrivalStep(
          language,
          isStart,
          locationText,
          floorName,
          walkedOnFloor,
          destination.arrivalInstruction[language],
        ),
      );
    }
  }

  return {
    route: {
      detectedStation: graph.station.id,
      detectedLevel: landmark.level,
      detectedLandmarkId: landmark.id,
      plainLanguageLocation,
      routeId,
      steps,
      mapSteps,
      warning: destination.warning?.[language] ?? null,
      feederTip: destination.feederTip?.[language] ?? null,
    },
    mapSteps,
    edgeModes: path.edges.map((edge) => edge.mode),
    totalCost: path.totalCost,
    startLandmark: landmark,
    destination,
  };
}
