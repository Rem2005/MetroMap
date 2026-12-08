import districtCourtJson from './data/district-court.json';
import type { StationGraph } from './types/navigation';

export * from './types/navigation';
export * from './navigation/graphRouter';
export * from './navigation/graphValidator';
export * from './navigation/localizationResolver';

export const districtCourtGraph = districtCourtJson as StationGraph;

export function getStationGraph(stationId: string = 'district-court'): StationGraph {
  if (stationId === 'district-court') {
    return districtCourtGraph;
  }
  return districtCourtGraph;
}
