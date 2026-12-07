import {
  computeGraphRoute,
  districtCourtGraph,
  type Language,
  type MapStep,
  type NavigationResponse,
} from '@metromap/shared';

export type { Language, MapStep, NavigationResponse } from '@metromap/shared';

const STORAGE_KEY = 'metromap_active_route';

export interface PersistedNavigationState {
  version: 2;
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
const getLandmark = (id: string) =>
  districtCourtGraph.landmarks.find((item) => item.id === id) ?? districtCourtGraph.landmarks[0];

export function saveRouteState(state: Omit<PersistedNavigationState, 'version'>): void {
  try {
    const payload: PersistedNavigationState = { version: 2, ...state };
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

    // Support version 2 full state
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
      return candidate as PersistedNavigationState;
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
  saveRouteState({
    route,
    destination: districtCourtGraph.destinations[0].id,
    landmarkId: route.detectedLandmarkId ?? districtCourtGraph.landmarks[0].id,
    liftFirst: route.routeId.endsWith('-lift'),
    language: 'en',
  });
}

export function loadSavedRoute(): NavigationResponse | null {
  return loadSavedRouteState()?.route ?? null;
}

export function labelFor(destination: string, language: Language = 'en'): string {
  if (destination === districtCourtGraph.station.id) {
    return districtCourtGraph.station.label[language];
  }
  const item = districtCourtGraph.destinations.find((entry) => entry.id === destination);
  return item ? item.label[language] : destination;
}

export function landmarkLabel(id: string, language: Language = 'en'): string {
  return getLandmark(id).label[language];
}

export function landmarkLine(id: string): string {
  return getLandmark(id).line;
}

export function levelsFor(_station: string): string[] {
  return districtCourtGraph.floors.map((floor) => floor.level);
}

export function localNavigate(
  landmarkId: string,
  destination: string,
  liftFirst: boolean,
  language: Language = 'en',
): NavigationResponse {
  return computeGraphRoute(districtCourtGraph, landmarkId, destination, liftFirst, language).route;
}

export function mapStepsFor(
  landmarkId: string,
  destination: string,
  liftFirst: boolean,
): MapStep[] {
  return computeGraphRoute(districtCourtGraph, landmarkId, destination, liftFirst, 'en').mapSteps;
}

export interface NavigatePayload {
  imageBase64?: string;
  query?: string;
  destination: string;
  liftFirst: boolean;
  language: Language;
  landmarkId?: string;
}

export interface RouteResult {
  route: NavigationResponse;
  source: 'ai' | 'offline';
}

function resolveLandmarkFromResponse(
  aiRoute: NavigationResponse,
  fallbackLandmarkId: string,
): string {
  if (
    aiRoute.detectedLandmarkId &&
    districtCourtGraph.landmarks.some((item) => item.id === aiRoute.detectedLandmarkId)
  ) {
    return aiRoute.detectedLandmarkId;
  }
  const byLevel = districtCourtGraph.landmarks.find((item) => item.level === aiRoute.detectedLevel);
  return byLevel?.id ?? fallbackLandmarkId;
}

export async function requestRoute(
  payload: NavigatePayload,
  landmarkId: string,
): Promise<RouteResult> {
  const persistAndReturn = (route: NavigationResponse, source: 'ai' | 'offline'): RouteResult => {
    saveRouteState({
      route,
      destination: payload.destination,
      landmarkId: route.detectedLandmarkId ?? landmarkId,
      liftFirst: payload.liftFirst,
      language: payload.language,
    });
    return { route, source };
  };

  const fallback = (): RouteResult =>
    persistAndReturn(
      localNavigate(landmarkId, payload.destination, payload.liftFirst, payload.language),
      'offline',
    );

  if (!navigator.onLine) {
    return fallback();
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch('/api/navigate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, landmarkId: payload.landmarkId ?? landmarkId }),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Navigation failed: ${response.status}`);
    }
    const aiRoute = (await response.json()) as NavigationResponse;
    if (typeof aiRoute.detectedLevel !== 'string') {
      throw new Error('Invalid route response');
    }
    const resolvedLandmarkId = resolveLandmarkFromResponse(aiRoute, landmarkId);
    const localComputed = computeGraphRoute(
      districtCourtGraph,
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
  } catch {
    return fallback();
  } finally {
    clearTimeout(timer);
  }
}
