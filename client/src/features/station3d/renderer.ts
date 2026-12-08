import {
  getFloorTransition3D,
  svgToWorldXZ,
  type BoxPart,
  type DoorPart,
  type FloorDef3D,
  type StairsPart,
  type TrainPart,
  type Vec3,
} from '../../data/stationModels3d';
import {
  drawRoundedPill,
  projectPoint,
  pushBoxPolys,
  pushDoorPolys,
  pushPolygonSlabPolys,
  pushStairsPolys,
  pushSubdividedBoxPolys,
  pushTrainPolys,
} from './projection';
import type { CameraState, HitCircle, HitPolygon, RenderPoly, RenderSceneParams } from './types';

export function getVisibleFloors(
  floors: FloorDef3D[],
  level: string,
  isolateFloor: boolean,
): FloorDef3D[] {
  const selectedFloorIdx = Math.max(
    0,
    floors.findIndex((f) => f.level === level),
  );
  return [...floors]
    .sort((a, b) => a.index - b.index)
    .filter((f) =>
      isolateFloor ? f.index === selectedFloorIdx : Math.abs(f.index - selectedFloorIdx) <= 1,
    );
}

export function hasConvergedCamera(cam: CameraState, target: CameraState): boolean {
  const eps = 1e-3;
  return (
    Math.abs(cam.yaw - target.yaw) < eps &&
    Math.abs(cam.pitch - target.pitch) < eps &&
    Math.abs(cam.zoom - target.zoom) < eps &&
    Math.abs(cam.panX - target.panX) < 0.05 &&
    Math.abs(cam.panY - target.panY) < 0.05
  );
}

/**
 * Determines whether any visible element in the current 3D scene actively animates over time:
 * 1. Dashed route flow & pulsing active step badge (when a route is displayed on visible floors)
 * 2. Lift cabin bobbing indicator (when Lift-First mode or Lift filter is active)
 * 3. Escalator step wave (when escalators are visible and not filtered out)
 */
export function hasActiveSceneAnimation(
  params: RenderSceneParams,
  reducedMotion: boolean,
): boolean {
  if (reducedMotion) return false;

  const visibleSet = new Set(params.orderedFloors.map((f) => f.level));

  if (params.liftFirst || params.filter === 'lift') {
    return true;
  }

  if (
    params.hasRoute &&
    params.mapSteps.some((ms) => ms.station === params.station && visibleSet.has(ms.level))
  ) {
    return true;
  }

  if (params.filter === 'all' || params.filter === 'stairs') {
    const hasVisibleEscalator = params.scene.features.some(
      (f) =>
        visibleSet.has(f.level) &&
        f.parts.some((p) => p.type === 'stairs' && (p as StairsPart).isEscalator),
    );
    if (hasVisibleEscalator) return true;
  }

  return false;
}

