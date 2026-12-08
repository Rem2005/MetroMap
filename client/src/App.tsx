import { useEffect, useRef, useState } from 'react';
import CameraModal from './components/CameraModal';
import MapViewer from './components/MapViewer';
import VoiceButton from './components/VoiceButton';
import {
  destinationList,
  labelFor,
  landmarkLabel,
  landmarkLine,
  landmarkList,
  loadSavedRoute,
  localNavigate,
  mapStepsFor,
  quickPickOptions,
  requestRoute,
  saveRoute,
  stationList,
  type Language,
  type NavigationResponse,
} from './utils/offline';
import { strings } from './utils/i18n';

function App() {
  const [station, setStation] = useState<string>(stationList[0].id);
  const [destination, setDestination] = useState<string>(destinationList[0].id);
  const [liftFirst, setLiftFirst] = useState(false);
  const [language, setLanguage] = useState<Language>('en');
  const [landmarkId, setLandmarkId] = useState(quickPickOptions[0].id);
  const [pickFloor, setPickFloor] = useState('G');
  const [route, setRoute] = useState<NavigationResponse | null>(null);
  const [routeDestination, setRouteDestination] = useState(destination);
  const [mapSteps, setMapSteps] = useState(() => mapStepsFor(quickPickOptions[0].id, destinationList[0].id, false));
  const [activeStep, setActiveStep] = useState(0);
  const [selectedLevel, setSelectedLevel] = useState('G');
  const [source, setSource] = useState<'ai' | 'offline' | 'saved'>('offline');
  const [busy, setBusy] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const requestId = useRef(0);
  const s = strings(language);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    const saved = loadSavedRoute();
    if (saved) {
      setRoute(saved);
      setSource('saved');
      if (saved.detectedLevel) setSelectedLevel(saved.detectedLevel);
    }
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  const applyRoute = (result: NavigationResponse, from: 'ai' | 'offline' | 'saved', steps = mapStepsFor(landmarkId, destination, liftFirst)) => {
    setRoute(result);
    setRouteDestination(destination);
    setActiveStep(0);
    setSelectedLevel(steps[0]?.level ?? 'G');
    setSource(from);
    setMapSteps(steps);
  };

  const runNavigation = async (imageBase64?: string, query?: string, override?: { liftFirst?: boolean; language?: Language }) => {
    const lift = override?.liftFirst ?? liftFirst;
    const lang = override?.language ?? language;
    const id = ++requestId.current;
    setBusy(true);
    const result = await requestRoute({
      destination,
      liftFirst: lift,
      language: lang,
      landmarkId,
      ...(imageBase64 ? { imageBase64 } : {}),
      ...(query ? { query } : {}),
    }, landmarkId);
    if (id !== requestId.current) return;
    setBusy(false);

    const detected = result.route.detectedLandmarkId;
    const resolvedLandmarkId = detected && landmarkList.some((item) => item.id === detected)
      ? detected
      : landmarkId;
    if (resolvedLandmarkId !== landmarkId) {
      setLandmarkId(resolvedLandmarkId);
    }
    const resolvedLevel = result.route.detectedLevel || landmarkList.find((item) => item.id === resolvedLandmarkId)?.level;
    if (resolvedLevel) {
      setPickFloor(resolvedLevel);
    }

    const nextSteps = result.route.mapSteps ?? mapStepsFor(resolvedLandmarkId, destination, lift);
    applyRoute(result.route, result.source, nextSteps);
  };

  // Toggle and language changes must recalculate the displayed route immediately,
  // even offline, then refresh from the API when possible.
  const refreshRouteLocally = (lift: boolean, lang: Language) => {
    const result = localNavigate(landmarkId, destination, lift, lang);
    saveRoute(result);
    applyRoute(result, 'offline', mapStepsFor(landmarkId, destination, lift));
  };

  const toggleLiftFirst = () => {
    const next = !liftFirst;
    setLiftFirst(next);
    if (!route) return;
    refreshRouteLocally(next, language);
    if (navigator.onLine) {
      const location = landmarkLabel(landmarkId, language);
      void runNavigation(undefined, `I am at ${location} and want to go to ${labelFor(destination, language)}.`, { liftFirst: next });
    }
  };

  const changeLanguage = (next: Language) => {
    setLanguage(next);
    if (!route) return;
    refreshRouteLocally(liftFirst, next);
    if (navigator.onLine) {
      const location = landmarkLabel(landmarkId, next);
      void runNavigation(undefined, `I am at ${location} and want to go to ${labelFor(destination, next)}.`, { language: next });
    }
  };

  const showRoute = () => {
    const location = landmarkLabel(landmarkId, language);
    void runNavigation(undefined, `I am at ${location} and want to go to ${labelFor(destination, language)}.`);
  };

  const pickLocation = (id: string) => {
    setLandmarkId(id);
    const result = localNavigate(id, destination, liftFirst, language);
    saveRoute(result);
    applyRoute(result, 'offline', mapStepsFor(id, destination, liftFirst));
  };

  const totalSteps = Math.max(route?.steps.length ?? 0, mapSteps.length, 1);
  const currentMapStep = mapSteps.length ? mapSteps[Math.min(activeStep, mapSteps.length - 1)] : null;
  const currentText = route?.steps[Math.min(activeStep, route.steps.length - 1)] ?? '';

  const nextStep = () => {
    const next = Math.min(activeStep + 1, totalSteps - 1);
    setActiveStep(next);
    const step = mapSteps[Math.min(next, mapSteps.length - 1)];
    if (step) setSelectedLevel(step.level);
  };

  const selectStep = (index: number) => {
    const clamped = Math.max(0, Math.min(index, totalSteps - 1));
    setActiveStep(clamped);
    const step = mapSteps[Math.min(clamped, mapSteps.length - 1)];
    if (step) setSelectedLevel(step.level);
  };

  const lineColors: Record<string, string> = { purple: 'bg-brand', aqua: 'bg-aqua', neutral: 'bg-slate-400' };

  return (
    <main className="min-h-screen bg-surface text-ink">
      <div className="mx-auto flex min-h-screen w-full max-w-lg flex-col gap-6 px-5 py-10">
        <header>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-4xl font-extrabold tracking-tight text-brand">MetroMap</h1>
              <p className="mt-1 text-base font-medium text-slate-600">{s.subtitle}</p>
            </div>
            <span className={`mt-1 rounded-full px-3 py-1 text-xs font-bold text-white ${online ? 'bg-route' : 'bg-slate-500'}`}>
              {online ? s.online : s.offline}
            </span>
          </div>
        </header>

        <section className="rounded-2xl border border-edge bg-card p-5 shadow-sm">
          <label htmlFor="station" className="block text-lg font-semibold text-ink">
            {s.stationLabel}
          </label>
          <select
            id="station"
            value={station}
            onChange={(event) => setStation(event.target.value)}
            className="mt-3 w-full rounded-xl border border-edge bg-surface px-4 py-3 text-lg font-medium text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand"
          >
            {stationList.map((item) => (
              <option key={item.id} value={item.id}>{labelFor(item.id, language)}</option>
            ))}
          </select>
          <label htmlFor="destination" className="mt-4 block text-lg font-semibold text-ink">
            {s.destinationLabel}
          </label>
          <select
            id="destination"
            value={destination}
            onChange={(event) => setDestination(event.target.value)}
            className="mt-3 w-full rounded-xl border border-edge bg-surface px-4 py-3 text-lg font-medium text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand"
          >
            {destinationList.map((item) => (
              <option key={item.id} value={item.id}>{labelFor(item.id, language)}</option>
            ))}
          </select>
          <div className="mt-3 flex flex-wrap gap-2 text-xs font-bold">
            <span className="rounded-full bg-brand/10 px-2 py-1 text-brand">● {s.purpleLine}</span>
            <span className="rounded-full bg-aqua/10 px-2 py-1 text-aqua">● {s.aquaLine}</span>
          </div>
          <label htmlFor="language" className="mt-4 block text-sm font-semibold text-slate-600">
            {s.languageLabel}
          </label>
          <select
            id="language"
            value={language}
            onChange={(event) => changeLanguage(event.target.value as Language)}
            className="mt-2 w-full rounded-xl border border-edge bg-surface px-4 py-3 text-base font-medium text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand"
          >
            <option value="en">{s.languageEnglish}</option>
            <option value="mr">{s.languageMarathi}</option>
            <option value="hi">{s.languageHindi}</option>
          </select>
        </section>

        <section className="flex items-center justify-between gap-4 rounded-2xl border border-edge bg-card p-5 shadow-sm">
          <div>
            <p className="text-lg font-semibold text-ink">{s.liftFirst}</p>
            <p className="mt-1 text-sm text-slate-600">{s.liftFirstHint}</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-label={s.liftFirst}
            aria-checked={liftFirst}
            onClick={toggleLiftFirst}
            className={`relative h-8 w-14 shrink-0 overflow-hidden rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2 focus:ring-offset-surface ${liftFirst ? 'bg-brand' : 'bg-slate-300'}`}
          >
            <span
              aria-hidden="true"
              className={`absolute left-1 top-1 h-6 w-6 rounded-full bg-white shadow transition-transform ${liftFirst ? 'translate-x-6' : 'translate-x-0'}`}
            />
          </button>
        </section>

        <section className="rounded-2xl border border-edge bg-card p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-ink">{s.inFront}</h2>
          <p className="mt-1 text-sm text-slate-600">{s.inFrontHint}</p>
          <div className="mt-3 flex gap-2 overflow-x-auto" role="group" aria-label={s.chooseFloor}>
            {['G', 'L1', 'L2', 'B1', 'B2'].map((floor) => (
              <button
                key={floor}
                type="button"
                onClick={() => setPickFloor(floor)}
                aria-pressed={pickFloor === floor}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-brand ${
                  pickFloor === floor ? 'bg-brand text-white' : 'bg-surface text-ink'
                }`}
              >
                {floor}
              </button>
            ))}
          </div>
          {([
            ['gate', s.catGate],
            ['station', s.catStation],
            ['ticket', s.catTicket],
            ['lift', s.catLift],
            ['stairs', s.catStairs],
          ] as const).map(([category, heading]) => {
            const items = landmarkList.filter((item) => item.level === pickFloor && item.category === category);
            if (!items.length) return null;
            return (
              <div key={category} className="mt-3">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{heading}</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {items.map((item) => {
                    const active = landmarkId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => { setPickFloor(item.level); pickLocation(item.id); }}
                        aria-pressed={active}
                        className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-brand ${
                          active ? 'border-brand bg-brand text-white' : 'border-edge bg-surface text-ink'
                        }`}
                      >
                        <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${active ? 'bg-white' : lineColors[landmarkLine(item.id)] ?? 'bg-slate-400'}`} />
                        {landmarkLabel(item.id, language)}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={showRoute}
            disabled={busy}
            className="rounded-2xl bg-brand px-5 py-4 text-lg font-extrabold text-white shadow focus:outline-none focus:ring-4 focus:ring-brand/30 disabled:opacity-50"
          >
            {busy ? s.finding : s.showWay}
          </button>
          <button
            type="button"
            onClick={() => setCameraOpen(true)}
            disabled={busy}
            className="rounded-2xl border-2 border-brand bg-card px-5 py-4 text-lg font-extrabold text-brand focus:outline-none focus:ring-4 focus:ring-brand/20 disabled:opacity-50"
          >
            {s.snapSignboard}
          </button>
        </div>

        <VoiceButton language={language} text={currentText} disabled={busy} onTranscript={(text) => { void runNavigation(undefined, text); }} />

        {route && (
          <>
            <MapViewer
              language={language}
              station={station}
              routeId={route.routeId}
              step={currentMapStep}
              mapSteps={mapSteps}
              activeStep={activeStep}
              totalSteps={totalSteps}
              level={selectedLevel}
              liftFirst={liftFirst}
              hasRoute={true}
              initialViewMode="2d"
              onLevelChange={setSelectedLevel}
              onStepSelect={selectStep}
              onSelectLandmark={(id) => {
                const lm = landmarkList.find((item) => item.id === id);
                if (lm) setPickFloor(lm.level);
                pickLocation(id);
              }}
              onNext={nextStep}
            />

            <section aria-live="polite" className="rounded-2xl border border-edge bg-card p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xl font-bold text-brand">{s.routeTo.replace('{place}', labelFor(routeDestination, language))}</h2>
                <span className="text-xs font-semibold text-slate-500">
                  {source === 'ai' ? s.aiRoute : source === 'saved' ? s.savedRoute : s.offlineRoute}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-600">{route.plainLanguageLocation}</p>
              {route.warning && (
                <p className="mt-3 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm font-semibold text-ink">{route.warning}</p>
              )}
              {route.feederTip && (
                <p className="mt-2 rounded-lg border border-aqua/30 bg-aqua/10 px-3 py-2 text-sm text-ink">{route.feederTip}</p>
              )}
              <ol className="mt-4 space-y-3">
                {route.steps.map((step, index) => (
                  <li key={index} aria-current={index === activeStep ? 'step' : undefined}>
                    <button
                      type="button"
                      onClick={() => selectStep(index)}
                      className={`flex w-full gap-3 rounded-xl p-1.5 text-left text-base leading-snug transition-colors hover:bg-surface focus:outline-none focus:ring-2 focus:ring-brand ${
                        index === activeStep ? 'bg-route/10 font-medium' : ''
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${
                          index === activeStep ? 'bg-route' : 'bg-brand-light'
                        }`}
                      >
                        {index + 1}
                      </span>
                      <span>{step}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          </>
        )}
      </div>

      <CameraModal
        language={language}
        open={cameraOpen}
        busy={busy}
        onClose={() => setCameraOpen(false)}
        onCapture={(base64) => { setCameraOpen(false); void runNavigation(base64); }}
      />
    </main>
  );
}

export default App;
