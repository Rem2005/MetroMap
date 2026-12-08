export type Language = 'en' | 'mr' | 'hi';

export type StationId = 'district-court';

export type LevelId = 'L2' | 'L1' | 'G' | 'B1' | 'B2';

export type DestinationId = 'swargate' | 'pcmc' | 'vanaz' | 'ramwadi' | 'dc-gates';

export type EdgeMode = 'walk' | 'stairs' | 'escalator' | 'lift';

export type LandmarkCategory = 'gate' | 'station' | 'ticket' | 'lift' | 'stairs';

export type LineColor = 'purple' | 'aqua' | 'neutral';

export type LocalizedText = {
  en: string;
  mr: string;
  hi: string;
};

export interface FloorSpec {
  level: LevelId;
  rank: number;
  viewBox: [number, number];
  plainName: LocalizedText;
}

export interface GraphNode {
  id: string;
  station: StationId;
  level: LevelId;
  x: number;
  y: number;
  kind: 'landmark' | 'corridor';
  label?: LocalizedText;
}

export interface GraphEdge {
  from: string;
  to: string;
  mode: EdgeMode;
  cost: number;
  bidirectional?: boolean;
}

export interface StationLandmark {
  id: string;
  nodeId: string;
  station: StationId;
  level: LevelId;
  category: LandmarkCategory;
  line: LineColor;
  pin: [number, number];
  label: LocalizedText;
  plainLanguageLocation: LocalizedText;
}

export interface StationDestination {
  id: DestinationId;
  station: StationId;
  goalNodeIds: string[];
  label: LocalizedText;
  arrivalInstruction: LocalizedText;
  routeIdPrefix: string;
  warning: LocalizedText | null;
  feederTip: LocalizedText | null;
}

export interface StationInfo {
  id: StationId;
  label: LocalizedText;
}

export interface StationGraph {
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
  steps: string[];
  mapSteps?: MapStep[];
  warning: string | null;
  feederTip: string | null;
}

export interface ComputedRoute {
  route: NavigationResponse;
  mapSteps: MapStep[];
  edgeModes: EdgeMode[];
  totalCost: number;
  startLandmark: StationLandmark;
  destination: StationDestination;
}

export interface GraphValidationError {
  code: string;
  message: string;
}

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

