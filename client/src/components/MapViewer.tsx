import { useEffect, useMemo, useRef, useState } from 'react';
import { getStationScene3D } from '../data/stationModels3d';
import {
  floorPlainNameFor,
  floorSvgAssetFor,
  levelsFor,
  type Language,
  type MapStep,
} from '../utils/offline';
import { strings } from '../utils/i18n';
import ErrorBoundary from './ErrorBoundary';
import IsometricStation3D from './IsometricStation3D';

interface Props {
  language: Language;
  station: string;
  routeId: string;
  step: MapStep | null;
  currentStepText?: string;
  mapSteps?: MapStep[];
  activeStep: number;
  totalSteps: number;
  level: string;
  liftFirst?: boolean;
  hasRoute?: boolean;
  initialViewMode?: '2d' | '3d';
  onLevelChange: (level: string) => void;
  onStepSelect?: (index: number) => void;
  onSelectLandmark?: (landmarkId: string) => void;
  onPrev?: () => void;
  onNext: () => void;
}

export default function MapViewer({
  language,
  station,
  routeId,
  step,
  currentStepText,
  mapSteps = [],
  activeStep,
  totalSteps,
  level,
  liftFirst = false,
  hasRoute = true,
  initialViewMode = '2d',
  onLevelChange,
  onStepSelect,
  onSelectLandmark,
  onPrev,
  onNext,
}: Props) {
  const [viewMode, setViewMode] = useState<'2d' | '3d'>(initialViewMode);
  const [svgEntry, setSvgEntry] = useState<{ url: string; markup: string; error: boolean }>({
    url: '',
    markup: '',
    error: false,
  });
  const [viewBox, setViewBox] = useState({ width: 4, height: 3 });
  const [zoom, setZoom] = useState(1);
  const has3dModel = useMemo(() => getStationScene3D(station) !== null, [station]);
  const effectiveViewMode = has3dModel ? viewMode : '2d';
  const mapRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const s = strings(language);
  const url = floorSvgAssetFor(station, level);
  const svg = svgEntry.url === url ? svgEntry.markup : '';
  const svgError = svgEntry.url === url && svgEntry.error;
  const routeLevels = useMemo(
    () => new Set((hasRoute ? mapSteps : []).map((ms) => ms.level)),
    [hasRoute, mapSteps],
  );
  const floorSubtitle = floorPlainNameFor(station, level, language);

  useEffect(() => {
    if (effectiveViewMode !== '2d') return;
    let mounted = true;
    fetch(url)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        return response.text();
      })
      .then((text) => {
        if (!mounted) return;
        const match = text.match(/viewBox="\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)\s*"/);
        if (match) setViewBox({ width: Number(match[1]), height: Number(match[2]) });
        setSvgEntry({ url, markup: text, error: false });
      })
      .catch(() => {
        if (mounted) setSvgEntry({ url, markup: '', error: true });
      });
    return () => {
      mounted = false;
    };
  }, [url, effectiveViewMode]);

  // Step 1 is drawn from the user's pin; later floors use the preset route path.
  useEffect(() => {
    if (effectiveViewMode !== '2d') return;
    const root = mapRef.current;
    if (!root) return;
    root.querySelector('#path-start')?.remove();
    root.querySelectorAll('path[id^="path-"]').forEach((path) => path.classList.remove('active'));

    if (step?.pathPoints) {
      if (step.pathPoints.length > 1) {
        const svgRoot = root.querySelector('svg');
        if (!svgRoot) return;
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('id', 'path-start');
        path.setAttribute('class', 'active');
        path.setAttribute(
          'd',
          step.pathPoints.map(([x, y], i) => `${i ? 'L' : 'M'} ${x} ${y}`).join(' '),
        );
        const anchor = svgRoot.querySelector('defs')?.nextSibling ?? svgRoot.firstChild;
        if (anchor) svgRoot.insertBefore(path, anchor);
        else svgRoot.appendChild(path);
      }
      return;
    }
    root.querySelector(`#${step?.pathId ?? `path-${routeId}`}`)?.classList.add('active');
  }, [svg, routeId, step, effectiveViewMode]);

  const showPin = Boolean(hasRoute && step && step.level === level);
  const aspect = `${viewBox.width} / ${viewBox.height}`;

  // Keep the pin in view when the map is zoomed.
  useEffect(() => {
    if (effectiveViewMode !== '2d') return;
    const scroller = scrollerRef.current;
    if (!scroller || zoom === 1 || !showPin || !step) return;
    scroller.scrollLeft =
      (step.pin[0] / viewBox.width) * scroller.scrollWidth - scroller.clientWidth / 2;
    scroller.scrollTop =
      (step.pin[1] / viewBox.height) * scroller.scrollHeight - scroller.clientHeight / 2;
  }, [zoom, showPin, step, viewBox, effectiveViewMode]);

  return (
    <section
      aria-label={s.floorMap}
      className="rounded-2xl border border-edge bg-card p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-brand">
            {effectiveViewMode === '3d' ? s.view3d : s.floorMap} — {level}
          </h2>
          <p className="text-xs font-medium text-slate-600">{floorSubtitle}</p>
          {hasRoute && (
            <span className="text-xs font-semibold text-slate-500">
              {s.stepCounter
                .replace('{n}', String(Math.min(activeStep + 1, totalSteps)))
                .replace('{total}', String(totalSteps))}
            </span>
          )}
        </div>

        {has3dModel && (
          <div
            role="group"
            aria-label="Map view mode"
            className="inline-flex rounded-xl border border-edge bg-surface p-0.5"
          >
            <button
              type="button"
              onClick={() => setViewMode('2d')}
              aria-pressed={effectiveViewMode === '2d'}
              className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-bold transition-colors focus:outline-none focus:ring-2 focus:ring-brand ${
                effectiveViewMode === '2d'
                  ? 'bg-brand text-white shadow-sm'
                  : 'text-slate-600 hover:text-ink'
              }`}
            >
              {s.view2d}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              aria-pressed={effectiveViewMode === '3d'}
              className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-bold transition-colors focus:outline-none focus:ring-2 focus:ring-brand ${
                effectiveViewMode === '3d'
                  ? 'bg-brand text-white shadow-sm'
                  : 'text-slate-600 hover:text-ink'
              }`}
            >
              {s.view3d}
            </button>
          </div>
        )}
      </div>

      <div
        role="tablist"
        aria-label={s.chooseFloor}
        className="mt-3 flex gap-2 overflow-x-auto pb-1"
      >
        {levelsFor(station).map((floor) => {
          const onRoute = routeLevels.has(floor);
          return (
            <button
              key={floor}
              type="button"
              role="tab"
              aria-selected={floor === level}
              onClick={() => onLevelChange(floor)}
              className={`inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg px-3 py-2 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-brand ${
                floor === level
                  ? 'bg-brand text-white'
                  : onRoute
                    ? 'border border-route/50 bg-route/10 text-ink'
                    : 'bg-surface text-ink'
              }`}
            >
              <span>{floor}</span>
              {onRoute && (
                <span
                  aria-hidden="true"
                  className={`ml-1.5 h-2 w-2 rounded-full ${floor === level ? 'bg-white' : 'bg-route'}`}
                />
              )}
            </button>
          );
        })}
      </div>

      {effectiveViewMode === '3d' ? (
        <div className="mt-3">
          <ErrorBoundary
            fallbackTitle="3D Map unavailable"
            fallbackMessage="Switch back to 2D Floor view to continue navigating."
          >
            <IsometricStation3D
              language={language}
              station={station}
              level={level}
              step={hasRoute ? step : null}
              mapSteps={mapSteps}
              activeStep={activeStep}
              liftFirst={liftFirst}
              hasRoute={hasRoute}
              onLevelChange={onLevelChange}
              onStepSelect={onStepSelect}
              onSelectLandmark={onSelectLandmark}
            />
          </ErrorBoundary>
        </div>
      ) : (
        <>
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, z - 0.5))}
              disabled={zoom <= 1}
              aria-label="Zoom out"
              className="min-h-[40px] min-w-[40px] rounded-lg border border-edge bg-surface px-3 py-1.5 text-sm font-bold text-ink disabled:opacity-40"
            >
              −
            </button>
            <span className="min-w-12 text-center text-xs font-bold text-slate-500">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, z + 0.5))}
              disabled={zoom >= 3}
              aria-label="Zoom in"
              className="min-h-[40px] min-w-[40px] rounded-lg border border-edge bg-surface px-3 py-1.5 text-sm font-bold text-ink disabled:opacity-40"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              disabled={zoom === 1}
              className="min-h-[40px] rounded-lg border border-edge bg-surface px-3 py-1.5 text-xs font-bold text-ink disabled:opacity-40"
            >
              {s.resetView}
            </button>
          </div>

          <div
            ref={scrollerRef}
            className="relative mt-3 w-full overflow-auto rounded-xl border border-edge bg-surface"
            style={{ aspectRatio: aspect }}
          >
            {svgError ? (
              <div
                role="alert"
                className="flex h-full min-h-[160px] items-center justify-center p-4 text-center text-sm font-semibold text-slate-600"
              >
                {s.mapLoadError}
              </div>
            ) : (
              <div className="relative" style={{ width: `${zoom * 100}%`, aspectRatio: aspect }}>
                <div
                  ref={mapRef}
                  className="floor-map absolute inset-0 [&>svg]:h-full [&>svg]:w-full"
                  dangerouslySetInnerHTML={{ __html: svg }}
                />
                {showPin && step && (
                  <div
                    className="absolute -translate-x-1/2 -translate-y-full"
                    style={{
                      left: `${(step.pin[0] / viewBox.width) * 100}%`,
                      top: `${(step.pin[1] / viewBox.height) * 100}%`,
                    }}
                  >
                    <div className="flex flex-col items-center">
                      <span className="whitespace-nowrap rounded-full bg-route px-2 py-0.5 text-xs font-extrabold text-white shadow-lg">
                        {s.youAreHere}
                      </span>
                      <span className="h-4 w-4 animate-pulse rounded-full border-2 border-white bg-route shadow-[0_0_12px_#10B981]" />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <details className="mt-3 rounded-xl border border-edge bg-surface p-3">
            <summary className="cursor-pointer text-sm font-bold text-brand focus:outline-none focus:ring-2 focus:ring-brand">
              {s.legendLabel}
            </summary>
            <img
              src="/index-legend.svg"
              alt={s.legendLabel}
              className="mt-3 w-full rounded-lg border border-edge bg-white"
            />
          </details>
        </>
      )}

      {hasRoute && currentStepText && (
        <div
          aria-live="polite"
          className="mt-3 rounded-xl border border-route/30 bg-route/10 px-3.5 py-2.5 text-sm text-ink"
        >
          <span className="mr-1.5 text-xs font-extrabold uppercase tracking-wide text-route-dark">
            {s.activeInstruction}:
          </span>
          <span className="font-medium">{currentStepText}</span>
        </div>
      )}

      {hasRoute && (
        <div className="mt-3 flex gap-2">
          {onPrev && (
            <button
              type="button"
              onClick={onPrev}
              disabled={activeStep <= 0}
              className="rounded-xl border border-edge bg-surface px-4 py-3 text-base font-bold text-ink focus:outline-none focus:ring-2 focus:ring-brand disabled:cursor-not-allowed disabled:opacity-40"
            >
              {s.prevStep}
            </button>
          )}
          <button
            type="button"
            onClick={onNext}
            disabled={activeStep >= totalSteps - 1}
            className="flex-1 rounded-xl bg-route px-5 py-3 text-base font-extrabold text-white focus:outline-none focus:ring-2 focus:ring-route/50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {s.nextStep}
          </button>
        </div>
      )}
    </section>
  );
}
