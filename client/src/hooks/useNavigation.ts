import { useEffect, useRef, useState } from 'react';
import {
  destinationList,
  labelFor,
  landmarkLabel,
  landmarkList,
  loadSavedRouteState,
  localNavigate,
  mapStepsFor,
  quickPickOptions,
  requestRoute,
  saveRouteState,
  stationList,
  type Language,
  type MapStep,
  type NavigationResponse,
} from '../utils/offline';

export type RouteSource = 'ai' | 'offline' | 'saved';

export function useNavigation() {
  const [station, setStation] = useState<string>(stationList[0].id);
  const [destination, setDestination] = useState<string>(destinationList[0].id);
  const [liftFirst, setLiftFirst] = useState(false);
  const [language, setLanguage] = useState<Language>('en');
  const [landmarkId, setLandmarkId] = useState(quickPickOptions[0].id);
  const [pickFloor, setPickFloor] = useState('G');
  const [route, setRoute] = useState<NavigationResponse | null>(null);
  const [routeDestination, setRouteDestination] = useState<string>(destinationList[0].id);
  const [mapSteps, setMapSteps] = useState<MapStep[]>(() =>
    mapStepsFor(quickPickOptions[0].id, destinationList[0].id, false),
  );
  const [activeStep, setActiveStep] = useState(0);
  const [selectedLevel, setSelectedLevel] = useState('G');
  const [source, setSource] = useState<RouteSource>('offline');
  const [busy, setBusy] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    const saved = loadSavedRouteState();
    if (!saved) return;
    setDestination(saved.destination);
    setRouteDestination(saved.destination);
    setLandmarkId(saved.landmarkId);
    setLiftFirst(saved.liftFirst);
    setLanguage(saved.language);
    setRoute(saved.route);
    setSource('saved');
    const savedSteps = saved.route.mapSteps ?? mapStepsFor(saved.landmarkId, saved.destination, saved.liftFirst);
    setMapSteps(savedSteps);
    setActiveStep(0);
    const level = saved.route.detectedLevel || savedSteps[0]?.level || 'G';
    setPickFloor(level);
    setSelectedLevel(level);
  }, []);

  const applyRoute = (
    result: NavigationResponse,
    from: RouteSource,
    steps: MapStep[],
    dest = destination,
  ) => {
    setRoute(result);
    setRouteDestination(dest);
    setActiveStep(0);
    setSelectedLevel(steps[0]?.level ?? result.detectedLevel ?? 'G');
    setSource(from);
    setMapSteps(steps);
  };

  const runNavigation = async (
    imageBase64?: string,
    query?: string,
    override?: { liftFirst?: boolean; language?: Language },
  ) => {
    const lift = override?.liftFirst ?? liftFirst;
    const lang = override?.language ?? language;
    const id = ++requestId.current;
    setBusy(true);
    const result = await requestRoute(
      {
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

    const detected = result.route.detectedLandmarkId;
    const resolvedLandmarkId =
      detected && landmarkList.some((item) => item.id === detected) ? detected : landmarkId;
    if (resolvedLandmarkId !== landmarkId) {
      setLandmarkId(resolvedLandmarkId);
    }
    const resolvedLevel =
      result.route.detectedLevel ||
      landmarkList.find((item) => item.id === resolvedLandmarkId)?.level;
    if (resolvedLevel) {
      setPickFloor(resolvedLevel);
    }

    const nextSteps = result.route.mapSteps ?? mapStepsFor(resolvedLandmarkId, destination, lift);
    applyRoute(result.route, result.source, nextSteps, destination);
  };

  const refreshRouteLocally = (lift: boolean, lang: Language) => {
    const result = localNavigate(landmarkId, destination, lift, lang);
    saveRouteState({ route: result, destination, landmarkId, liftFirst: lift, language: lang });
    applyRoute(result, 'offline', result.mapSteps ?? mapStepsFor(landmarkId, destination, lift));
  };

  const toggleLiftFirst = () => {
    const next = !liftFirst;
    setLiftFirst(next);
    if (!route) return;
    refreshRouteLocally(next, language);
    if (navigator.onLine) {
      const location = landmarkLabel(landmarkId, language);
      void runNavigation(
        undefined,
        `I am at ${location} and want to go to ${labelFor(destination, language)}.`,
        { liftFirst: next },
      );
    }
  };

  const changeLanguage = (next: Language) => {
    setLanguage(next);
    if (!route) return;
    refreshRouteLocally(liftFirst, next);
    if (navigator.onLine) {
      const location = landmarkLabel(landmarkId, next);
      void runNavigation(
        undefined,
        `I am at ${location} and want to go to ${labelFor(destination, next)}.`,
        { language: next },
      );
    }
  };

  const showRoute = () => {
    const location = landmarkLabel(landmarkId, language);
    void runNavigation(
      undefined,
      `I am at ${location} and want to go to ${labelFor(destination, language)}.`,
    );
  };

  const pickLocation = (id: string) => {
    setLandmarkId(id);
    const lm = landmarkList.find((item) => item.id === id);
    if (lm) setPickFloor(lm.level);
    const result = localNavigate(id, destination, liftFirst, language);
    saveRouteState({ route: result, destination, landmarkId: id, liftFirst, language });
    applyRoute(result, 'offline', result.mapSteps ?? mapStepsFor(id, destination, liftFirst));
  };

  const totalSteps = Math.max(route?.steps.length ?? 0, mapSteps.length, 1);
  const currentMapStep = mapSteps.length ? mapSteps[Math.min(activeStep, mapSteps.length - 1)] : null;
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
    setStation,
    destination,
    setDestination,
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
