import {
  computeGraphRoute,
  districtCourtGraph,
  getStationGraph,
  hasStation,
  listStations,
  type Language,
  type MapStep,
  type NavigationResponse,
  type StationDestination,
  type StationGraph,
  type StationInfo,
  type StationLandmark,
} from '@metromap/shared';

export type { Language, MapStep, NavigationResponse } from '@metromap/shared';

const STORAGE_KEY = 'metromap_active_route';

export interface PersistedNavigationState {
  version: 2;
  station: string;
  route: NavigationResponse;
  destination: string;
  landmarkId: string;
  liftFirst: boolean;
  language: Language;
}

export const quickPickOptions = districtCourtGraph.landmarks.map(({ id }) => ({ id }));
export const stationList = [districtCourtGraph.station];
export const destinationList = districtCourtGraph.destinations;
export const landmarkList = districtCourtGraph.landmarks;

const validLanguages = new Set<Language>(['en', 'mr', 'hi']);

function resolveGraph(stationId = 'district-court'): StationGraph {
  return hasStation(stationId) ? getStationGraph(stationId) : districtCourtGraph;
}

export function stationsList(): StationInfo[] {
  return listStations();
}

export function destinationsFor(stationId = 'district-court'): StationDestination[] {
  return resolveGraph(stationId).destinations;
}

export function landmarksFor(stationId = 'district-court'): StationLandmark[] {
  return resolveGraph(stationId).landmarks;
}

export function defaultLandmarkIdFor(stationId = 'district-court'): string {
  const graph = resolveGraph(stationId);
  const preferred = graph.station.defaultEntryLandmarkId;
  if (preferred && graph.landmarks.some((l) => l.id === preferred)) {
    return preferred;
  }
  return graph.landmarks[0].id;
}

function getLandmark(id: string, stationId = 'district-court'): StationLandmark {
  const graph = resolveGraph(stationId);
  return graph.landmarks.find((item) => item.id === id) ?? graph.landmarks[0];
}

export function saveRouteState(
  state: Omit<PersistedNavigationState, 'version' | 'station'> & { station?: string },
): void {
  try {
    const payload: PersistedNavigationState = {
      version: 2,
      station: state.station ?? state.route.detectedStation ?? 'district-court',
      route: state.route,
      destination: state.destination,
      landmarkId: state.landmarkId,
      liftFirst: state.liftFirst,
      language: state.language,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Private browsing can disable storage; the route still works in memory.
  }
}

export function loadSavedRouteState(): PersistedNavigationState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return null;

    const candidate = parsed as Partial<PersistedNavigationState>;
    if (
      candidate.version === 2 &&
      candidate.route &&
      Array.isArray(candidate.route.steps) &&
      typeof candidate.destination === 'string' &&
      typeof candidate.landmarkId === 'string' &&
      typeof candidate.liftFirst === 'boolean' &&
      validLanguages.has(candidate.language as Language)
    ) {
      const stationId =
        typeof candidate.station === 'string' && hasStation(candidate.station)
          ? candidate.station
          : typeof candidate.route.detectedStation === 'string' &&
              hasStation(candidate.route.detectedStation)
            ? candidate.route.detectedStation
            : 'district-court';
      const graph = resolveGraph(stationId);
      if (!graph.destinations.some((d) => d.id === candidate.destination)) {
        return null;
      }
      const validLm = graph.landmarks.some((l) => l.id === candidate.landmarkId)
        ? candidate.landmarkId
        : defaultLandmarkIdFor(stationId);

      return {
        version: 2,
        station: stationId,
        route: candidate.route,
        destination: candidate.destination,
        landmarkId: validLm,
        liftFirst: candidate.liftFirst,
        language: candidate.language as Language,
      };
    }

    // Migrate legacy v1 NavigationResponse-only entries safely
    const legacy = parsed as Partial<NavigationResponse>;
    if (Array.isArray(legacy.steps) && typeof legacy.detectedLevel === 'string') {
      const lm =
        districtCourtGraph.landmarks.find((l) => l.id === legacy.detectedLandmarkId) ??
        districtCourtGraph.landmarks.find((l) => l.level === legacy.detectedLevel) ??
        districtCourtGraph.landmarks[0];
      return {
        version: 2,
        station: districtCourtGraph.station.id,
        route: legacy as NavigationResponse,
        destination: districtCourtGraph.destinations[0].id,
        landmarkId: lm.id,
        liftFirst: false,
        language: 'en',
      };
    }

    return null;
  } catch {
    return null;
  }
}

export function saveRoute(route: NavigationResponse): void {
  const stationId =
    route.detectedStation && hasStation(route.detectedStation)
      ? route.detectedStation
      : 'district-court';
  const graph = resolveGraph(stationId);
  saveRouteState({
    station: stationId,
    route,
    destination: graph.destinations[0].id,
    landmarkId: route.detectedLandmarkId ?? defaultLandmarkIdFor(stationId),
    liftFirst: route.routeId.endsWith('-lift'),
    language: 'en',
  });
}

export function loadSavedRoute(): NavigationResponse | null {
  return loadSavedRouteState()?.route ?? null;
}

