import { useState } from 'react';
import CameraModal from './components/CameraModal';
import ErrorBoundary from './components/ErrorBoundary';
import MapViewer from './components/MapViewer';
import VoiceButton from './components/VoiceButton';
import { useNavigation } from './hooks/useNavigation';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  destinationsFor,
  labelFor,
  landmarkLabel,
  landmarkLine,
  landmarksFor,
  levelsFor,
  stationsList,
  type Language,
} from './utils/offline';
import { strings } from './utils/i18n';

const LINE_COLORS: Record<string, string> = {
  purple: 'bg-brand',
  aqua: 'bg-aqua',
  neutral: 'bg-slate-400',
};

function App() {
  const [cameraOpen, setCameraOpen] = useState(false);
  const online = useOnlineStatus();
  const nav = useNavigation();
  const s = strings(nav.language);
  const stations = stationsList();
  const destinations = destinationsFor(nav.station);
  const landmarks = landmarksFor(nav.station);
  const floors = levelsFor(nav.station);

  return (
    <main className="min-h-screen bg-surface text-ink">
      <div className="mx-auto flex min-h-screen w-full max-w-lg flex-col gap-6 px-5 py-10">
        <header>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-4xl font-extrabold tracking-tight text-brand">MetroMap</h1>
              <p className="mt-1 text-base font-medium text-slate-600">{s.subtitle}</p>
            </div>
            <span
              className={`mt-1 rounded-full px-3 py-1 text-xs font-bold text-white ${online ? 'bg-route' : 'bg-slate-500'}`}
            >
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
            value={nav.station}
            onChange={(event) => nav.setStation(event.target.value)}
            className="mt-3 w-full rounded-xl border border-edge bg-surface px-4 py-3 text-lg font-medium text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand"
          >
            {stations.map((item) => (
              <option key={item.id} value={item.id}>
                {labelFor(item.id, nav.language, nav.station)}
              </option>
            ))}
          </select>
          <label htmlFor="destination" className="mt-4 block text-lg font-semibold text-ink">
            {s.destinationLabel}
          </label>
          <select
            id="destination"
            value={nav.destination}
            onChange={(event) => nav.setDestination(event.target.value)}
            className="mt-3 w-full rounded-xl border border-edge bg-surface px-4 py-3 text-lg font-medium text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand"
          >
            {destinations.map((item) => (
              <option key={item.id} value={item.id}>
                {labelFor(item.id, nav.language, nav.station)}
              </option>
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
            value={nav.language}
            onChange={(event) => nav.changeLanguage(event.target.value as Language)}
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
            aria-checked={nav.liftFirst}
            onClick={nav.toggleLiftFirst}
            className={`relative h-8 w-14 shrink-0 overflow-hidden rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2 focus:ring-offset-surface ${nav.liftFirst ? 'bg-brand' : 'bg-slate-300'}`}
          >
            <span
              aria-hidden="true"
              className={`absolute left-1 top-1 h-6 w-6 rounded-full bg-white shadow transition-transform ${nav.liftFirst ? 'translate-x-6' : 'translate-x-0'}`}
            />
          </button>
        </section>

        <section className="rounded-2xl border border-edge bg-card p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-ink">{s.inFront}</h2>
          <p className="mt-1 text-sm text-slate-600">{s.inFrontHint}</p>
          <div className="mt-3 flex gap-2 overflow-x-auto" role="group" aria-label={s.chooseFloor}>
            {floors.map((floor) => (
              <button
                key={floor}
                type="button"
                onClick={() => nav.setPickFloor(floor)}
                aria-pressed={nav.pickFloor === floor}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-brand ${
                  nav.pickFloor === floor ? 'bg-brand text-white' : 'bg-surface text-ink'
                }`}
              >
                {floor}
              </button>
            ))}
          </div>
          {(
            [
              ['gate', s.catGate],
              ['station', s.catStation],
              ['ticket', s.catTicket],
              ['lift', s.catLift],
              ['stairs', s.catStairs],
            ] as const
          ).map(([category, heading]) => {
            const items = landmarks.filter(
              (item) => item.level === nav.pickFloor && item.category === category,
            );
            if (!items.length) return null;
            return (
              <div key={category} className="mt-3">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  {heading}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {items.map((item) => {
                    const active = nav.landmarkId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => nav.pickLocation(item.id)}
                        aria-pressed={active}
                        className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-brand ${
                          active
                            ? 'border-brand bg-brand text-white'
                            : 'border-edge bg-surface text-ink'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`h-2 w-2 shrink-0 rounded-full ${active ? 'bg-white' : (LINE_COLORS[landmarkLine(item.id, nav.station)] ?? 'bg-slate-400')}`}
                        />
                        {landmarkLabel(item.id, nav.language, nav.station)}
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
            onClick={nav.showRoute}
            disabled={nav.busy}
            className="rounded-2xl bg-brand px-5 py-4 text-lg font-extrabold text-white shadow focus:outline-none focus:ring-4 focus:ring-brand/30 disabled:opacity-50"
          >
            {nav.busy ? s.finding : s.showWay}
          </button>
          <button
            type="button"
            onClick={() => setCameraOpen(true)}
            disabled={nav.busy}
            className="rounded-2xl border-2 border-brand bg-card px-5 py-4 text-lg font-extrabold text-brand focus:outline-none focus:ring-4 focus:ring-brand/20 disabled:opacity-50"
          >
            {s.snapSignboard}
          </button>
        </div>

        <VoiceButton
          language={nav.language}
          text={nav.currentText}
          disabled={nav.busy}
          onTranscript={(text) => {
            void nav.runNavigation(undefined, text);
          }}
        />

        {nav.route && (
          <ErrorBoundary>
            <MapViewer
              language={nav.language}
              station={nav.station}
              routeId={nav.route.routeId}
              step={nav.currentMapStep}
              mapSteps={nav.mapSteps}
              activeStep={nav.activeStep}
              totalSteps={nav.totalSteps}
              level={nav.selectedLevel}
              liftFirst={nav.liftFirst}
              hasRoute={true}
              initialViewMode="2d"
              onLevelChange={nav.setSelectedLevel}
              onStepSelect={nav.selectStep}
              onSelectLandmark={nav.pickLocation}
              onNext={nav.nextStep}
            />

            <section
              aria-live="polite"
              className="rounded-2xl border border-edge bg-card p-5 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xl font-bold text-brand">
                  {s.routeTo.replace(
                    '{place}',
                    labelFor(nav.routeDestination, nav.language, nav.station),
                  )}
                </h2>
                <span className="text-xs font-semibold text-slate-500">
                  {nav.source === 'ai'
                    ? s.aiRoute
                    : nav.source === 'saved'
                      ? s.savedRoute
                      : s.offlineRoute}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-600">{nav.route.plainLanguageLocation}</p>
              {nav.route.warning && (
                <p className="mt-3 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm font-semibold text-ink">
                  {nav.route.warning}
                </p>
              )}
              {nav.route.feederTip && (
                <p className="mt-2 rounded-lg border border-aqua/30 bg-aqua/10 px-3 py-2 text-sm text-ink">
                  {nav.route.feederTip}
                </p>
              )}
              <ol className="mt-4 space-y-3">
                {nav.route.steps.map((step, index) => (
                  <li key={index} aria-current={index === nav.activeStep ? 'step' : undefined}>
                    <button
                      type="button"
                      onClick={() => nav.selectStep(index)}
                      className={`flex w-full gap-3 rounded-xl p-1.5 text-left text-base leading-snug transition-colors hover:bg-surface focus:outline-none focus:ring-2 focus:ring-brand ${
                        index === nav.activeStep ? 'bg-route/10 font-medium' : ''
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${
                          index === nav.activeStep ? 'bg-route' : 'bg-brand-light'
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
          </ErrorBoundary>
        )}
      </div>

      <CameraModal
        language={nav.language}
        open={cameraOpen}
        busy={nav.busy}
        onClose={() => setCameraOpen(false)}
        onCapture={(base64) => {
          setCameraOpen(false);
          void nav.runNavigation(base64);
        }}
      />
    </main>
  );
}

export default App;
