import type { HitCircle, HitPolygon, PickResult } from './types';

export function pointInPoly(px: number, py: number, poly: { x: number; y: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      (yi > py) !== (yj > py) &&
      px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-6) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function pickAtCanvasPoint(
  x: number,
  y: number,
  hitSteps: HitCircle[],
  hitPolys: HitPolygon[],
): PickResult {
  for (const sc of hitSteps) {
    if (Math.hypot(x - sc.x, y - sc.y) <= sc.r) {
      return { kind: 'step', stepIndex: sc.stepIndex };
    }
  }

  for (let i = hitPolys.length - 1; i >= 0; i--) {
    const poly = hitPolys[i];
    if (poly.featureId && pointInPoly(x, y, poly.pts)) {
      return { kind: 'feature', featureId: poly.featureId };
    }
  }

  for (let i = hitPolys.length - 1; i >= 0; i--) {
    const poly = hitPolys[i];
    if (poly.floorLevel && pointInPoly(x, y, poly.pts)) {
      return { kind: 'floor', floorLevel: poly.floorLevel };
    }
  }

  return null;
}
