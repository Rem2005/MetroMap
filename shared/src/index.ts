import districtCourtJson from './data/district-court.json';
import type { StationGraph, StationId, StationInfo } from './types/navigation';

export * from './types/navigation';
export * from './coordinates/transform';
export * from './navigation/graphRouter';
export * from './navigation/graphValidator';
export * from './navigation/localizationResolver';

export class UnknownStationError extends Error {
  constructor(public readonly stationId: string) {
    super(`Unknown station "${stationId}"`);
    this.name = 'UnknownStationError';
  }
}

export const districtCourtGraph = districtCourtJson as StationGraph;

const STATION_REGISTRY = new Map<StationId, StationGraph>([
  [districtCourtGraph.station.id, districtCourtGraph],
]);

export function listStations(): StationInfo[] {
  return Array.from(STATION_REGISTRY.values()).map((graph) => graph.station);
}

export function hasStation(stationId: string): boolean {
  return STATION_REGISTRY.has(stationId);
}

export function getStationGraph(stationId: string = 'district-court'): StationGraph {
  const graph = STATION_REGISTRY.get(stationId);
  if (!graph) {
    throw new UnknownStationError(stationId);
  }
  return graph;
}

export function registerStationGraph(graph: StationGraph): void {
  STATION_REGISTRY.set(graph.station.id, graph);
}

export function unregisterStationGraph(stationId: StationId): void {
  if (stationId === 'district-court') return;
  STATION_REGISTRY.delete(stationId);
}