export function renderStation3DFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  dpr: number,
  cam: CameraState,
  timeSec: number,
  params: RenderSceneParams,
  floorImages: Record<string, HTMLImageElement>,
): { hitPolys: HitPolygon[]; hitSteps: HitCircle[] } {
  const {
    scene,
    station,
    level,
    isolateFloor,
    showTags,
    filter,
    selectedFeatureId,
    hoveredFeatureId,
    step,
    mapSteps,
    activeStep,
    liftFirst,
    hasRoute,
    language,
    youAreHereLabel,
    orderedFloors,
  } = params;

  ctx.save();
  ctx.scale(dpr, dpr);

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
  const visibleLevelSet = new Set(orderedFloors.map((f) => f.level));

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
        {
          stroke: isCurrent ? floor.accent : floor.rimColor,
          strokeWidth: isCurrent ? 1.5 : 0.85,
          floorLevel: floor.level,
        },
      );
    }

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

        if (!isAbove || isolateFloor) {
          nextHitPolys.push({
            pts: poly.pts.map((p) => ({ x: p.x, y: p.y })),
            featureId: poly.featureId,
            floorLevel: poly.floorLevel,
          });
        }
      }
    };

    drawPolyList(basePolys);

    let svgDrawn = false;
    const floorImg = floorImages[floor.level];
    if (floorImg && floorImg.complete && floorImg.naturalWidth > 0 && floorImg.naturalHeight > 0) {
      const ox = floor.offsetX ?? 0;
      const oz = floor.offsetZ ?? 0;
      const svgY = floor.y - 0.015;
      const p00 = projectPoint(
        { x: ox - floor.width / 2, y: svgY, z: oz - floor.depth / 2 },
        cam,
        cx,
        cy,
        scale,
      );
      const p10 = projectPoint(
        { x: ox + floor.width / 2, y: svgY, z: oz - floor.depth / 2 },
        cam,
        cx,
        cy,
        scale,
      );
      const p01 = projectPoint(
        { x: ox - floor.width / 2, y: svgY, z: oz + floor.depth / 2 },
        cam,
        cx,
        cy,
        scale,
      );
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

    if (isCurrent && !svgDrawn) {
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 0.8;
      for (let gx = -floor.width / 2 + 2; gx < floor.width / 2; gx += 2.5) {
        const p0 = projectPoint(
          { x: gx, y: floor.y - 0.01, z: -floor.depth / 2 },
          cam,
          cx,
          cy,
          scale,
        );
        const p1 = projectPoint(
          { x: gx, y: floor.y - 0.01, z: floor.depth / 2 },
          cam,
          cx,
          cy,
          scale,
        );
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
      for (let gz = -floor.depth / 2 + 2; gz < floor.depth / 2; gz += 2.5) {
        const p0 = projectPoint(
          { x: -floor.width / 2, y: floor.y - 0.01, z: gz },
          cam,
          cx,
          cy,
          scale,
        );
        const p1 = projectPoint(
          { x: floor.width / 2, y: floor.y - 0.01, z: gz },
          cam,
          cx,
          cy,
          scale,
        );
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawPolyList(wallPolys);
    drawPolyList(polys);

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

  if (liftFirst || filter === 'lift') {
    const activeLift =
      scene.features.find((f) => f.level === level && f.category === 'lift') ??
      scene.features.find((f) => f.category === 'lift');
    const liftX = activeLift?.labelPoint.x ?? -5.23;
    const liftZ = activeLift?.labelPoint.z ?? 1.43;
    const minY = orderedFloors[0]?.y ?? 0;
    const maxY = orderedFloors[orderedFloors.length - 1]?.y ?? minY;
    const span = Math.max(0.1, maxY - minY);
    const bobY =
      orderedFloors.length > 1
        ? minY + (Math.sin(timeSec * 1.1) * 0.5 + 0.5) * span + 0.8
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

  const stationSteps = mapSteps
    .map((ms, idx) => ({ ...ms, idx }))
    .filter((ms) => ms.station === station);

  if (hasRoute && stationSteps.length > 0) {
    const floorYFor = (lvl: string) => scene.floors.find((f) => f.level === lvl)?.y ?? 0;
    const routeSegments: Vec3[][] = [];

    for (let i = 0; i < stationSteps.length; i++) {
      const cur = stationSteps[i];
      const curVisible = visibleLevelSet.has(cur.level);
      const xz = svgToWorldXZ(cur.pin[0], cur.pin[1], cur.level, station);
      const curY = floorYFor(cur.level) + 0.45;

      if (curVisible && cur.pathPoints && cur.pathPoints.length > 1) {
        routeSegments.push(
          cur.pathPoints.map(([px, py]) => {
            const ptXZ = svgToWorldXZ(px, py, cur.level, station);
            return { x: ptXZ.x, y: curY, z: ptXZ.z };
          }),
        );
      }

      const nxt = stationSteps[i + 1];
      if (!nxt) continue;

      const nxtVisible = visibleLevelSet.has(nxt.level);
      if (!curVisible && !nxtVisible) continue;

      const nxtY = floorYFor(nxt.level) + 0.45;
      const nxtXZ = svgToWorldXZ(nxt.pin[0], nxt.pin[1], nxt.level, station);

      if (nxt.level === cur.level) {
        if (!cur.pathPoints || cur.pathPoints.length <= 1) {
          routeSegments.push([
            { x: xz.x, y: curY, z: xz.z },
            { x: nxtXZ.x, y: nxtY, z: nxtXZ.z },
          ]);
        }
      } else {
        const trans = getFloorTransition3D(station, cur.level, nxt.level, liftFirst);
        if (!trans) continue;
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

    const stepBadges = stationSteps
      .filter((ms) => visibleLevelSet.has(ms.level))
      .map((ms) => {
        const xz = svgToWorldXZ(ms.pin[0], ms.pin[1], ms.level, station);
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
        drawRoundedPill(ctx, bx, by - 22, youAreHereLabel, '#1A803E', '#FFFFFF', '#FFFFFF');
      }

      nextHitSteps.push({ x: bx, y: by, r: 15, stepIndex: ms.idx });
    }
  } else if (step && step.station === station && visibleLevelSet.has(step.level) && showTags) {
    const floorY = scene.floors.find((f) => f.level === step.level)?.y ?? 0;
    const xz = svgToWorldXZ(step.pin[0], step.pin[1], step.level, station);
    const sp = projectPoint({ x: xz.x, y: floorY + 0.5, z: xz.z }, cam, cx, cy, scale);
    drawRoundedPill(ctx, sp.x, sp.y - 18, youAreHereLabel, '#1A803E', '#FFFFFF', '#FFFFFF');
  }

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
  return { hitPolys: nextHitPolys, hitSteps: nextHitSteps };
}
