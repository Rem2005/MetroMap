import type { FilterGroup, FloorDef3D, StationScene3D } from '../../data/stationModels3d';
import type { Language, MapStep } from '../../utils/offline';

export interface Projected {
  x: number;
  y: number;
  depth: number;
}

export interface RenderPoly {
  pts: Projected[];
  depth: number;
  fill: string;
  stroke?: string;
  strokeWidth?: number;
  alpha: number;
  featureId?: string;
  floorLevel?: string;
  layerBias?: number;
}

export interface HitPolygon {
  pts: { x: number; y: number }[];
  featureId?: string;
  floorLevel?: string;
}

export interface HitCircle {
  x: number;
  y: number;
  r: number;
  stepIndex: number;
}

export interface CameraState {
  yaw: number;
  pitch: number;
  zoom: number;
  panX: number;
  panY: number;
}

export const DEFAULT_CAM: CameraState = {
  yaw: -0.68,
  pitch: 0.54,
  zoom: 1,
  panX: 0,
  panY: 0,
};

export type PickResult =
  | { kind: 'step'; stepIndex: number }
  | { kind: 'feature'; featureId: string }
  | { kind: 'floor'; floorLevel: string }
  | null;

export interface DragState {
  active: boolean;
  mode: 'orbit' | 'pan';
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  moved: number;
  pinchDist: number | null;
}

export interface RenderSceneParams {
  scene: StationScene3D;
  station: string;
  level: string;
  isolateFloor: boolean;
  showTags: boolean;
  filter: FilterGroup;
  selectedFeatureId: string | null;
  hoveredFeatureId: string | null;
  step: MapStep | null;
  mapSteps: MapStep[];
  activeStep: number;
  liftFirst: boolean;
  hasRoute: boolean;
  language: Language;
  youAreHereLabel: string;
  orderedFloors: FloorDef3D[];
}
