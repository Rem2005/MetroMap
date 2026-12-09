export type Language = 'en' | 'mr' | 'hi';

export type StationId = string;

export type LevelId = string;

export type DestinationId = string;

export type FareZone = 'unpaid' | 'paid';

export type EdgeMode = 'walk' | 'stairs' | 'escalator' | 'lift' | 'fare-gate';

export type LandmarkCategory = 'gate' | 'station' | 'ticket' | 'lift' | 'stairs';

export type LineColor = 'purple' | 'aqua' | 'pink' | 'neutral';

export type LocalizedText = {
  en: string;
  mr: string;
  hi: string;
};

export interface FloorWorldBounds {
  widthMeters: number;
  depthMeters: number;
  elevationMeters: number;
  offsetXMeters?: number;
  offsetZMeters?: number;
}

export interface FloorSpec {
  level: LevelId;
  rank: number;
  svgAsset: string;
  viewBox: [number, number];
  worldBounds: FloorWorldBounds;
  plainName: LocalizedText;
}

export interface GraphNode {
  id: string;
  station: StationId;
  level: LevelId;
  x: number;
  y: number;
  zone: FareZone;
  kind: 'landmark' | 'corridor' | 'fare-gate-entry' | 'fare-gate-exit';
  shaftId?: string;
  label?: LocalizedText;
}

export interface GraphEdge {
  from: string;
  to: string;
  mode: EdgeMode;
  cost: number;
  accessible: boolean;
  bidirectional: boolean;
  operationalStatus?: 'open' | 'closed';
}

export interface StationLandmark {
  id: string;
  nodeId: string;
  station: StationId;
  level: LevelId;
  zone: FareZone;
  category: LandmarkCategory;
  line: LineColor;
  pin: [number, number];
  label: LocalizedText;
  plainLanguageLocation: LocalizedText;
  note?: string;
}

export interface StationDestination {
  id: DestinationId;
  station: StationId;
  goalNodeIds: string[];
  expectedZone: FareZone;
  label: LocalizedText;
  arrivalInstruction: LocalizedText;
  routeIdPrefix: string;
  warning: LocalizedText | null;
  feederTip: LocalizedText | null;
}

export interface StationInfo {
  id: StationId;
  lines: LineColor[];
  defaultEntryLandmarkId: string;
  label: LocalizedText;
}

export interface StationGraph {
  schemaVersion: 2;
  station: StationInfo;
  floors: FloorSpec[];
  destinations: StationDestination[];
  landmarks: StationLandmark[];
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface MapStep {
  station: string;
  level: LevelId;
  pathId: string;
  pin: [number, number];
  isStart?: boolean;
  pathPoints?: [number, number][];
}

export interface NavigationResponse {
  detectedStation: StationId;
  detectedLevel: LevelId;
  detectedLandmarkId?: string;
  confidence?: number;
  plainLanguageLocation: string;
  routeId: string;
  crossedFareGate?: boolean;
  steps: string[];
  mapSteps?: MapStep[];
  warning: string | null;
  feederTip: string | null;
}

export interface ComputedRoute {
  route: NavigationResponse;
  mapSteps: MapStep[];
  edgeModes: EdgeMode[];
  crossedFareGate: boolean;
  totalCost: number;
  startLandmark: StationLandmark;
  destination: StationDestination;
}

export interface GraphValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
}

export type GraphValidationError = GraphValidationIssue;

export interface AiLocalizationResult {
  detectedStation: StationId;
  detectedLevel: LevelId;
  matchedLandmarkId: string | null;
  confidence: number;
  plainLanguageLocation: string;
  warning: string | null;
  feederTip: string | null;
}

export interface ResolvedLocalization {
  stationId: StationId;
  level: LevelId;
  landmark: StationLandmark;
  confidence: number;
  uncertain: boolean;
  plainLanguageLocation: string;
  warning: string | null;
  feederTip: string | null;
}
