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
  crossedFareGate: boolean;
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

const MODE_LABELS: Record<Language, Record<Exclude<EdgeMode, 'walk' | 'fare-gate'>, string>> = {
  en: { lift: 'lift', escalator: 'escalator', stairs: 'stairs' },
  mr: { lift: 'लिफ्ट', escalator: 'एस्कॅलेटर', stairs: 'पायऱ्या' },
  hi: { lift: 'लिफ़्ट', escalator: 'एस्केलेटर', stairs: 'सीढ़ियाँ' },
};

const FARE_GATE_PHRASE: Record<Language, string> = {
  en: 'scan your ticket or QR code at the fare gates',
  mr: 'तिकीट गेटवर तुमचे तिकीट किंवा QR कोड स्कॅन करा',
  hi: 'टिकट गेट पर अपना टिकट या QR कोड स्कैन करें',
};

function formatFloorTransitionStep(
  language: Language,
  isStart: boolean,
  startLocation: string,
  floorName: string,
  mode: Exclude<EdgeMode, 'walk' | 'fare-gate'>,
  direction: 'up' | 'down',
  nextFloorName: string,
  walkedOnFloor: boolean,
  crossedFareGate: boolean,
): string {
  const modeLabel = MODE_LABELS[language][mode];
  const gateText = crossedFareGate ? FARE_GATE_PHRASE[language] : '';

  if (language === 'mr') {
    const dir = direction === 'up' ? 'वर' : 'खाली';
    const prefix = isStart
      ? `${PREFIX_YOU_ARE_HERE.mr.replace('{place}', startLocation)} `
      : `${floorName} येथे, `;
    const walkPart = walkedOnFloor ? 'हिरव्या मार्गाने पुढे जा' : '';
    const midPart = [walkPart, gateText].filter(Boolean).join(', ');
    const joiner = midPart ? `${midPart} आणि ` : '';
    return `${prefix}${joiner}${modeLabel} ने 1 मजला ${dir} (${nextFloorName}) जा.`;
  }

  if (language === 'hi') {
    const dir = direction === 'up' ? 'ऊपर' : 'नीचे';
    const prefix = isStart
      ? `${PREFIX_YOU_ARE_HERE.hi.replace('{place}', startLocation)} `
      : `${floorName} पर, `;
    const walkPart = walkedOnFloor ? 'हरे मार्ग पर चलें' : '';
    const midPart = [walkPart, gateText].filter(Boolean).join(', ');
    const joiner = midPart ? `${midPart} और ` : '';
    return `${prefix}${joiner}${modeLabel} से 1 मंज़िल ${dir} (${nextFloorName}) जाएँ।`;
  }

  const dir = direction === 'up' ? 'up' : 'down';
  const prefix = isStart
    ? `${PREFIX_YOU_ARE_HERE.en.replace('{place}', startLocation)} `
    : `On ${floorName}, `;
  const walkPart = walkedOnFloor ? 'follow the green path' : '';
  const midPart = [walkPart, gateText].filter(Boolean).join(', ');
  const formattedMid =
    isStart && midPart ? midPart.charAt(0).toUpperCase() + midPart.slice(1) : midPart;
  const joiner = formattedMid ? `${formattedMid} and ` : '';
  return `${prefix}${joiner}take the ${modeLabel} ${dir} 1 floor to ${nextFloorName}.`;
}

