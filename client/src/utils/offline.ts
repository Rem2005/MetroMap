import {
  computeGraphRoute,
  districtCourtGraph,
  type Language,
  type MapStep,
  type NavigationResponse,
} from '@metromap/shared';
import stationsUrl from '../data/stations.json?url';

export type { Language, MapStep, NavigationResponse } from '@metromap/shared';

const STORAGE_KEY = 'metromap_active_route';

// Referencing the URL keeps stations.json as a separate precached asset for offline use.
export const stationsAssetUrl = stationsUrl;
export const quickPickOptions = districtCourtGraph.landmarks.map(({ id }) => ({ id }));
export const stationList = [districtCourtGraph.station];
export const destinationList = districtCourtGraph.destinations;
export const landmarkList = districtCourtGraph.landmarks;

const getLandmark = (id: string) =>
  districtCourtGraph.landmarks.find((item) => item.id === id) ?? districtCourtGraph.landmarks[0];

export function saveRoute(route: NavigationResponse): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(route));
  } catch {
    // Private browsing can disable storage; the route still works in memory.
  }
}

export function loadSavedRoute(): NavigationResponse | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value ? (JSON.parse(value) as NavigationResponse) : null;
  } catch {
    return null;
  }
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

export function mapStepsFor(landmarkId: string, destination: string, liftFirst: boolean): MapStep[] {
  return computeGraphRoute(districtCourtGraph, landmarkId, destination, liftFirst, 'en').mapSteps;
}

export interface NavigatePayload {
  imageBase64?: string;
  query?: string;
  destination: string;
  liftFirst: boolean;
  language: Language;
}

export interface RouteResult {
  route: NavigationResponse;
  source: 'ai' | 'offline';
}

export async function requestRoute(payload: NavigatePayload, landmarkId: string): Promise<RouteResult> {
  const fallback = (): RouteResult => ({
    route: localNavigate(landmarkId, payload.destination, payload.liftFirst, payload.language),
    source: 'offline',
  });

  if (!navigator.onLine) {
    const result = fallback();
    saveRoute(result.route);
    return result;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch('/api/navigate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Navigation failed: ${response.status}`);
    }
    const aiRoute = (await response.json()) as NavigationResponse;
    if (!Array.isArray(aiRoute.steps)) {
      throw new Error('Invalid route response');
    }
    const localComputed = computeGraphRoute(
      districtCourtGraph,
      landmarkId,
      payload.destination,
      payload.liftFirst,
      payload.language,
    );
    const route = { ...aiRoute, routeId: localComputed.route.routeId };
    saveRoute(route);
    return { route, source: 'ai' };
  } catch {
    const result = fallback();
    saveRoute(result.route);
    return result;
  } finally {
    clearTimeout(timer);
  }
}
