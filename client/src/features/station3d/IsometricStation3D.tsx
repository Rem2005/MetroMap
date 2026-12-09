import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getStationScene3D,
  type FilterGroup,
  type FloorDef3D,
  type StationFeature3D,
} from '../../data/stationModels3d';
import { strings, type Language } from '../../utils/i18n';
import type { MapStep } from '../../utils/offline';
import { pickAtCanvasPoint } from './hitTest';
import { clamp } from './projection';
import {
  getVisibleFloors,
  hasActiveSceneAnimation,
  hasConvergedCamera,
  renderStation3DFrame,
} from './renderer';
import {
  DEFAULT_CAM,
  type CameraState,
  type DragState,
  type HitCircle,
  type HitPolygon,
  type PickResult,
  type RenderSceneParams,
} from './types';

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
  const rawScene = useMemo(() => getStationScene3D(station), [station]);
  const scene = useMemo(
    () => rawScene ?? { station, floors: [], features: [] },
    [rawScene, station],
  );

  const [isolateFloor, setIsolateFloor] = useState(false);
  const [showTags, setShowTags] = useState(false);
  const [filter, setFilter] = useState<FilterGroup>('all');
  const [selectedFeatureState, setSelectedFeatureState] = useState<{
    station: string;
    id: string | null;
  }>({
    station,
    id: null,
  });
  const [hoveredFeatureState, setHoveredFeatureState] = useState<{
    station: string;
    id: string | null;
  }>({
    station,
    id: null,
  });
  const [expanded, setExpanded] = useState(false);
  const selectedFeatureId =
    selectedFeatureState.station === station ? selectedFeatureState.id : null;
  const hoveredFeatureId = hoveredFeatureState.station === station ? hoveredFeatureState.id : null;
  const setSelectedFeatureId = (id: string | null) => setSelectedFeatureState({ station, id });
  const setHoveredFeatureId = (id: string | null) => setHoveredFeatureState({ station, id });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const expandedDialogRef = useRef<HTMLDivElement>(null);
  const closeExpandedBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const camRef = useRef<CameraState>({ ...DEFAULT_CAM });
  const targetCamRef = useRef<CameraState>({ ...DEFAULT_CAM });
  const hitPolysRef = useRef<HitPolygon[]>([]);
  const hitStepsRef = useRef<HitCircle[]>([]);
  const floorImagesRef = useRef<Record<string, HTMLImageElement>>({});
  const sizeRef = useRef({ w: 420, h: 340 });

  const rafIdRef = useRef<number | null>(null);
  const inViewportRef = useRef(true);
  const startTimeRef = useRef<number | null>(null);
  const scheduleRenderRef = useRef<() => void>(() => {});

  const dragRef = useRef<DragState>({
    active: false,
    mode: 'orbit',
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: 0,
    pinchDist: null,
  });

  const orderedFloors = useMemo(
    () => getVisibleFloors(scene.floors, level, isolateFloor),
    [scene.floors, level, isolateFloor],
  );

  const latestParams: RenderSceneParams = {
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
    youAreHereLabel: s.youAreHere,
    orderedFloors,
  };

  const renderParamsRef = useRef<RenderSceneParams>(latestParams);

  const triggerRender = useCallback(() => {
    scheduleRenderRef.current();
  }, []);

  // Preload 2D SVG floor maps (from station graph if configured) and invalidate render
  useEffect(() => {
    if (!rawScene) return;
    const imgs: Record<string, HTMLImageElement> = {};
    for (const floor of scene.floors) {
      const img = new Image();
      img.onload = () => triggerRender();
      img.src = `/maps/${station}-${floor.level.toLowerCase()}.svg`;
      imgs[floor.level] = img;
    }
    floorImagesRef.current = imgs;
    triggerRender();
  }, [station, rawScene, scene, triggerRender]);

  // Smoothly focus camera vertically around selected level
  useEffect(() => {
    const floor = scene.floors.find((f) => f.level === level) ?? scene.floors[0];
    if (!floor) return;
    const baseZoom = isolateFloor ? 1.18 : scene.floors.length > 1 ? 1.02 : 1.12;
    const scaleEstimate = (Math.min(sizeRef.current.w, sizeRef.current.h) / 28) * baseZoom;
    targetCamRef.current.panY = floor.y * Math.cos(targetCamRef.current.pitch) * scaleEstimate;
    if (isolateFloor) {
      targetCamRef.current.zoom = Math.max(targetCamRef.current.zoom, 1.08);
    }
    triggerRender();
  }, [level, isolateFloor, scene, triggerRender]);

  // Sync latest scene parameters and re-render without restarting the RAF clock
  useEffect(() => {
    renderParamsRef.current = {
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
      youAreHereLabel: s.youAreHere,
      orderedFloors,
    };
    triggerRender();
  }, [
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
    s.youAreHere,
    orderedFloors,
    expanded,
    triggerRender,
  ]);

  // Fullscreen Escape handling, Tab focus trap, and focus restoration
  useEffect(() => {
    if (!expanded) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeExpandedBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setExpanded(false);
        return;
      }
      if (e.key === 'Tab' && expandedDialogRef.current) {
        const focusables = expandedDialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [expanded]);

  const resetCamera = () => {
    const floor = scene.floors.find((f) => f.level === level) ?? scene.floors[0];
    const baseZoom = isolateFloor ? 1.18 : scene.floors.length > 1 ? 1.02 : 1.12;
    const scaleEstimate = (Math.min(sizeRef.current.w, sizeRef.current.h) / 28) * baseZoom;
    const centerYWorld = floor ? floor.y : 0;
    targetCamRef.current = {
      ...DEFAULT_CAM,
      zoom: baseZoom,
      panX: 0,
      panY: centerYWorld * Math.cos(DEFAULT_CAM.pitch) * scaleEstimate,
    };
    triggerRender();
  };

  const rotateBy = (deltaYaw: number) => {
    targetCamRef.current.yaw += deltaYaw;
    triggerRender();
  };

  const zoomBy = (factor: number) => {
    targetCamRef.current.zoom = clamp(targetCamRef.current.zoom * factor, 0.55, 2.35);
    triggerRender();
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
      triggerRender();
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);
    return () => ro.disconnect();
  }, [expanded, triggerRender]);

  // Demand-driven + active-animation 3D render scheduler
  useEffect(() => {
    const motionQuery =
      typeof window !== 'undefined' && 'matchMedia' in window
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    const renderFrame = (now: number) => {
      rafIdRef.current = null;
      if (document.hidden || !inViewportRef.current) return;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const cam = camRef.current;
      const tgt = targetCamRef.current;
      const cameraMoving = !hasConvergedCamera(cam, tgt);

      if (cameraMoving) {
        const lerp = 0.18;
        cam.yaw += (tgt.yaw - cam.yaw) * lerp;
        cam.pitch += (tgt.pitch - cam.pitch) * lerp;
        cam.zoom += (tgt.zoom - cam.zoom) * lerp;
        cam.panX += (tgt.panX - cam.panX) * lerp;
        cam.panY += (tgt.panY - cam.panY) * lerp;
      } else {
        // Snap exact target once within epsilon so static frames stop scheduling
        cam.yaw = tgt.yaw;
        cam.pitch = tgt.pitch;
        cam.zoom = tgt.zoom;
        cam.panX = tgt.panX;
        cam.panY = tgt.panY;
      }

      const { w, h } = sizeRef.current;
      const dpr = canvas.width / w;
      if (startTimeRef.current === null) {
        startTimeRef.current = now;
      }
      const timeSec = (now - startTimeRef.current) / 1000;
      const params = renderParamsRef.current;

      const hits = renderStation3DFrame(
        ctx,
        w,
        h,
        dpr,
        cam,
        timeSec,
        params,
        floorImagesRef.current,
      );
      hitPolysRef.current = hits.hitPolys;
      hitStepsRef.current = hits.hitSteps;

      const reducedMotion = Boolean(motionQuery?.matches);
      const animating = hasActiveSceneAnimation(params, reducedMotion);
      if (cameraMoving || dragRef.current.active || animating) {
        rafIdRef.current = requestAnimationFrame(renderFrame);
      }
    };

    const schedule = () => {
      if (document.hidden || !inViewportRef.current) return;
      if (rafIdRef.current === null) {
        rafIdRef.current = requestAnimationFrame(renderFrame);
      }
    };

    scheduleRenderRef.current = schedule;

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined' && containerRef.current) {
      io = new IntersectionObserver((entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        inViewportRef.current = visible;
        if (visible) {
          schedule();
        } else if (rafIdRef.current !== null) {
          cancelAnimationFrame(rafIdRef.current);
          rafIdRef.current = null;
        }
      });
      io.observe(containerRef.current);
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafIdRef.current !== null) {
          cancelAnimationFrame(rafIdRef.current);
          rafIdRef.current = null;
        }
      } else {
        schedule();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    schedule();

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      io?.disconnect();
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [expanded]);

  const pickAt = (clientX: number, clientY: number): PickResult => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return pickAtCanvasPoint(
      clientX - rect.left,
      clientY - rect.top,
      hitStepsRef.current,
      hitPolysRef.current,
    );
  };

  const applyPickAction = (hit: PickResult) => {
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
    triggerRender();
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
      triggerRender();
      return;
    }

    const hit = pickAt(e.clientX, e.clientY);
    setHoveredFeatureId(hit?.kind === 'feature' ? hit.featureId : null);
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    const wasClick = d.active && d.moved < 6;
    d.active = false;
    if (!wasClick) return;
    applyPickAction(pickAt(e.clientX, e.clientY));
  };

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
    triggerRender();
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
      triggerRender();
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
      triggerRender();
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (d.active && d.moved < 8 && e.changedTouches.length === 1) {
      const t = e.changedTouches[0];
      applyPickAction(pickAt(t.clientX, t.clientY));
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
      triggerRender();
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [expanded, triggerRender]);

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
          onMouseLeave={() => {
            dragRef.current.active = false;
            setHoveredFeatureId(null);
          }}
          onContextMenu={(e) => e.preventDefault()}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className={`h-full w-full touch-none ${hoveredFeatureId ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'}`}
          aria-label={currentFloorDef ? currentFloorDef.title[language] : s.floorMap}
        />

        {currentFloorDef && (
          <div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-col gap-1">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/90 px-2.5 py-1 text-xs font-bold text-ink shadow-sm backdrop-blur-sm">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: currentFloorDef.accent }}
              />
              {currentFloorDef.title[language]}
            </span>
          </div>
        )}

        <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
          {scene.floors.length > 1 && (
            <button
              type="button"
              onClick={() => setIsolateFloor((v) => !v)}
              className="min-h-[36px] rounded-lg border border-edge bg-white/90 px-2.5 py-1.5 text-xs font-bold text-ink shadow-sm backdrop-blur-sm hover:bg-white focus:outline-none focus:ring-2 focus:ring-brand"
            >
              {isolateFloor ? s.allLevels : s.thisFloor}
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? s.collapse3d : s.expand3d}
            aria-label={expanded ? s.collapse3d : s.expand3d}
            className="min-h-[36px] min-w-[36px] rounded-lg border border-edge bg-white/90 px-2.5 py-1.5 text-xs font-bold text-ink shadow-sm backdrop-blur-sm hover:bg-white focus:outline-none focus:ring-2 focus:ring-brand"
          >
            {expanded ? '✕' : '⛶'}
          </button>
        </div>

        <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1 rounded-xl border border-edge bg-white/90 p-1 shadow-sm backdrop-blur-sm">
          <button
            type="button"
            onClick={() => rotateBy(Math.PI / 4)}
            aria-label="Rotate left"
            className="min-h-[36px] min-w-[36px] rounded-lg px-2 py-1 text-xs font-bold text-ink hover:bg-slate-100"
          >
            ↺
          </button>
          <button
            type="button"
            onClick={() => rotateBy(-Math.PI / 4)}
            aria-label="Rotate right"
            className="min-h-[36px] min-w-[36px] rounded-lg px-2 py-1 text-xs font-bold text-ink hover:bg-slate-100"
          >
            ↻
          </button>
          <button
            type="button"
            onClick={() => zoomBy(1.18)}
            aria-label="Zoom in"
            className="min-h-[36px] min-w-[36px] rounded-lg px-2 py-1 text-xs font-bold text-ink hover:bg-slate-100"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => zoomBy(0.84)}
            aria-label="Zoom out"
            className="min-h-[36px] min-w-[36px] rounded-lg px-2 py-1 text-xs font-bold text-ink hover:bg-slate-100"
          >
            −
          </button>
          <button
            type="button"
            onClick={resetCamera}
            className="min-h-[36px] rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-brand hover:bg-brand/10"
          >
            {s.resetView}
          </button>
        </div>
      </div>

      <p className="text-center text-[11px] font-medium text-slate-500">{s.interactHint}</p>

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
              <h3 className="mt-1.5 text-sm font-extrabold text-ink">
                {selectedFeature.name[language]}
              </h3>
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

          <p className="mt-1 text-xs leading-relaxed text-slate-700">
            {selectedFeature.description[language]}
          </p>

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

  if (!rawScene) {
    return (
      <div className="rounded-xl border border-edge bg-surface p-6 text-center text-sm text-slate-600">
        3D station preview is not available for this station yet. Switch to 2D Floor view.
      </div>
    );
  }

  if (expanded) {
    return (
      <div
        ref={expandedDialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={s.view3d}
        className="fixed inset-0 z-50 flex flex-col bg-card p-4"
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-brand">
            {s.view3d} — {level}
          </h2>
          <button
            ref={closeExpandedBtnRef}
            type="button"
            onClick={() => setExpanded(false)}
            className="rounded-lg border border-edge bg-surface px-3 py-1.5 text-xs font-bold text-ink focus:outline-none focus:ring-2 focus:ring-brand"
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