function formatArrivalStep(
  language: Language,
  isStart: boolean,
  startLocation: string,
  floorName: string,
  walkedOnFloor: boolean,
  crossedFareGate: boolean,
  arrivalInstruction: string,
): string {
  const gateText = crossedFareGate ? FARE_GATE_PHRASE[language] : '';

  if (language === 'mr') {
    const prefix = isStart
      ? PREFIX_YOU_ARE_HERE.mr.replace('{place}', startLocation)
      : `${floorName} येथे`;
    const actions = [walkedOnFloor ? 'हिरव्या मार्गाने चाला' : '', gateText]
      .filter(Boolean)
      .join(', ');
    return actions
      ? `${prefix}${isStart ? ' ' : ' '}${actions}. ${arrivalInstruction}`
      : `${prefix}${isStart ? ' ' : ': '}${arrivalInstruction}`;
  }

  if (language === 'hi') {
    const prefix = isStart
      ? PREFIX_YOU_ARE_HERE.hi.replace('{place}', startLocation)
      : `${floorName} पर`;
    const actions = [walkedOnFloor ? 'हरे मार्ग पर चलें' : '', gateText].filter(Boolean).join(', ');
    return actions
      ? `${prefix} ${actions}। ${arrivalInstruction}`
      : `${prefix}${isStart ? ' ' : ': '}${arrivalInstruction}`;
  }

  const prefix = isStart
    ? PREFIX_YOU_ARE_HERE.en.replace('{place}', startLocation)
    : `On ${floorName}`;
  const actions = [walkedOnFloor ? 'follow the green path' : '', gateText]
    .filter(Boolean)
    .join(', ');
  if (actions) {
    const capActions = isStart ? actions.charAt(0).toUpperCase() + actions.slice(1) : actions;
    return isStart
      ? `${prefix} ${capActions}. ${arrivalInstruction}`
      : `${prefix}, ${actions}. ${arrivalInstruction}`;
  }
  return isStart ? `${prefix} ${arrivalInstruction}` : `${prefix}: ${arrivalInstruction}`;
}

export function buildAdjacency(edges: GraphEdge[], liftFirst: boolean): Map<string, AdjEntry[]> {
  const adj = new Map<string, AdjEntry[]>();
  const add = (from: string, to: string, edge: GraphEdge) => {
    const list = adj.get(from);
    if (list) list.push({ to, edge });
    else adj.set(from, [{ to, edge }]);
  };

  for (const edge of edges) {
    if (edge.operationalStatus === 'closed') {
      continue;
    }
    if (liftFirst && (!edge.accessible || edge.mode === 'stairs' || edge.mode === 'escalator')) {
      continue;
    }
    add(edge.from, edge.to, edge);
    if (edge.bidirectional) {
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
  destinationId: DestinationId,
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

  const segments: FloorSegment[] = [];
  for (let i = 0; i < path.nodeIds.length; i++) {
    const node = nodeById.get(path.nodeIds[i]);
    if (!node) continue;
    const incomingEdge = i > 0 ? path.edges[i - 1] : undefined;
    const prevSeg = segments[segments.length - 1];
    if (!prevSeg || prevSeg.level !== node.level) {
      if (prevSeg && incomingEdge) {
        prevSeg.transitionOut = {
          mode: incomingEdge.mode,
          toLevel: node.level,
        };
      }
      segments.push({
        level: node.level,
        nodes: [node],
        crossedFareGate: false,
        transitionOut: null,
      });
    } else {
      prevSeg.nodes.push(node);
      if (incomingEdge?.mode === 'fare-gate') {
        prevSeg.crossedFareGate = true;
      }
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
      const rawMode = seg.transitionOut.mode;
      const transitionMode: Exclude<EdgeMode, 'walk' | 'fare-gate'> =
        rawMode === 'walk' || rawMode === 'fare-gate'
          ? liftFirst
            ? 'lift'
            : 'escalator'
          : rawMode;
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
          seg.crossedFareGate,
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
          seg.crossedFareGate,
          destination.arrivalInstruction[language],
        ),
      );
    }
  }

  const crossedFareGate = path.edges.some((edge) => edge.mode === 'fare-gate');

  return {
    route: {
      detectedStation: graph.station.id,
      detectedLevel: landmark.level,
      detectedLandmarkId: landmark.id,
      plainLanguageLocation,
      routeId,
      crossedFareGate,
      steps,
      mapSteps,
      warning: destination.warning?.[language] ?? null,
      feederTip: destination.feederTip?.[language] ?? null,
    },
    mapSteps,
    edgeModes: path.edges.map((edge) => edge.mode),
    crossedFareGate,
    totalCost: path.totalCost,
    startLandmark: landmark,
    destination,
  };
}
