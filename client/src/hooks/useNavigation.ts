import { useRef, useState } from 'react';
import {
  defaultLandmarkIdFor,
  destinationsFor,
  labelFor,
  landmarkLabel,
  landmarksFor,
  levelsFor,
  loadSavedRouteState,
  localNavigate,
  mapStepsFor,
  requestRoute,
  saveRouteState,
  stationsList,
  type FallbackReason,
  type Language,
  type MapStep,
  type NavigationResponse,
} from '../utils/offline';

export type RouteSource = 'ai' | 'offline' | 'saved';

export function useNavigation() {
  const [initialSaved] = useState(() => loadSavedRouteState());
  const defaultStationId = initialSaved?.station ?? stationsList()[0].id;
  const defaultDests = destinationsFor(defaultStationId);
  const defaultLandmarks = landmarksFor(defaultStationId);
  const defaultLandmarkId = initialSaved?.landmarkId ?? defaultLandmarkIdFor(defaultStationId);
  const defaultLandmarkObj =
    defaultLandmarks.find((item) => item.id === defaultLandmarkId) ?? defaultLandmarks[0];
  const defaultDestId = initialSaved?.destination ?? defaultDests[0].id;

  const [station, setStationState] = useState<string>(defaultStationId);
  const [destination, setDestination] = useState<string>(defaultDestId);
  const [liftFirst, setLiftFirst] = useState(initialSaved?.liftFirst ?? false);
  const [language, setLanguage] = useState<Language>(initialSaved?.language ?? 'en');
  const [landmarkId, setLandmarkId] = useState(defaultLandmarkId);
  const [pickFloor, setPickFloor] = useState<string>(
    initialSaved?.route.detectedLevel ?? defaultLandmarkObj.level,
  );
  const [route, setRoute] = useState<NavigationResponse | null>(initialSaved?.route ?? null);
  const [routeDestination, setRouteDestination] = useState<string>(defaultDestId);
  const [mapSteps, setMapSteps] = useState<MapStep[]>(() =>
    initialSaved
      ? (initialSaved.route.mapSteps ??
        mapStepsFor(
          initialSaved.landmarkId,
          initialSaved.destination,
          initialSaved.liftFirst,
          defaultStationId,
        ))
      : mapStepsFor(defaultLandmarkId, defaultDestId, false, defaultStationId),
  );
  const [activeStep, setActiveStep] = useState(0);
  const [selectedLevel, setSelectedLevel] = useState<string>(
    initialSaved?.route.detectedLevel ?? defaultLandmarkObj.level,
  );
  const [source, setSource] = useState<RouteSource>(initialSaved ? 'saved' : 'offline');
  const [aiFallbackReason, setAiFallbackReason] = useState<FallbackReason | null>(null);
  const [busy, setBusy] = useState(false);
  const requestId = useRef(0);

  const applyRoute = (
    result: NavigationResponse,
    from: RouteSource,
    steps: MapStep[],
    dest = destination,
    fallbackReason: FallbackReason | null = null,
  ) => {
    setRoute(result);
    setRouteDestination(dest);
    setActiveStep(0);
    setSelectedLevel(steps[0]?.level ?? result.detectedLevel ?? levelsFor(station)[0] ?? 'G');
    setSource(from);
    setAiFallbackReason(fallbackReason);
    setMapSteps(steps);
  };

  const selectStation = (nextStation: string) => {
    const stations = stationsList();
    if (!stations.some((item) => item.id === nextStation)) return;

    ++requestId.current;
    setBusy(false);

    const nextDests = destinationsFor(nextStation);
    const nextLandmarks = landmarksFor(nextStation);
    const nextLmId = defaultLandmarkIdFor(nextStation);
    const nextLm = nextLandmarks.find((item) => item.id === nextLmId) ?? nextLandmarks[0];
    const nextDest = nextDests[0].id;

    setStationState(nextStation);
    setDestination(nextDest);
    setLandmarkId(nextLm.id);
    setPickFloor(nextLm.level);
    setRoute(null);
    setRouteDestination(nextDest);
    setActiveStep(0);
    setSelectedLevel(nextLm.level);
    setSource('offline');
    setAiFallbackReason(null);
    setMapSteps(mapStepsFor(nextLm.id, nextDest, liftFirst, nextStation));
  };

  const runNavigation = async (
    imageBase64?: string,
    query?: string,
    override?: { liftFirst?: boolean; language?: Language },
  ) => {
    const targetStation = station;
    const lift = override?.liftFirst ?? liftFirst;
    const lang = override?.language ?? language;
    const id = ++requestId.current;
    setBusy(true);
    const result = await requestRoute(
      {
        stationId: targetStation,
        destination,
        liftFirst: lift,
        language: lang,
        landmarkId,
        ...(imageBase64 ? { imageBase64 } : {}),
        ...(query ? { query } : {}),
      },
      landmarkId,
    );
    if (id !== requestId.current) return;
    setBusy(false);

    const stationLandmarks = landmarksFor(targetStation);
    const detected = result.route.detectedLandmarkId;
    const resolvedLandmarkId =
      detected && stationLandmarks.some((item) => item.id === detected) ? detected : landmarkId;
    if (resolvedLandmarkId !== landmarkId) {
      setLandmarkId(resolvedLandmarkId);
    }
    const resolvedLevel =
      result.route.detectedLevel ||
      stationLandmarks.find((item) => item.id === resolvedLandmarkId)?.level;
    if (resolvedLevel) {
      setPickFloor(resolvedLevel);
    }

    const nextSteps =
      result.route.mapSteps ?? mapStepsFor(resolvedLandmarkId, destination, lift, targetStation);
    const showAiFallback =
      result.fallbackReason === 'ai-error' || result.fallbackReason === 'timeout'
        ? result.fallbackReason
        : null;
    applyRoute(result.route, result.source, nextSteps, destination, showAiFallback);
  };

  const refreshRouteLocally = (dest: string, lift: boolean, lang: Language) => {
    const result = localNavigate(landmarkId, dest, lift, lang, station);
    saveRouteState({
      station,
      route: result,
      destination: dest,
      landmarkId,
      liftFirst: lift,
      language: lang,
    });
    applyRoute(
      result,
      'offline',
      result.mapSteps ?? mapStepsFor(landmarkId, dest, lift, station),
      dest,
      null,
    );
  };

  const selectDestination = (nextDest: string) => {
    setDestination(nextDest);
    if (!route) {
      setRouteDestination(nextDest);
      setMapSteps(mapStepsFor(landmarkId, nextDest, liftFirst, station));
      return;
    }
    ++requestId.current;
    setBusy(false);
    refreshRouteLocally(nextDest, liftFirst, language);
  };

  const toggleLiftFirst = () => {
    const next = !liftFirst;
    setLiftFirst(next);
    if (!route) {
      setMapSteps(mapStepsFor(landmarkId, destination, next, station));
      return;
    }
    refreshRouteLocally(destination, next, language);
    if (navigator.onLine) {
      const location = landmarkLabel(landmarkId, language, station);
      void runNavigation(
        undefined,
        `I am at ${location} and want to go to ${labelFor(destination, language, station)}.`,
        { liftFirst: next },
      );
    }
  };

  const changeLanguage = (next: Language) => {
    setLanguage(next);
    if (!route) return;
    refreshRouteLocally(destination, liftFirst, next);
    if (navigator.onLine) {
      const location = landmarkLabel(landmarkId, next, station);
      void runNavigation(
        undefined,
        `I am at ${location} and want to go to ${labelFor(destination, next, station)}.`,
        { language: next },
      );
    }
  };

  const showRoute = () => {
    const location = landmarkLabel(landmarkId, language, station);
    void runNavigation(
      undefined,
      `I am at ${location} and want to go to ${labelFor(destination, language, station)}.`,
    );
  };

  const pickLocation = (id: string) => {
    setLandmarkId(id);
    const lm = landmarksFor(station).find((item) => item.id === id);
    if (lm) setPickFloor(lm.level);
    const result = localNavigate(id, destination, liftFirst, language, station);
    saveRouteState({ station, route: result, destination, landmarkId: id, liftFirst, language });
    applyRoute(
      result,
      'offline',
      result.mapSteps ?? mapStepsFor(id, destination, liftFirst, station),
      destination,
      null,
    );
  };

  const totalSteps = Math.max(route?.steps.length ?? 0, mapSteps.length, 1);
  const currentMapStep = mapSteps.length
    ? mapSteps[Math.min(activeStep, mapSteps.length - 1)]
    : null;
  const currentText = route?.steps[Math.min(activeStep, route.steps.length - 1)] ?? '';

  const selectStep = (index: number) => {
    const clamped = Math.max(0, Math.min(index, totalSteps - 1));
    setActiveStep(clamped);
    const step = mapSteps[Math.min(clamped, mapSteps.length - 1)];
    if (step) setSelectedLevel(step.level);
  };

  const nextStep = () => {
    selectStep(activeStep + 1);
  };

  return {
    station,
    setStation: selectStation,
    selectStation,
    destination,
    setDestination: selectDestination,
    selectDestination,
    liftFirst,
    language,
    landmarkId,
    pickFloor,
    setPickFloor,
    route,
    routeDestination,
    mapSteps,
    activeStep,
    totalSteps,
    currentMapStep,
    currentText,
    selectedLevel,
    setSelectedLevel,
    source,
    aiFallbackReason,
    busy,
    runNavigation,
    toggleLiftFirst,
    changeLanguage,
    showRoute,
    pickLocation,
    selectStep,
    nextStep,
  };
}
