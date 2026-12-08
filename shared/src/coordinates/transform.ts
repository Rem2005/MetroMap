import type { EdgeMode, FloorSpec, StationGraph } from '../types/navigation';

export interface WorldPointXZ {
  x: number;
  z: number;
}

export interface WorldPoint3D {
  x: number;
  y: number;
  z: number;
}

export interface FloorTransition3D {
  from: WorldPoint3D;
  to: WorldPoint3D;
  mode: EdgeMode;
}

export const DEFAULT_WORLD_WIDTH_METERS = 20;
export const DEFAULT_WORLD_DEPTH_METERS = 12.6;
export const ROUTE_Y_OFFSET_METERS = 0.45;

/**
 * Single source of truth for converting 2D floor SVG coordinates into 3D floor-slab world space.
 * Derives dimensions directly from FloorSpec.viewBox and FloorSpec.worldBounds.
 */
export function svgToWorldXZ(
  sx: number,
  sy: number,
  floor: Pick<FloorSpec, 'viewBox' | 'worldBounds'>,
): WorldPointXZ {
  const widthMeters = floor.worldBounds?.widthMeters ?? DEFAULT_WORLD_WIDTH_METERS;
  const depthMeters = floor.worldBounds?.depthMeters ?? DEFAULT_WORLD_DEPTH_METERS;
  const [vw, vh] = floor.viewBox;
  const nx = vw > 0 ? sx / vw - 0.5 : 0;
  const nz = vh > 0 ? sy / vh - 0.5 : 0;
  return {
    x: nx * widthMeters,
    z: nz * depthMeters,
  };
}

/**
 * Converts 2D floor SVG coordinates into full 3D world space using the floor's elevation.
 */
export function svgToWorld3D(
  sx: number,
  sy: number,
  floor: Pick<FloorSpec, 'viewBox' | 'worldBounds' | 'rank'>,
  yOffset = 0,
): WorldPoint3D {
  const { x, z } = svgToWorldXZ(sx, sy, floor);
  const baseElevation = floor.worldBounds?.elevationMeters ?? (floor.rank - 1) * 4;
  return {
    x,
    y: baseElevation + yOffset,
    z,
  };
}

/**
 * Finds the authoritative vertical transition edge between two adjacent floors in StationGraph
 * and projects both endpoints into 3D world space so 2D and 3D routes cannot drift apart.
 */
export function getGraphFloorTransition(
  graph: StationGraph,
  fromLevel: string,
  toLevel: string,
  liftFirst: boolean,
): FloorTransition3D | null {
  const floorByLevel = new Map(graph.floors.map((floor) => [floor.level, floor]));
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
  const fromFloor = floorByLevel.get(fromLevel);
  const toFloor = floorByLevel.get(toLevel);
  if (!fromFloor || !toFloor) return null;

  interface Candidate {
    fromNodeX: number;
    fromNodeY: number;
    toNodeX: number;
    toNodeY: number;
    mode: EdgeMode;
    cost: number;
    accessible: boolean;
  }

  const candidates: Candidate[] = [];
  for (const edge of graph.edges) {
    if (edge.operationalStatus === 'closed') continue;
    const fromNode = nodeById.get(edge.from);
    const toNode = nodeById.get(edge.to);
    if (!fromNode || !toNode) continue;

    const accessible = edge.accessible ?? (edge.mode !== 'stairs' && edge.mode !== 'escalator');
    if (liftFirst && !accessible) continue;

    if (fromNode.level === fromLevel && toNode.level === toLevel) {
      candidates.push({
        fromNodeX: fromNode.x,
        fromNodeY: fromNode.y,
        toNodeX: toNode.x,
        toNodeY: toNode.y,
        mode: edge.mode,
        cost: edge.cost,
        accessible,
      });
    } else if (
      edge.bidirectional !== false &&
      fromNode.level === toLevel &&
      toNode.level === fromLevel
    ) {
      candidates.push({
        fromNodeX: toNode.x,
        fromNodeY: toNode.y,
        toNodeX: fromNode.x,
        toNodeY: fromNode.y,
        mode: edge.mode,
        cost: edge.cost,
        accessible,
      });
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const aPreferred = liftFirst ? a.mode === 'lift' : a.mode !== 'lift';
    const bPreferred = liftFirst ? b.mode === 'lift' : b.mode !== 'lift';
    if (aPreferred !== bPreferred) return aPreferred ? -1 : 1;
    return a.cost - b.cost;
  });

  const best = candidates[0];
  return {
    from: svgToWorld3D(best.fromNodeX, best.fromNodeY, fromFloor, ROUTE_Y_OFFSET_METERS),
    to: svgToWorld3D(best.toNodeX, best.toNodeY, toFloor, ROUTE_Y_OFFSET_METERS),
    mode: best.mode,
  };
}
