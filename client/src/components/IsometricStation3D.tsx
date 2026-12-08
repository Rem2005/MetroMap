import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getFloorTransition3D,
  getStationScene3D,
  svgToWorldXZ,
  type BoxPart,
  type DoorPart,
  type FilterGroup,
  type FloorDef3D,
  type Point2D,
  type StairsPart,
  type StationFeature3D,
  type TrainPart,
  type Vec3,
} from '../data/stationModels3d';
import { strings, type Language } from '../utils/i18n';
import type { MapStep } from '../utils/offline';

interface Props {
  language: Language;
  station: string;
  level: string;
  step: MapStep | null;
  mapSteps: MapStep[];
  activeStep: number;
  liftFirst: boolean;
  hasRoute: boolean;
  onLevelChange: (level: string) => void;
  onStepSelect?: (index: number) => void;
  onSelectLandmark?: (landmarkId: string) => void;
}

interface Projected {
  x: number;
  y: number;
  depth: number;
}

interface RenderPoly {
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

interface HitPolygon {
  pts: { x: number; y: number }[];
  featureId?: string;
  floorLevel?: string;
}

interface HitCircle {
  x: number;
  y: number;
  r: number;
  stepIndex: number;
}

interface CameraState {
  yaw: number;
  pitch: number;
  zoom: number;
  panX: number;
  panY: number;
}

const DEFAULT_CAM: CameraState = {
  yaw: -0.68,
  pitch: 0.54,
  zoom: 1,
  panX: 0,
  panY: 0,
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function shadeHex(hex: string, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  const nr = clamp(Math.round(r * factor), 0, 255);
  const ng = clamp(Math.round(g * factor), 0, 255);
  const nb = clamp(Math.round(b * factor), 0, 255);
  return `rgb(${nr},${ng},${nb})`;
}

function pointInPoly(px: number, py: number, poly: { x: number; y: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = (yi > py) !== (yj > py)
      && px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-6) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function projectPoint(
  p: Vec3,
  cam: CameraState,
  cx: number,
  cy: number,
  scale: number,
): Projected {
  const cosY = Math.cos(cam.yaw);
  const sinY = Math.sin(cam.yaw);
  const cosP = Math.cos(cam.pitch);
  const sinP = Math.sin(cam.pitch);

  const rx = p.x * cosY - p.z * sinY;
  const rz = p.x * sinY + p.z * cosY;
  const ry = p.y * cosP - rz * sinP;
  const depth = p.y * sinP + rz * cosP;

  return {
    x: cx + cam.panX + rx * scale,
    y: cy + cam.panY - ry * scale,
    depth,
  };
}

const LIGHT = { x: 0.45, y: 0.82, z: 0.35 };
const LIGHT_LEN = Math.hypot(LIGHT.x, LIGHT.y, LIGHT.z);
const LN = { x: LIGHT.x / LIGHT_LEN, y: LIGHT.y / LIGHT_LEN, z: LIGHT.z / LIGHT_LEN };

function faceShade(nx: number, ny: number, nz: number): number {
  const dot = nx * LN.x + ny * LN.y + nz * LN.z;
  return clamp(0.68 + dot * 0.36, 0.52, 1.08);
}

function pushBoxPolys(
  polys: RenderPoly[],
  center: Vec3,
  size: Vec3,
  color: string,
  cam: CameraState,
  cx: number,
  cy: number,
  scale: number,
  alpha: number,
  opts?: { stroke?: string; strokeWidth?: number; featureId?: string; floorLevel?: string; layerBias?: number; angleY?: number },
) {
  const hx = size.x / 2;
  const hy = size.y / 2;
  const hz = size.z / 2;
  const angleY = opts?.angleY ?? 0;
  const cosA = Math.cos(angleY);
  const sinA = Math.sin(angleY);

  const rotateXZ = (lx: number, ly: number, lz: number): Vec3 => ({
    x: center.x + lx * cosA - lz * sinA,
    y: center.y + ly,
    z: center.z + lx * sinA + lz * cosA,
  });

  const corners: Vec3[] = [
    rotateXZ(-hx, -hy, -hz), // 0
    rotateXZ(hx, -hy, -hz),  // 1
    rotateXZ(hx, hy, -hz),   // 2
    rotateXZ(-hx, hy, -hz),  // 3
    rotateXZ(-hx, -hy, hz),  // 4
    rotateXZ(hx, -hy, hz),   // 5
    rotateXZ(hx, hy, hz),    // 6
    rotateXZ(-hx, hy, hz),   // 7
  ];

  const projected = corners.map((c) => projectPoint(c, cam, cx, cy, scale));

  const rotNorm = (nx: number, ny: number, nz: number): [number, number, number] => [
    nx * cosA - nz * sinA,
    ny,
    nx * sinA + nz * cosA,
  ];

  // Faces with outward normals: [indices, normal]
  const faces: [number[], [number, number, number]][] = [
    [[3, 2, 6, 7], rotNorm(0, 1, 0)],   // top (+Y)
    [[0, 1, 5, 4], rotNorm(0, -1, 0)],  // bottom (-Y)
    [[4, 5, 6, 7], rotNorm(0, 0, 1)],   // front (+Z)
    [[1, 0, 3, 2], rotNorm(0, 0, -1)],  // back (-Z)
    [[1, 2, 6, 5], rotNorm(1, 0, 0)],   // right (+X)
    [[0, 4, 7, 3], rotNorm(-1, 0, 0)],  // left (-X)
  ];

  const cosY = Math.cos(cam.yaw);
  const sinY = Math.sin(cam.yaw);
  const cosP = Math.cos(cam.pitch);
  const sinP = Math.sin(cam.pitch);

  // Camera view vector points from scene toward camera in world space:
  // camDir = (sinY * cosP, sinP, cosY * cosP)
  const vx = sinY * cosP;
  const vy = sinP;
  const vz = cosY * cosP;

  for (const [idxs, normal] of faces) {
    const facing = normal[0] * vx + normal[1] * vy + normal[2] * vz;
    if (facing <= -0.02 && alpha >= 0.99) continue;

    const pts = idxs.map((i) => projected[i]);
    const avgDepth = (pts[0].depth + pts[1].depth + pts[2].depth + pts[3].depth) / 4;
    const shade = faceShade(normal[0], normal[1], normal[2]);

    polys.push({
      pts,
      depth: avgDepth + (opts?.layerBias ?? 0),
      fill: shadeHex(color, shade),
      stroke: opts?.stroke ?? shadeHex(color, 0.72),
      strokeWidth: opts?.strokeWidth ?? 0.85,
      alpha,
      featureId: opts?.featureId,
      floorLevel: opts?.floorLevel,
    });
  }
}

/**
 * Subdivides long horizontal boxes (platforms, tracks, trains) into <= 4-unit segments
 * so painter's depth sorting remains artifact-free at every 360-degree camera yaw.
 */
function pushSubdividedBoxPolys(
  polys: RenderPoly[],
  center: Vec3,
  size: Vec3,
  color: string,
  cam: CameraState,
  cx: number,
  cy: number,
  scale: number,
  alpha: number,
  opts?: { stroke?: string; strokeWidth?: number; featureId?: string; floorLevel?: string; layerBias?: number; angleY?: number },
) {
  const maxChunk = 4.2;
  const nx = size.x > maxChunk ? Math.ceil(size.x / maxChunk) : 1;
  const nz = size.z > maxChunk ? Math.ceil(size.z / maxChunk) : 1;
  if (nx === 1 && nz === 1) {
    pushBoxPolys(polys, center, size, color, cam, cx, cy, scale, alpha, opts);
    return;
  }
  const chunkW = size.x / nx;
  const chunkD = size.z / nz;
  const angleY = opts?.angleY ?? 0;
  const cosA = Math.cos(angleY);
  const sinA = Math.sin(angleY);

  for (let ix = 0; ix < nx; ix++) {
    for (let iz = 0; iz < nz; iz++) {
      const lx = -size.x / 2 + chunkW * (ix + 0.5);
      const lz = -size.z / 2 + chunkD * (iz + 0.5);
      pushBoxPolys(
        polys,
        {
          x: center.x + lx * cosA - lz * sinA,
          y: center.y,
          z: center.z + lx * sinA + lz * cosA,
        },
        { x: chunkW, y: size.y, z: chunkD },
        color,
        cam,
        cx,
        cy,
        scale,
        alpha,
        opts,
      );
    }
  }
}

function pushPolygonSlabPolys(
  polys: RenderPoly[],
  footprint: Point2D[],
  topY: number,
  thickness: number,
  color: string,
  strokeColor: string,
  strokeWidth: number,
  cam: CameraState,
  cx: number,
  cy: number,
  scale: number,
  alpha: number,
  floorLevel: string,
) {
  const botY = topY - thickness;
  const topProj = footprint.map((p) => projectPoint({ x: p.x, y: topY, z: p.z }, cam, cx, cy, scale));
  const botProj = footprint.map((p) => projectPoint({ x: p.x, y: botY, z: p.z }, cam, cx, cy, scale));
  const vx = Math.sin(cam.yaw) * Math.cos(cam.pitch);
  const vz = Math.cos(cam.yaw) * Math.cos(cam.pitch);

  // Side rim faces (cull back-facing rims when opaque)
  for (let i = 0; i < footprint.length; i++) {
    const j = (i + 1) % footprint.length;
    const dx = footprint[j].x - footprint[i].x;
    const dz = footprint[j].z - footprint[i].z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = dz / len;
    const nz = -dx / len;
    const facing = nx * vx + nz * vz;
    if (facing <= -0.02 && alpha >= 0.99) continue;

    const shade = faceShade(nx, 0.15, nz);
    const sidePts = [botProj[i], botProj[j], topProj[j], topProj[i]];
    const avgDepth = (sidePts[0].depth + sidePts[1].depth + sidePts[2].depth + sidePts[3].depth) / 4;
    polys.push({
      pts: sidePts,
      depth: avgDepth - 0.1,
      fill: shadeHex(color, shade),
      stroke: strokeColor,
      strokeWidth,
      alpha,
      floorLevel,
    });
  }

  // Top face
  const topDepth = topProj.reduce((acc, p) => acc + p.depth, 0) / topProj.length;
  polys.push({
    pts: topProj,
    depth: topDepth,
    fill: shadeHex(color, faceShade(0, 1, 0)),
    stroke: strokeColor,
    strokeWidth,
    alpha,
    floorLevel,
  });
}

function pushStairsPolys(
  polys: RenderPoly[],
  part: StairsPart,
  cam: CameraState,
  cx: number,
  cy: number,
  scale: number,
  alpha: number,
  featureId: string,
  highlightStroke?: string,
  timeSec?: number,
) {
  const { start, end, width, steps, color, railColor, isEscalator } = part;
  const dx = (end.x - start.x) / steps;
  const dy = (end.y - start.y) / steps;
  const dz = (end.z - start.z) / steps;
  const horizLen = Math.hypot(end.x - start.x, end.z - start.z) || 1;
  const nx = -(end.z - start.z) / horizLen;
  const nz = (end.x - start.x) / horizLen;
  const runAngle = Math.atan2(end.z - start.z, end.x - start.x);
  const stepDepth = horizLen / steps;

  for (let i = 0; i < steps; i++) {
    const stepCx = start.x + dx * (i + 0.5);
    const stepCy = start.y + dy * (i + 0.5);
    const stepCz = start.z + dz * (i + 0.5);

    let stepColor = color;
    if (isEscalator && timeSec !== undefined) {
      const phase = ((i / steps) - (timeSec * 0.85) % 1 + 1) % 1;
      if (phase < 0.22) {
        stepColor = '#64BBE8';
      }
    }

    pushBoxPolys(
      polys,
      { x: stepCx, y: stepCy, z: stepCz },
      { x: Math.max(0.32, stepDepth * 1.15), y: Math.max(0.22, Math.abs(dy) * 1.05), z: width },
      stepColor,
      cam,
      cx,
      cy,
      scale,
      alpha,
      { stroke: highlightStroke ?? shadeHex(color, 0.72), strokeWidth: highlightStroke ? 1.5 : 0.75, featureId, layerBias: 0.08, angleY: runAngle },
    );
  }

  // Side handrails
  const railOffset = width / 2 + 0.08;
  const rColor = railColor ?? '#475569';
  for (const side of [-1, 1]) {
    const p0: Vec3 = {
      x: start.x + nx * railOffset * side,
      y: start.y + 0.72,
      z: start.z + nz * railOffset * side,
    };
    const p1: Vec3 = {
      x: end.x + nx * railOffset * side,
      y: end.y + 0.72,
      z: end.z + nz * railOffset * side,
    };
    const q0 = projectPoint(p0, cam, cx, cy, scale);
    const q1 = projectPoint(p1, cam, cx, cy, scale);
    const b0 = projectPoint({ ...p0, y: start.y + 0.1 }, cam, cx, cy, scale);
    const b1 = projectPoint({ ...p1, y: end.y + 0.1 }, cam, cx, cy, scale);
    polys.push({
      pts: [b0, b1, q1, q0],
      depth: (q0.depth + q1.depth + b0.depth + b1.depth) / 4 + 0.14,
      fill: rColor,
      stroke: highlightStroke ?? shadeHex(rColor, 0.75),
      strokeWidth: 1,
      alpha: Math.min(alpha, 0.55),
      featureId,
    });
  }
}

function pushTrainPolys(
  polys: RenderPoly[],
  part: TrainPart,
  cam: CameraState,
  cx: number,
  cy: number,
  scale: number,
  alpha: number,
  featureId: string,
  highlightStroke?: string,
) {
  const { center, length, width, height, lineColor, direction } = part;
  // Main metallic train body (subdivided for clean depth sorting)
  pushSubdividedBoxPolys(
    polys,
    center,
    { x: length, y: height, z: width },
    '#F1F5F9',
    cam,
    cx,
    cy,
    scale,
    alpha,
    { stroke: highlightStroke ?? '#64748B', strokeWidth: highlightStroke ? 1.8 : 0.9, featureId, layerBias: 0.1 },
  );
  // Line-colored livery band
  pushSubdividedBoxPolys(
    polys,
    { x: center.x, y: center.y - height * 0.18, z: center.z },
    { x: length + 0.04, y: height * 0.28, z: width + 0.04 },
    lineColor,
    cam,
    cx,
    cy,
    scale,
    alpha,
    { stroke: highlightStroke ?? shadeHex(lineColor, 0.75), featureId, layerBias: 0.14 },
  );
  // Windows strip
  pushSubdividedBoxPolys(
    polys,
    { x: center.x, y: center.y + height * 0.15, z: center.z },
    { x: length * 0.88, y: height * 0.28, z: width + 0.06 },
    '#1E293B',
    cam,
    cx,
    cy,
    scale,
    alpha,
    { stroke: '#0F172A', featureId, layerBias: 0.16 },
  );
  // Roof AC pods
  for (const offset of [-length * 0.28, 0, length * 0.28]) {
    pushBoxPolys(
      polys,
      { x: center.x + offset, y: center.y + height * 0.56, z: center.z },
      { x: 1.3, y: 0.16, z: width * 0.65 },
      '#CBD5E1',
      cam,
      cx,
      cy,
      scale,
      alpha,
      { featureId, layerBias: 0.14 },
    );
  }
  // Headlight glow on cab end
  const cabX = center.x + direction * (length / 2 + 0.05);
  pushBoxPolys(
    polys,
    { x: cabX, y: center.y - height * 0.22, z: center.z },
    { x: 0.1, y: 0.22, z: width * 0.7 },
    '#FEF08A',
    cam,
    cx,
    cy,
    scale,
    alpha,
    { stroke: '#EAB308', featureId, layerBias: 0.15 },
  );
}

function pushDoorPolys(
  polys: RenderPoly[],
  part: DoorPart,
  cam: CameraState,
  cx: number,
  cy: number,
  scale: number,
  alpha: number,
  featureId: string,
  highlightStroke?: string,
) {
  const { center, width, height, depth, axis, angleY = 0, frameColor, glassColor } = part;
  const cosA = Math.cos(angleY);
  const sinA = Math.sin(angleY);
  // Top transom frame
  pushBoxPolys(
    polys,
    { x: center.x, y: center.y + height / 2 - 0.1, z: center.z },
    { x: width + 0.08, y: 0.2, z: depth + 0.08 },
    frameColor,
    cam,
    cx,
    cy,
    scale,
    alpha,
    { stroke: highlightStroke, strokeWidth: highlightStroke ? 1.8 : 0.85, featureId, layerBias: 0.12, angleY },
  );
  // Side pillars
  const pillarOffset = (axis === 'z' ? depth : width) / 2 - 0.08;
  for (const side of [-1, 1]) {
    const lx = axis === 'x' ? side * pillarOffset : 0;
    const lz = axis === 'z' ? side * pillarOffset : 0;
    pushBoxPolys(
      polys,
      {
        x: center.x + lx * cosA - lz * sinA,
        y: center.y,
        z: center.z + lx * sinA + lz * cosA,
      },
      { x: axis === 'z' ? width + 0.06 : 0.16, y: height, z: axis === 'z' ? 0.16 : depth + 0.06 },
      frameColor,
      cam,
      cx,
      cy,
      scale,
      alpha,
      { stroke: highlightStroke, featureId, layerBias: 0.12, angleY },
    );
  }
  // Translucent sliding glass panels
  pushBoxPolys(
    polys,
    { x: center.x, y: center.y - 0.08, z: center.z },
    {
      x: axis === 'z' ? Math.max(0.08, width * 0.35) : width * 0.82,
      y: height - 0.25,
      z: axis === 'z' ? depth * 0.82 : Math.max(0.08, depth * 0.35),
    },
    glassColor,
    cam,
    cx,
    cy,
    scale,
    Math.min(alpha, 0.55),
    { stroke: highlightStroke ?? frameColor, strokeWidth: highlightStroke ? 1.8 : 1, featureId, layerBias: 0.11, angleY },
  );
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawRoundedPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  bg: string,
  fg = '#FFFFFF',
  border?: string,
) {
  ctx.save();
  ctx.font = '700 11px system-ui, -apple-system, sans-serif';
  const metrics = ctx.measureText(text);
  const padX = 7;
  const w = metrics.width + padX * 2;
  const h = 20;
  const rx = x - w / 2;
  const ry = y - h / 2;
  roundedRectPath(ctx, rx, ry, w, h, 10);
  ctx.fillStyle = bg;
  ctx.fill();
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
  ctx.restore();
}

export default function IsometricStation3D({
  language,
  station,
  level,
  step,
  mapSteps,
  activeStep,
  liftFirst,
  hasRoute,
  onLevelChange,
  onStepSelect,
  onSelectLandmark,
}: Props) {
  const s = strings(language);
  const scene = useMemo(() => getStationScene3D(station), [station]);

  const [isolateFloor, setIsolateFloor] = useState(false);
  const [showTags, setShowTags] = useState(false);
  const [filter, setFilter] = useState<FilterGroup>('all');
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(null);
  const [hoveredFeatureId, setHoveredFeatureId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const camRef = useRef<CameraState>({ ...DEFAULT_CAM });
  const targetCamRef = useRef<CameraState>({ ...DEFAULT_CAM });
  const hitPolysRef = useRef<HitPolygon[]>([]);
  const hitStepsRef = useRef<HitCircle[]>([]);
  const floorImagesRef = useRef<Record<string, HTMLImageElement>>({});
  const sizeRef = useRef({ w: 420, h: 340 });

  // Pointer interaction state
  const dragRef = useRef<{
    active: boolean;
    mode: 'orbit' | 'pan';
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: number;
    pinchDist: number | null;
  }>({
    active: false,
    mode: 'orbit',
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: 0,
    pinchDist: null,
  });

  // Clear feature selection when switching station
  useEffect(() => {
    setSelectedFeatureId(null);
    setHoveredFeatureId(null);
  }, [station]);

  // Preload exact V2 2D SVG floor maps to project onto each 3D floor slab
  useEffect(() => {
    const imgs: Record<string, HTMLImageElement> = {};
    for (const floor of scene.floors) {
      const img = new Image();
      img.src = `/maps/${station}-${floor.level.toLowerCase()}.svg`;
      imgs[floor.level] = img;
    }
    floorImagesRef.current = imgs;
  }, [station, scene]);

  // Smoothly focus camera vertically around selected level
  useEffect(() => {
    const floor = scene.floors.find((f) => f.level === level) ?? scene.floors[0];
    if (!floor) return;
    const baseZoom = isolateFloor ? 1.18 : (scene.floors.length > 1 ? 1.02 : 1.12);
    const scaleEstimate = (Math.min(sizeRef.current.w, sizeRef.current.h) / 28) * baseZoom;
    targetCamRef.current.panY = floor.y * Math.cos(targetCamRef.current.pitch) * scaleEstimate;
    if (isolateFloor) {
      targetCamRef.current.zoom = Math.max(targetCamRef.current.zoom, 1.08);
    }
  }, [level, isolateFloor, scene]);

  const resetCamera = () => {
    const floor = scene.floors.find((f) => f.level === level) ?? scene.floors[0];
    const baseZoom = isolateFloor ? 1.18 : (scene.floors.length > 1 ? 1.02 : 1.12);
    const scaleEstimate = (Math.min(sizeRef.current.w, sizeRef.current.h) / 28) * baseZoom;
    const centerYWorld = floor ? floor.y : 0;
    targetCamRef.current = {
      ...DEFAULT_CAM,
      zoom: baseZoom,
      panX: 0,
      panY: centerYWorld * Math.cos(DEFAULT_CAM.pitch) * scaleEstimate,
    };
  };

  const rotateBy = (deltaYaw: number) => {
    targetCamRef.current.yaw += deltaYaw;
  };

  const zoomBy = (factor: number) => {
    targetCamRef.current.zoom = clamp(targetCamRef.current.zoom * factor, 0.55, 2.35);
  };

  // ResizeObserver for crisp high-DPI rendering
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(260, Math.round(rect.width));
      const h = Math.max(260, Math.round(rect.height));
      sizeRef.current = { w, h };
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);
    return () => ro.disconnect();
  }, [expanded]);

  // Main 3D render loop
  useEffect(() => {
    let rafId = 0;
    const startTime = performance.now();

    const renderFrame = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const timeSec = (now - startTime) / 1000;
      const { w, h } = sizeRef.current;
      const dpr = canvas.width / w;

      // Smoothly interpolate camera
      const cam = camRef.current;
      const tgt = targetCamRef.current;
      const lerp = 0.18;
      cam.yaw += (tgt.yaw - cam.yaw) * lerp;
      cam.pitch += (tgt.pitch - cam.pitch) * lerp;
      cam.zoom += (tgt.zoom - cam.zoom) * lerp;
      cam.panX += (tgt.panX - cam.panX) * lerp;
      cam.panY += (tgt.panY - cam.panY) * lerp;

      ctx.save();
      ctx.scale(dpr, dpr);

      // Subtle architectural blueprint sky-to-slate gradient background
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#F1F5F9');
      bg.addColorStop(1, '#E2E8F0');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const cx = w / 2;
      const cy = h / 2 + (scene.floors.length > 1 && !isolateFloor ? 12 : 18);
      const baseScale = Math.min(w, h) / 28;
      const scale = baseScale * cam.zoom;

      const selectedFloorIdx = Math.max(
        0,
        scene.floors.findIndex((f) => f.level === level),
      );

      const nextHitPolys: HitPolygon[] = [];
      const nextHitSteps: HitCircle[] = [];

      // Sort floors bottom-to-top and keep only selected floor + immediate neighbors (or just selected if isolated)
      const orderedFloors = [...scene.floors]
        .sort((a, b) => a.index - b.index)
        .filter((f) => (isolateFloor ? f.index === selectedFloorIdx : Math.abs(f.index - selectedFloorIdx) <= 1));
      const visibleLevelSet = new Set(orderedFloors.map((f) => f.level));

      // Determine which back walls are away from camera so interior stays visible from any 360 angle
      const cosY = Math.cos(cam.yaw);
      const sinY = Math.sin(cam.yaw);
      const backWallZSign = cosY >= 0 ? -1 : 1;
      const backWallXSign = sinY >= 0 ? -1 : 1;

      for (const floor of orderedFloors) {
        const isCurrent = floor.level === level;
        const isAbove = floor.index > selectedFloorIdx;

        const floorAlpha = isCurrent ? 1 : isAbove ? 0.22 : 0.62;
        const basePolys: RenderPoly[] = [];
        const wallPolys: RenderPoly[] = [];
        const polys: RenderPoly[] = [];

        // 1. Floor slab (drawn in basePolys so it NEVER hides interior objects on top of it)
        if (floor.footprint) {
          pushPolygonSlabPolys(
            basePolys,
            floor.footprint,
            floor.y - 0.02,
            0.24,
            floor.slabColor,
            isCurrent ? floor.accent : floor.rimColor,
            isCurrent ? 1.5 : 0.85,
            cam,
            cx,
            cy,
            scale,
            floorAlpha,
            floor.level,
          );
        } else {
          pushBoxPolys(
            basePolys,
            { x: floor.offsetX ?? 0, y: floor.y - 0.14, z: floor.offsetZ ?? 0 },
            { x: floor.width, y: 0.24, z: floor.depth },
            floor.slabColor,
            cam,
            cx,
            cy,
            scale,
            floorAlpha,
            { stroke: isCurrent ? floor.accent : floor.rimColor, strokeWidth: isCurrent ? 1.5 : 0.85, floorLevel: floor.level },
          );
        }

        // 2. Cutaway back walls (drawn in wallPolys before interior objects)
        if ((!isAbove || isolateFloor) && !floor.footprint) {
          const wallHeight = 2.4;
          const wallY = floor.y + wallHeight / 2;
          pushBoxPolys(
            wallPolys,
            { x: 0, y: wallY, z: backWallZSign * (floor.depth / 2 - 0.12) },
            { x: floor.width, y: wallHeight, z: 0.22 },
            '#E2E8F0',
            cam,
            cx,
            cy,
            scale,
            floorAlpha * 0.45,
            { stroke: floor.rimColor, floorLevel: floor.level },
          );
          pushBoxPolys(
            wallPolys,
            { x: backWallXSign * (floor.width / 2 - 0.12), y: wallY, z: 0 },
            { x: 0.22, y: wallHeight, z: floor.depth },
            '#E2E8F0',
            cam,
            cx,
            cy,
            scale,
            floorAlpha * 0.45,
            { stroke: floor.rimColor, floorLevel: floor.level },
          );
        }

        // 3. Floor interior features (subdivided for glitch-free 360-degree depth sorting)
        const floorFeatures = scene.features.filter((f) => f.level === floor.level);
        for (const feat of floorFeatures) {
          const matchesFilter = filter === 'all' || feat.filterGroup === filter;
          const isLiftHighlighted = liftFirst && feat.category === 'lift';
          const isSelected = selectedFeatureId === feat.id;
          const isHovered = hoveredFeatureId === feat.id;

          let featAlpha = floorAlpha;
          if (filter !== 'all' && !matchesFilter) {
            featAlpha = floorAlpha * 0.24;
          }

          const highlightStroke = isSelected
            ? '#0F172A'
            : isHovered
              ? '#EF7C16'
              : (filter !== 'all' && matchesFilter) || isLiftHighlighted
                ? '#1A803E'
                : undefined;

          for (const part of feat.parts) {
            if (part.type === 'box') {
              const box = part as BoxPart;
              const pAlpha = box.opacity !== undefined ? featAlpha * box.opacity : featAlpha;
              const isThinDecal = box.size.y <= 0.12;
              pushSubdividedBoxPolys(
                polys,
                box.center,
                box.size,
                box.color,
                cam,
                cx,
                cy,
                scale,
                pAlpha,
                {
                  stroke: highlightStroke ?? box.stroke,
                  strokeWidth: highlightStroke ? 1.8 : 0.85,
                  featureId: feat.id,
                  layerBias: box.role === 'glass' ? 0.22 : isThinDecal ? 0.28 : 0.05,
                  angleY: box.angleY,
                },
              );
            } else if (part.type === 'stairs') {
              pushStairsPolys(
                polys,
                part as StairsPart,
                cam,
                cx,
                cy,
                scale,
                featAlpha,
                feat.id,
                highlightStroke,
                timeSec,
              );
            } else if (part.type === 'train') {
              pushTrainPolys(
                polys,
                part as TrainPart,
                cam,
                cx,
                cy,
                scale,
                featAlpha,
                feat.id,
                highlightStroke,
              );
            } else if (part.type === 'door') {
              pushDoorPolys(
                polys,
                part as DoorPart,
                cam,
                cx,
                cy,
                scale,
                featAlpha,
                feat.id,
                highlightStroke,
              );
            }
          }
        }

        // Depth-sort each pass independently (base slab -> exact 2D SVG floor plan -> back walls -> interior structures)
        basePolys.sort((a, b) => a.depth - b.depth);
        wallPolys.sort((a, b) => a.depth - b.depth);
        polys.sort((a, b) => a.depth - b.depth);

        const drawPolyList = (list: RenderPoly[]) => {
          for (const poly of list) {
            ctx.save();
            ctx.globalAlpha = poly.alpha;
            ctx.beginPath();
            ctx.moveTo(poly.pts[0].x, poly.pts[0].y);
            for (let i = 1; i < poly.pts.length; i++) {
              ctx.lineTo(poly.pts[i].x, poly.pts[i].y);
            }
            ctx.closePath();
            ctx.fillStyle = poly.fill;
            ctx.fill();
            if (poly.stroke) {
              ctx.strokeStyle = poly.stroke;
              ctx.lineWidth = poly.strokeWidth ?? 0.85;
              ctx.stroke();
            }
            ctx.restore();

            // Record clickable polygons (skip translucent ghost upper floors unless isolated)
            if (!isAbove || isolateFloor) {
              nextHitPolys.push({
                pts: poly.pts.map((p) => ({ x: p.x, y: p.y })),
                featureId: poly.featureId,
                floorLevel: poly.floorLevel,
              });
            }
          }
        };

        // Pass 1: 3D floor slab
        drawPolyList(basePolys);

        // Pass 1b: Project exact V2 2D SVG floor plan directly onto top of the 3D slab
        let svgDrawn = false;
        const floorImg = floorImagesRef.current[floor.level];
        if (floorImg && floorImg.complete && floorImg.naturalWidth > 0 && floorImg.naturalHeight > 0) {
          const ox = floor.offsetX ?? 0;
          const oz = floor.offsetZ ?? 0;
          const svgY = floor.y - 0.015;
          const p00 = projectPoint({ x: ox - floor.width / 2, y: svgY, z: oz - floor.depth / 2 }, cam, cx, cy, scale);
          const p10 = projectPoint({ x: ox + floor.width / 2, y: svgY, z: oz - floor.depth / 2 }, cam, cx, cy, scale);
          const p01 = projectPoint({ x: ox - floor.width / 2, y: svgY, z: oz + floor.depth / 2 }, cam, cx, cy, scale);
          const iw = floorImg.naturalWidth;
          const ih = floorImg.naturalHeight;
          const a = (p10.x - p00.x) / iw;
          const b = (p10.y - p00.y) / iw;
          const c = (p01.x - p00.x) / ih;
          const d = (p01.y - p00.y) / ih;
          if (Math.abs(a * d - b * c) > 1e-5) {
            ctx.save();
            ctx.globalAlpha = isCurrent ? 0.94 : floorAlpha * 0.88;
            ctx.transform(a, b, c, d, p00.x, p00.y);
            ctx.drawImage(floorImg, 0, 0, iw, ih);
            ctx.restore();
            svgDrawn = true;
          }
        }

        // Subtle fallback grid overlay on active floor only if SVG is not yet loaded
        if (isCurrent && !svgDrawn) {
          ctx.save();
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
          ctx.lineWidth = 0.8;
          for (let gx = -floor.width / 2 + 2; gx < floor.width / 2; gx += 2.5) {
            const p0 = projectPoint({ x: gx, y: floor.y - 0.01, z: -floor.depth / 2 }, cam, cx, cy, scale);
            const p1 = projectPoint({ x: gx, y: floor.y - 0.01, z: floor.depth / 2 }, cam, cx, cy, scale);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
          for (let gz = -floor.depth / 2 + 2; gz < floor.depth / 2; gz += 2.5) {
            const p0 = projectPoint({ x: -floor.width / 2, y: floor.y - 0.01, z: gz }, cam, cx, cy, scale);
            const p1 = projectPoint({ x: floor.width / 2, y: floor.y - 0.01, z: gz }, cam, cx, cy, scale);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Pass 2 & 3: Cutaway back walls and 3D interior structures
        drawPolyList(wallPolys);
        drawPolyList(polys);

        // Floor level badge anchored on front-left corner of slab (controlled by Show Tags checkbox)
        if (showTags) {
          const corner = projectPoint(
            { x: -floor.width / 2 - 0.6, y: floor.y + 0.15, z: floor.depth / 2 },
            cam,
            cx,
            cy,
            scale,
          );
          drawRoundedPill(
            ctx,
            corner.x,
            corner.y,
            floor.level,
            isCurrent ? floor.accent : '#64748B',
            '#FFFFFF',
            isCurrent ? '#FFFFFF' : undefined,
          );
        }
      }

      // 4. Animated Lift Cabin Indicator when Lift-First is enabled or lift filter is active
      if (liftFirst || filter === 'lift') {
        const activeLift =
          scene.features.find((f) => f.level === level && f.category === 'lift') ??
          scene.features.find((f) => f.category === 'lift');
        const liftX = activeLift?.labelPoint.x ?? -5.23;
        const liftZ = activeLift?.labelPoint.z ?? 1.43;
        const minY = orderedFloors[0]?.y ?? 0;
        const maxY = orderedFloors[orderedFloors.length - 1]?.y ?? minY;
        const span = Math.max(0.1, maxY - minY);
        const bobY = orderedFloors.length > 1
          ? minY + ((Math.sin(timeSec * 1.1) * 0.5 + 0.5) * span) + 0.8
          : minY + 0.85 + Math.sin(timeSec * 2) * 0.25;
        const cabinScreen = projectPoint({ x: liftX, y: bobY, z: liftZ }, cam, cx, cy, scale);
        ctx.save();
        ctx.beginPath();
        ctx.arc(cabinScreen.x, cabinScreen.y, 7, 0, Math.PI * 2);
        ctx.fillStyle = '#1A803E';
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      // 5. Draw Active 3D Navigation Route & Interactive Waypoints
      const stationSteps = mapSteps
        .map((ms, idx) => ({ ...ms, idx }))
        .filter((ms) => ms.station === station);

      if (hasRoute && stationSteps.length > 0) {
        const floorYFor = (lvl: string) => scene.floors.find((f) => f.level === lvl)?.y ?? 0;
        const routeSegments: Vec3[][] = [];

        for (let i = 0; i < stationSteps.length; i++) {
          const cur = stationSteps[i];
          const curVisible = visibleLevelSet.has(cur.level);
          const xz = svgToWorldXZ(cur.pin[0], cur.pin[1], cur.level);
          const curY = floorYFor(cur.level) + 0.45;

          // V2 orthogonal pathPoints polyline on each floor
          if (curVisible && cur.pathPoints && cur.pathPoints.length > 1) {
            routeSegments.push(
              cur.pathPoints.map(([px, py]) => {
                const ptXZ = svgToWorldXZ(px, py, cur.level);
                return { x: ptXZ.x, y: curY, z: ptXZ.z };
              }),
            );
          }

          const nxt = stationSteps[i + 1];
          if (!nxt) continue;

          const nxtVisible = visibleLevelSet.has(nxt.level);
          if (!curVisible && !nxtVisible) continue;

          const nxtY = floorYFor(nxt.level) + 0.45;
          const nxtXZ = svgToWorldXZ(nxt.pin[0], nxt.pin[1], nxt.level);

          if (nxt.level === cur.level) {
            if (!cur.pathPoints || cur.pathPoints.length <= 1) {
              routeSegments.push([
                { x: xz.x, y: curY, z: xz.z },
                { x: nxtXZ.x, y: nxtY, z: nxtXZ.z },
              ]);
            }
          } else {
            const trans = getFloorTransition3D(station, cur.level, nxt.level, liftFirst);
            const seg: Vec3[] = [];
            if (curVisible && nxtVisible) {
              seg.push({ x: xz.x, y: curY, z: xz.z });
              seg.push(trans.from);
              seg.push(trans.to);
              seg.push({ x: nxtXZ.x, y: nxtY, z: nxtXZ.z });
            } else if (curVisible) {
              seg.push({ x: xz.x, y: curY, z: xz.z });
              seg.push(trans.from);
              seg.push({
                x: trans.from.x + (trans.to.x - trans.from.x) * 0.42,
                y: trans.from.y + (trans.to.y - trans.from.y) * 0.42,
                z: trans.from.z + (trans.to.z - trans.from.z) * 0.42,
              });
            } else {
              seg.push({
                x: trans.to.x + (trans.from.x - trans.to.x) * 0.42,
                y: trans.to.y + (trans.from.y - trans.to.y) * 0.42,
                z: trans.to.z + (trans.from.z - trans.to.z) * 0.42,
              });
              seg.push(trans.to);
              seg.push({ x: nxtXZ.x, y: nxtY, z: nxtXZ.z });
            }
            if (seg.length >= 2) routeSegments.push(seg);
          }
        }

        for (const seg of routeSegments) {
          const projectedRoute = seg.map((pt) => projectPoint(pt, cam, cx, cy, scale));

          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(projectedRoute[0].x, projectedRoute[0].y);
          for (let i = 1; i < projectedRoute.length; i++) {
            ctx.lineTo(projectedRoute[i].x, projectedRoute[i].y);
          }
          ctx.strokeStyle = 'rgba(26, 128, 62, 0.28)';
          ctx.lineWidth = 10;
          ctx.stroke();

          ctx.strokeStyle = '#1A803E';
          ctx.lineWidth = 4.2;
          ctx.stroke();

          ctx.setLineDash([8, 10]);
          ctx.lineDashOffset = -timeSec * 28;
          ctx.strokeStyle = '#ECFDF5';
          ctx.lineWidth = 2.2;
          ctx.stroke();
          ctx.restore();
        }

        // Compute screen positions & spread any co-located step badges so none hide another
        const stepBadges = stationSteps
          .filter((ms) => visibleLevelSet.has(ms.level))
          .map((ms) => {
            const xz = svgToWorldXZ(ms.pin[0], ms.pin[1], ms.level);
            const y = floorYFor(ms.level) + 0.52;
            const sp = projectPoint({ x: xz.x, y, z: xz.z }, cam, cx, cy, scale);
            return { ms, x: sp.x, y: sp.y, isAct: ms.idx === activeStep };
          });

        for (let i = 0; i < stepBadges.length; i++) {
          for (let j = 0; j < i; j++) {
            const dx = stepBadges[i].x - stepBadges[j].x;
            const dy = stepBadges[i].y - stepBadges[j].y;
            if (Math.hypot(dx, dy) < 22) {
              stepBadges[i].x += 16;
              stepBadges[i].y -= 6;
            }
          }
        }

        // Draw non-active badges first, active badge last so active is always clearly on top
        stepBadges.sort((a, b) => Number(a.isAct) - Number(b.isAct));

        for (const badge of stepBadges) {
          const { ms, x: bx, y: by, isAct } = badge;

          if (isAct) {
            const pulse = 12 + Math.sin(timeSec * 4.5) * 4;
            ctx.save();
            ctx.beginPath();
            ctx.arc(bx, by, pulse, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(26, 128, 62, 0.24)';
            ctx.fill();
            ctx.restore();
          }

          ctx.save();
          ctx.beginPath();
          ctx.arc(bx, by, isAct ? 12 : 9.5, 0, Math.PI * 2);
          ctx.fillStyle = isAct ? '#1A803E' : '#7E3D8D';
          ctx.fill();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 10px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(ms.idx + 1), bx, by + 0.5);
          ctx.restore();

          if (isAct && showTags) {
            drawRoundedPill(ctx, bx, by - 22, s.youAreHere, '#1A803E', '#FFFFFF', '#FFFFFF');
          }

          nextHitSteps.push({ x: bx, y: by, r: 15, stepIndex: ms.idx });
        }
      } else if (step && step.station === station && visibleLevelSet.has(step.level) && showTags) {
        // Fallback single pin if mapSteps is empty
        const floorY = scene.floors.find((f) => f.level === step.level)?.y ?? 0;
        const xz = svgToWorldXZ(step.pin[0], step.pin[1], step.level);
        const sp = projectPoint({ x: xz.x, y: floorY + 0.5, z: xz.z }, cam, cx, cy, scale);
        drawRoundedPill(ctx, sp.x, sp.y - 18, s.youAreHere, '#1A803E', '#FFFFFF', '#FFFFFF');
      }

      // 6. Floating feature tags on map (enabled/disabled by Show Tags checkbox)
      if (showTags) {
        const labelFeatures = scene.features.filter((f) => {
          if (!visibleLevelSet.has(f.level)) return false;
          if (filter !== 'all') return f.filterGroup === filter;
          return f.level === level;
        });

        for (const feat of labelFeatures) {
          const sp = projectPoint(feat.labelPoint, cam, cx, cy, scale);
          const isSel = feat.id === selectedFeatureId;
          const isHov = feat.id === hoveredFeatureId;
          const shortLabel = feat.badge ?? feat.name[language].split('(')[0].trim().slice(0, 14);
          if (isSel || isHov || feat.badge || filter !== 'all') {
            drawRoundedPill(
              ctx,
              sp.x,
              sp.y,
              shortLabel,
              isSel ? '#0F172A' : isHov ? '#EF7C16' : feat.accentColor,
              '#FFFFFF',
              '#FFFFFF',
            );
          }
        }
      }

      ctx.restore();
      hitPolysRef.current = nextHitPolys;
      hitStepsRef.current = nextHitSteps;

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [scene, level, isolateFloor, showTags, filter, selectedFeatureId, hoveredFeatureId, mapSteps, activeStep, liftFirst, hasRoute, step, station, language, s.youAreHere, expanded]);

  // Hit-testing helper
  const pickAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    // 1. Step badges first
    for (const sc of hitStepsRef.current) {
      if (Math.hypot(x - sc.x, y - sc.y) <= sc.r) {
        return { kind: 'step' as const, stepIndex: sc.stepIndex };
      }
    }

    // 2. Interior features & floor slabs in reverse draw order (front-most first)
    const polys = hitPolysRef.current;
    for (let i = polys.length - 1; i >= 0; i--) {
      const poly = polys[i];
      if (poly.featureId && pointInPoly(x, y, poly.pts)) {
        return { kind: 'feature' as const, featureId: poly.featureId };
      }
    }
    for (let i = polys.length - 1; i >= 0; i--) {
      const poly = polys[i];
      if (poly.floorLevel && pointInPoly(x, y, poly.pts)) {
        return { kind: 'floor' as const, floorLevel: poly.floorLevel };
      }
    }
    return null;
  };

  // Mouse handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      mode: e.button === 2 || e.shiftKey ? 'pan' : 'orbit',
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: 0,
      pinchDist: null,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (d.active) {
      const dx = e.clientX - d.lastX;
      const dy = e.clientY - d.lastY;
      d.moved += Math.hypot(dx, dy);
      d.lastX = e.clientX;
      d.lastY = e.clientY;
      if (d.mode === 'pan') {
        targetCamRef.current.panX += dx;
        targetCamRef.current.panY += dy;
      } else {
        targetCamRef.current.yaw -= dx * 0.008;
        targetCamRef.current.pitch = clamp(targetCamRef.current.pitch + dy * 0.006, 0.22, 1.15);
      }
      return;
    }

    const hit = pickAt(e.clientX, e.clientY);
    if (hit?.kind === 'feature') {
      setHoveredFeatureId(hit.featureId);
    } else {
      setHoveredFeatureId(null);
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    const wasClick = d.active && d.moved < 6;
    d.active = false;
    if (!wasClick) return;

    const hit = pickAt(e.clientX, e.clientY);
    if (!hit) {
      setSelectedFeatureId(null);
      return;
    }
    if (hit.kind === 'step') {
      onStepSelect?.(hit.stepIndex);
    } else if (hit.kind === 'feature') {
      setSelectedFeatureId(hit.featureId);
      const feat = scene.features.find((f) => f.id === hit.featureId);
      if (feat && feat.level !== level) {
        onLevelChange(feat.level);
      }
    } else if (hit.kind === 'floor') {
      onLevelChange(hit.floorLevel);
    }
  };

  // Touch handlers (1-finger orbit/tap, 2-finger pinch-zoom & pan)
  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 1) {
      const t = e.touches[0];
      dragRef.current = {
        active: true,
        mode: 'orbit',
        startX: t.clientX,
        startY: t.clientY,
        lastX: t.clientX,
        lastY: t.clientY,
        moved: 0,
        pinchDist: null,
      };
    } else if (e.touches.length === 2) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      const mx = (t0.clientX + t1.clientX) / 2;
      const my = (t0.clientY + t1.clientY) / 2;
      dragRef.current = {
        active: true,
        mode: 'pan',
        startX: mx,
        startY: my,
        lastX: mx,
        lastY: my,
        moved: 10,
        pinchDist: dist,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (!d.active) return;

    if (e.touches.length === 1) {
      const t = e.touches[0];
      const dx = t.clientX - d.lastX;
      const dy = t.clientY - d.lastY;
      d.moved += Math.hypot(dx, dy);
      d.lastX = t.clientX;
      d.lastY = t.clientY;
      targetCamRef.current.yaw -= dx * 0.008;
      targetCamRef.current.pitch = clamp(targetCamRef.current.pitch + dy * 0.006, 0.22, 1.15);
    } else if (e.touches.length === 2) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      const mx = (t0.clientX + t1.clientX) / 2;
      const my = (t0.clientY + t1.clientY) / 2;
      if (d.pinchDist && d.pinchDist > 0) {
        const factor = dist / d.pinchDist;
        targetCamRef.current.zoom = clamp(targetCamRef.current.zoom * factor, 0.55, 2.35);
      }
      targetCamRef.current.panX += mx - d.lastX;
      targetCamRef.current.panY += my - d.lastY;
      d.pinchDist = dist;
      d.lastX = mx;
      d.lastY = my;
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (d.active && d.moved < 8 && e.changedTouches.length === 1) {
      const t = e.changedTouches[0];
      const hit = pickAt(t.clientX, t.clientY);
      if (!hit) {
        setSelectedFeatureId(null);
      } else if (hit.kind === 'step') {
        onStepSelect?.(hit.stepIndex);
      } else if (hit.kind === 'feature') {
        setSelectedFeatureId(hit.featureId);
        const feat = scene.features.find((f) => f.id === hit.featureId);
        if (feat && feat.level !== level) {
          onLevelChange(feat.level);
        }
      } else if (hit.kind === 'floor') {
        onLevelChange(hit.floorLevel);
      }
    }
    if (e.touches.length === 0) {
      d.active = false;
      d.pinchDist = null;
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.91;
      targetCamRef.current.zoom = clamp(targetCamRef.current.zoom * factor, 0.55, 2.35);
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [expanded]);

  const selectedFeature: StationFeature3D | null = useMemo(
    () => scene.features.find((f) => f.id === selectedFeatureId) ?? null,
    [scene, selectedFeatureId],
  );

  const currentFloorDef: FloorDef3D | undefined = useMemo(
    () => scene.floors.find((f) => f.level === level),
    [scene, level],
  );

  const filterChips: { id: FilterGroup; label: string }[] = [
    { id: 'all', label: s.filterAll },
    { id: 'platform', label: s.filterPlatforms },
    { id: 'stairs', label: s.filterStairs },
    { id: 'lift', label: s.filterLifts },
    { id: 'ticket', label: s.filterTickets },
    { id: 'door', label: s.filterDoors },
  ];

  const viewerContent = (
    <div className={expanded ? 'flex h-full flex-col gap-2' : 'flex flex-col gap-2.5'}>
      {/* Interior Feature Filter Chips & Show Tags Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {filterChips.map((chip) => {
            const active = filter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-bold transition-colors focus:outline-none focus:ring-2 focus:ring-brand ${
                  active
                    ? 'border-brand bg-brand text-white'
                    : 'border-edge bg-surface text-slate-700 hover:border-brand/40'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-edge bg-surface px-2.5 py-1 text-xs font-bold text-ink select-none hover:border-brand/40">
          <input
            type="checkbox"
            checked={showTags}
            onChange={(e) => setShowTags(e.target.checked)}
            className="h-3.5 w-3.5 rounded accent-[#1A803E]"
          />
          <span>{s.showTags}</span>
        </label>
      </div>

      {/* 3D Interactive Canvas Stage */}
      <div
        ref={containerRef}
        className={`relative w-full overflow-hidden rounded-xl border border-edge bg-slate-100 select-none ${
          expanded ? 'min-h-[360px] flex-1' : 'h-[320px] sm:h-[360px]'
        }`}
      >
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => { dragRef.current.active = false; setHoveredFeatureId(null); }}
          onContextMenu={(e) => e.preventDefault()}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className={`h-full w-full touch-none ${hoveredFeatureId ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'}`}
          aria-label={currentFloorDef ? currentFloorDef.title[language] : s.floorMap}
        />

        {/* Top-left Floor Subtitle Pill */}
        {currentFloorDef && (
          <div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-col gap-1">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/90 px-2.5 py-1 text-xs font-bold text-ink shadow-sm backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: currentFloorDef.accent }} />
              {currentFloorDef.title[language]}
            </span>
          </div>
        )}

        {/* Top-right Layer & Fullscreen Controls */}
        <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
          {scene.floors.length > 1 && (
            <button
              type="button"
              onClick={() => setIsolateFloor((v) => !v)}
              className="rounded-lg border border-edge bg-white/90 px-2.5 py-1 text-xs font-bold text-ink shadow-sm backdrop-blur-sm hover:bg-white focus:outline-none focus:ring-2 focus:ring-brand"
            >
              {isolateFloor ? s.allLevels : s.thisFloor}
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? s.collapse3d : s.expand3d}
            aria-label={expanded ? s.collapse3d : s.expand3d}
            className="rounded-lg border border-edge bg-white/90 px-2 py-1 text-xs font-bold text-ink shadow-sm backdrop-blur-sm hover:bg-white focus:outline-none focus:ring-2 focus:ring-brand"
          >
            {expanded ? '✕' : '⛶'}
          </button>
        </div>

        {/* Bottom-right Orbit / Zoom / Reset Controls */}
        <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1 rounded-xl border border-edge bg-white/90 p-1 shadow-sm backdrop-blur-sm">
          <button
            type="button"
            onClick={() => rotateBy(Math.PI / 4)}
            aria-label="Rotate left"
            className="rounded-lg px-2 py-1 text-xs font-bold text-ink hover:bg-slate-100"
          >
            ↺
          </button>
          <button
            type="button"
            onClick={() => rotateBy(-Math.PI / 4)}
            aria-label="Rotate right"
            className="rounded-lg px-2 py-1 text-xs font-bold text-ink hover:bg-slate-100"
          >
            ↻
          </button>
          <button
            type="button"
            onClick={() => zoomBy(1.18)}
            aria-label="Zoom in"
            className="rounded-lg px-2 py-1 text-xs font-bold text-ink hover:bg-slate-100"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => zoomBy(0.84)}
            aria-label="Zoom out"
            className="rounded-lg px-2 py-1 text-xs font-bold text-ink hover:bg-slate-100"
          >
            −
          </button>
          <button
            type="button"
            onClick={resetCamera}
            className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-brand hover:bg-brand/10"
          >
            {s.resetView}
          </button>
        </div>
      </div>

      <p className="text-center text-[11px] font-medium text-slate-500">{s.interactHint}</p>

      {/* Interactive Feature Inspector Card */}
      {selectedFeature && (
        <div className="rounded-xl border border-brand/30 bg-surface p-3.5 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="rounded-md px-2 py-0.5 text-[11px] font-extrabold uppercase text-white"
                  style={{ backgroundColor: selectedFeature.accentColor }}
                >
                  {selectedFeature.category}
                </span>
                <span className="rounded-md bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-ink">
                  {s.floorLabel.replace('{level}', selectedFeature.level)}
                </span>
              </div>
              <h3 className="mt-1.5 text-sm font-extrabold text-ink">{selectedFeature.name[language]}</h3>
            </div>
            <button
              type="button"
              onClick={() => setSelectedFeatureId(null)}
              aria-label={s.close}
              className="rounded-lg px-2 py-1 text-xs font-bold text-slate-500 hover:bg-slate-200"
            >
              ✕
            </button>
          </div>

          <p className="mt-1 text-xs leading-relaxed text-slate-700">{selectedFeature.description[language]}</p>

          {(selectedFeature.landmarkId || selectedFeature.connectsToLevel) && (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {selectedFeature.landmarkId && onSelectLandmark && (
                <button
                  type="button"
                  onClick={() => onSelectLandmark(selectedFeature.landmarkId!)}
                  className="rounded-lg bg-brand px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-brand-dark focus:outline-none focus:ring-2 focus:ring-brand"
                >
                  {s.setMyLocation}
                </button>
              )}
              {selectedFeature.connectsToLevel && (
                <button
                  type="button"
                  onClick={() => onLevelChange(selectedFeature.connectsToLevel!)}
                  className="rounded-lg border border-brand bg-white px-3 py-1.5 text-xs font-bold text-brand hover:bg-brand/5 focus:outline-none focus:ring-2 focus:ring-brand"
                >
                  {s.goToFloor.replace('{level}', selectedFeature.connectsToLevel)}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (expanded) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={s.view3d}
        className="fixed inset-0 z-50 flex flex-col bg-card p-4"
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-brand">{s.view3d} — {level}</h2>
          <button
            type="button"
            onClick={() => setExpanded(false)}
            className="rounded-lg border border-edge bg-surface px-3 py-1.5 text-xs font-bold text-ink"
          >
            {s.collapse3d}
          </button>
        </div>
        {viewerContent}
      </div>
    );
  }

  return viewerContent;
}