export function labelFor(
  destination: string,
  language: Language = 'en',
  stationId = 'district-court',
): string {
  const graph = resolveGraph(stationId);
  if (destination === graph.station.id) {
    return graph.station.label[language];
  }
  const stationMatch = listStations().find((s) => s.id === destination);
  if (stationMatch) {
    return stationMatch.label[language];
  }
  const item = graph.destinations.find((entry) => entry.id === destination);
  return item ? item.label[language] : destination;
}

export function landmarkLabel(
  id: string,
  language: Language = 'en',
  stationId = 'district-court',
): string {
  return getLandmark(id, stationId).label[language];
}

export function landmarkLine(id: string, stationId = 'district-court'): string {
  return getLandmark(id, stationId).line;
}

export function levelsFor(stationId = 'district-court'): string[] {
  return resolveGraph(stationId).floors.map((floor) => floor.level);
}

export function floorSvgAssetFor(stationId: string, level: string): string {
  const graph = resolveGraph(stationId);
  const floor = graph.floors.find((f) => f.level === level);
  return floor?.svgAsset ?? `/maps/${stationId}-${level.toLowerCase()}.svg`;
}

export function floorPlainNameFor(
  stationId: string,
  level: string,
  language: Language = 'en',
): string {
  const graph = resolveGraph(stationId);
  const floor = graph.floors.find((f) => f.level === level);
  return floor?.plainName[language] ?? level;
}

export function localNavigate(
  landmarkId: string,
  destination: string,
  liftFirst: boolean,
  language: Language = 'en',
  stationId = 'district-court',
): NavigationResponse {
  return computeGraphRoute(resolveGraph(stationId), landmarkId, destination, liftFirst, language)
    .route;
}

export function mapStepsFor(
  landmarkId: string,
  destination: string,
  liftFirst: boolean,
  stationId = 'district-court',
): MapStep[] {
  return computeGraphRoute(resolveGraph(stationId), landmarkId, destination, liftFirst, 'en')
    .mapSteps;
}

export interface NavigatePayload {
  stationId?: string;
  imageBase64?: string;
  query?: string;
  destination: string;
  liftFirst: boolean;
  language: Language;
  landmarkId?: string;
}

export type FallbackReason = 'offline' | 'ai-error' | 'timeout';

export interface RouteResult {
  route: NavigationResponse;
  source: 'ai' | 'offline';
  fallbackReason?: FallbackReason;
}

function resolveLandmarkFromResponse(
  aiRoute: NavigationResponse,
  fallbackLandmarkId: string,
  stationId: string,
): string {
  const graph = resolveGraph(stationId);
  if (
    aiRoute.detectedLandmarkId &&
    graph.landmarks.some((item) => item.id === aiRoute.detectedLandmarkId)
  ) {
    return aiRoute.detectedLandmarkId;
  }
  const byLevel = graph.landmarks.find((item) => item.level === aiRoute.detectedLevel);
  return byLevel?.id ?? fallbackLandmarkId;
}

export async function requestRoute(
  payload: NavigatePayload,
  landmarkId: string,
): Promise<RouteResult> {
  const stationId =
    payload.stationId && hasStation(payload.stationId) ? payload.stationId : 'district-court';

  const persistAndReturn = (
    route: NavigationResponse,
    source: 'ai' | 'offline',
    fallbackReason?: FallbackReason,
  ): RouteResult => {
    saveRouteState({
      station: stationId,
      route,
      destination: payload.destination,
      landmarkId: route.detectedLandmarkId ?? landmarkId,
      liftFirst: payload.liftFirst,
      language: payload.language,
    });
    return { route, source, ...(fallbackReason ? { fallbackReason } : {}) };
  };

  const fallback = (reason: FallbackReason): RouteResult =>
    persistAndReturn(
      localNavigate(
        landmarkId,
        payload.destination,
        payload.liftFirst,
        payload.language,
        stationId,
      ),
      'offline',
      reason,
    );

  if (!navigator.onLine) {
    return fallback('offline');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch('/api/navigate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        stationId,
        landmarkId: payload.landmarkId ?? landmarkId,
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Navigation failed: ${response.status}`);
    }
    const aiRoute = (await response.json()) as NavigationResponse;
    if (typeof aiRoute.detectedLevel !== 'string') {
      throw new Error('Invalid route response');
    }
    const resolvedLandmarkId = resolveLandmarkFromResponse(aiRoute, landmarkId, stationId);
    const localComputed = computeGraphRoute(
      resolveGraph(stationId),
      resolvedLandmarkId,
      payload.destination,
      payload.liftFirst,
      payload.language,
    );
    const route: NavigationResponse = {
      ...localComputed.route,
      detectedStation: localComputed.route.detectedStation,
      detectedLevel: localComputed.route.detectedLevel,
      detectedLandmarkId: resolvedLandmarkId,
      ...(typeof aiRoute.confidence === 'number' ? { confidence: aiRoute.confidence } : {}),
      plainLanguageLocation:
        typeof aiRoute.plainLanguageLocation === 'string' && aiRoute.plainLanguageLocation.trim()
          ? aiRoute.plainLanguageLocation
          : localComputed.route.plainLanguageLocation,
      warning: aiRoute.warning ?? localComputed.route.warning,
      feederTip: aiRoute.feederTip ?? localComputed.route.feederTip,
    };
    return persistAndReturn(route, 'ai');
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return fallback(isTimeout ? 'timeout' : 'ai-error');
  } finally {
    clearTimeout(timer);
  }
}
