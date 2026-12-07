import type { DoorPart, Point2D, StairsPart, TrainPart, Vec3 } from '../../data/stationModels3d';
import type { CameraState, Projected, RenderPoly } from './types';

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function shadeHex(hex: string, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  const nr = clamp(Math.round(r * factor), 0, 255);
  const ng = clamp(Math.round(g * factor), 0, 255);
  const nb = clamp(Math.round(b * factor), 0, 255);
  return `rgb(${nr},${ng},${nb})`;
}

export function projectPoint(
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

export function faceShade(nx: number, ny: number, nz: number): number {
  const dot = nx * LN.x + ny * LN.y + nz * LN.z;
  return clamp(0.68 + dot * 0.36, 0.52, 1.08);
}

export function pushBoxPolys(
  polys: RenderPoly[],
  center: Vec3,
  size: Vec3,
  color: string,
  cam: CameraState,
  cx: number,
  cy: number,
  scale: number,
  alpha: number,
  opts?: {
    stroke?: string;
    strokeWidth?: number;
    featureId?: string;
    floorLevel?: string;
    layerBias?: number;
    angleY?: number;
  },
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
    rotateXZ(-hx, -hy, -hz),
    rotateXZ(hx, -hy, -hz),
    rotateXZ(hx, hy, -hz),
    rotateXZ(-hx, hy, -hz),
    rotateXZ(-hx, -hy, hz),
    rotateXZ(hx, -hy, hz),
    rotateXZ(hx, hy, hz),
    rotateXZ(-hx, hy, hz),
  ];

  const projected = corners.map((c) => projectPoint(c, cam, cx, cy, scale));

  const rotNorm = (nx: number, ny: number, nz: number): [number, number, number] => [
    nx * cosA - nz * sinA,
    ny,
    nx * sinA + nz * cosA,
  ];

  const faces: [number[], [number, number, number]][] = [
    [[3, 2, 6, 7], rotNorm(0, 1, 0)],
    [[0, 1, 5, 4], rotNorm(0, -1, 0)],
    [[4, 5, 6, 7], rotNorm(0, 0, 1)],
    [[1, 0, 3, 2], rotNorm(0, 0, -1)],
    [[1, 2, 6, 5], rotNorm(1, 0, 0)],
    [[0, 4, 7, 3], rotNorm(-1, 0, 0)],
  ];

  const cosY = Math.cos(cam.yaw);
  const sinY = Math.sin(cam.yaw);
  const cosP = Math.cos(cam.pitch);
  const sinP = Math.sin(cam.pitch);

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

export function pushSubdividedBoxPolys(
  polys: RenderPoly[],
  center: Vec3,
  size: Vec3,
  color: string,
  cam: CameraState,
  cx: number,
  cy: number,
  scale: number,
  alpha: number,
  opts?: {
    stroke?: string;
    strokeWidth?: number;
    featureId?: string;
    floorLevel?: string;
    layerBias?: number;
    angleY?: number;
  },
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

export function pushPolygonSlabPolys(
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
  const topProj = footprint.map((p) =>
    projectPoint({ x: p.x, y: topY, z: p.z }, cam, cx, cy, scale),
  );
  const botProj = footprint.map((p) =>
    projectPoint({ x: p.x, y: botY, z: p.z }, cam, cx, cy, scale),
  );
  const vx = Math.sin(cam.yaw) * Math.cos(cam.pitch);
  const vz = Math.cos(cam.yaw) * Math.cos(cam.pitch);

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
    const avgDepth =
      (sidePts[0].depth + sidePts[1].depth + sidePts[2].depth + sidePts[3].depth) / 4;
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

export function pushStairsPolys(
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
      const phase = (i / steps - ((timeSec * 0.85) % 1) + 1) % 1;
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
      {
        stroke: highlightStroke ?? shadeHex(color, 0.72),
        strokeWidth: highlightStroke ? 1.5 : 0.75,
        featureId,
        layerBias: 0.08,
        angleY: runAngle,
      },
    );
  }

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

export function pushTrainPolys(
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
    {
      stroke: highlightStroke ?? '#64748B',
      strokeWidth: highlightStroke ? 1.8 : 0.9,
      featureId,
      layerBias: 0.1,
    },
  );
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

export function pushDoorPolys(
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
    {
      stroke: highlightStroke,
      strokeWidth: highlightStroke ? 1.8 : 0.85,
      featureId,
      layerBias: 0.12,
      angleY,
    },
  );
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
    {
      stroke: highlightStroke ?? frameColor,
      strokeWidth: highlightStroke ? 1.8 : 1,
      featureId,
      layerBias: 0.11,
      angleY,
    },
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

export function drawRoundedPill(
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
