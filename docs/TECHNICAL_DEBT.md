# MetroMap — Technical Debt & Defect Register

**Initial Audit Date:** 2026-12-08  
**Post-Implementation Update:** 2026-12-09 (P0–P2 resolved through `fe8852b`; P3 Navigation Accuracy, Multi-Station Architecture, UI/UX & Product Refinement resolved through `aceda17`)  

> **Resolved:** All `TD-NAV-01..06`, `TD-AI-01..06`, `TD-FE-01..06`, `TD-OPS-01..06`, ESLint/Prettier/Playwright E2E, `TD-FE-07` localized `"Reset"` (`MapViewer.tsx`), inline photo compression state (`CameraModal.tsx`), Schema v2 zone/accessibility/SVG coordinate fixes, unified shared 2D/3D coordinate layer, `TD-OPS-07` multi-station `stationId` decoupling, plus P3 UX validation fixes (`aceda17`: live destination recalculation, `Fare gate scan` badge, honest online AI fallback/timeout banner, `>= 40–44 px` mobile touch targets, initial station explorer view, and first-step capitalization).  
> **Remaining (Minor / Environment):** Keyboard navigation inside 3D `<canvas>`, District Court `DC_FEATURES` `20 × 12.6` 3D mesh aspect recalibration (shared `worldBounds` infra now in place), field verification for unmapped `G` lifts & escalator directional bias, physical Android camera/Web Speech testing, and live Docker/Gemini runtime verification on a host with Docker + `GEMINI_API_KEY`.

---

## Severity Legend
- **Critical (P0):** Causes wrong directions, safety/accessibility failures, security/DoS exposure, or broken core workflows.
- **High (P1):** Architectural coupling, state desync, broken local dev workflow, or production container gaps.
- **Medium (P2):** Maintainability bottlenecks, performance/battery drain, missing validation/tests, accessibility polish.
- **Low (P3):** Dead code, documentation drift, cosmetic inconsistencies.

---

## 1. Navigation Engine & Spatial Data Debt

| ID | Severity | Issue & Evidence | Impact |
|---|---|---|---|
| TD-NAV-01 | **Critical** | **No graph representation; static ground-assumed routes** (`client/src/data/stations.json:701-1238`, `client/src/utils/offline.ts:120-162`). `localNavigate()` always returns `route.steps` starting with `"Enter District Court through the green gate..."` regardless of `landmarkId`. | Commuters starting on `L2`, `L1`, `B1`, or `B2` (e.g., interchanging from Aqua to Purple Line) receive impossible directions telling them to enter from street level. |
| TD-NAV-02 | **Critical** | **Text step count & floor alignment mismatch `mapSteps`** (`offline.ts:140-143` vs `offline.ts:208-234`). `localNavigate()` returns 5 steps (`[You are here, G, G, B1, B2]`) for rail destinations while `mapStepsFor()` returns 3 (`[G, B1, B2]`); `dc-gates` has 4 text steps (`[You are here, L1, B1, G]`) vs 1 map step when on `G`. | Pressing `Next Step` puts the map 1–2 floors ahead of the spoken/written instruction. |
| TD-NAV-03 | **Critical** | **Physically invalid `dc-gates` route sequence** (`stations.json:1150-1237`). Both `standard` and `liftFirst` steps go `L1 -> B1 -> G`. | Instructs users to descend from upper concourse `L1` into basement `B1` to exit at ground `G`. |
| TD-NAV-04 | **Critical** | **Inter-line transfers skip intermediate floors & trigger 3D fallback bug** (`offline.ts:158-162`, `stationModels3d.ts:865-867`). `floorOrder('swargate', 'L2')` omits `L1` and `G`, forcing `IsometricStation3D.tsx:1148` to call `getFloorTransition3D('district-court', 'L2', 'B1', ...)` which falls through to a hardcoded `G <-> B1` transition at `L2`'s height. | Renders impossible mid-air diagonal lines in 3D view and skips required floor transitions. |
| TD-NAV-05 | **High** | **Hardcoded coordinates duplicated across 4 layers** (`stations.json`, `offline.ts:165-206`, `stationModels3d.ts:116-122,800-868`, `client/public/maps/*.svg`). `startPath()` uses magic pixels (`[296, 488]`, `[820, 340]`) unaware of walls/fare gates. | Moving a gate or adding a second station (`swargate`) requires synchronized edits across 4 separate files/formats. |
| TD-NAV-06 | **Medium** | **Invalid `pathId` on L2/B2 landmarks** (`stations.json:359-699`, verified via cross-check script). All 28 landmarks specify `"pathId": "path-dc-gates-standard"`, which does not exist in `district-court-l2.svg` or `district-court-b2.svg`. | Masked only because `MapViewer.tsx:78-91` returns early when `step.isStart` is true; breaks if landmark path rendering is ever enabled. |

---

## 2. AI Integration & Security Debt

| ID | Severity | Issue & Evidence | Impact |
|---|---|---|---|
| TD-AI-01 | **Critical** | **AI generates ungrounded wayfinding steps** (`server/gemini.ts:20-34,100`). Gemini is prompted to author `steps` and `routeId` directly without access to `stations.json`, then `offline.ts:278` overwrites `routeId` while keeping Gemini's free-form steps. | High hallucination risk: AI text instructions can contradict the highlighted SVG path or recommend stairs when `liftFirst: true`. |
| TD-AI-02 | **Critical** | **Client ignores AI `detectedLevel` when plotting maps** (`client/src/App.tsx:65-80`). `runNavigation` uses the stale UI `landmarkId` (`gate-g-main` by default) to compute `mapStepsFor(landmarkId, ...)` instead of resolving the AI-detected floor/landmark. | Photo/voice localization updates text only, while 2D/3D maps still show the route from the street gate. |
| TD-AI-03 | **High** | **No Zod/schema validation & prompt-injection exposure** (`server/gemini.ts:58-66,88`). `destination` and `query` are interpolated directly into the prompt without allowlist/length checks; `responseSchema` is not used (`gemini.ts:92-97`) despite `@google/genai` supporting `Type`. | Untrusted input can steer Gemini behavior or return malformed structures requiring brittle `JSON.parse` fallbacks. |
| TD-AI-04 | **High** | **Unvalidated `imageBase64` & hardcoded MIME type** (`server/gemini.ts:66,89`). Any non-empty string passes as `image/jpeg` up to Express's 2 MB body limit. | Wastes paid Gemini quota on malformed payloads and rejects/mislabels PNG/WebP uploads from external clients. |
| TD-AI-05 | **Critical** | **Unbounded in-memory `NodeCache`** (`server/index.ts:11`, `server/gemini.ts:67,102`). `new NodeCache({ stdTTL: 3600 })` has no `maxKeys`; `destination` is un-normalized in `cacheKey`. | Memory exhaustion / OOM DoS on Cloud Run under varied queries. |
| TD-AI-06 | **Medium** | **Toggle/language changes lose photo localization context** (`client/src/App.tsx:90-103`). `toggleLiftFirst()` and `changeLanguage()` send a generic query without `landmarkId` or prior photo location, overwriting visual localization. | Switching to Marathi or toggling Lift-First after snapping a signboard resets AI context. |

---

## 3. Frontend, Offline & 3D Rendering Debt

| ID | Severity | Issue & Evidence | Impact |
|---|---|---|---|
| TD-FE-01 | **High** | **Broken AI API proxy in local development** (`client/vite.config.ts:1-28`). No `server.proxy` entry for `/api`. | During `npm run dev`, `fetch('/api/navigate')` hits Vite on `:5173`, fails, and silently triggers offline fallback—masking server bugs during dev. |
| TD-FE-02 | **High** | **`localStorage` route hydration drops context** (`client/src/App.tsx:44-49`, `offline.ts:80-95`). Saved route omits `destination`, `landmarkId`, `liftFirst`, `language`. | Reloading the app displays mismatched `"Route to Swargate"` header and `G`-level `mapSteps` alongside whatever route was last saved. |
| TD-FE-03 | **High** | **Monolithic `App.tsx` (370 LOC) & `IsometricStation3D.tsx` (1,739 LOC)** (`client/src/App.tsx`, `client/src/components/IsometricStation3D.tsx`). UI, state, camera/touch math, polygon clipping, and painter's sort live together. | High cognitive load, fragile changes, impossible to unit-test 3D projection or navigation state independently. |
| TD-FE-04 | **Medium** | **Unconditional 60fps `requestAnimationFrame` loop in 3D view** (`IsometricStation3D.tsx:755-1306`). Redraws entire scene and draws up to 3 SVG textures every frame even when static. | High CPU and battery drain on commuter smartphones. |
| TD-FE-05 | **Medium** | **Duplicate Workbox precache & double-bundled `stations.json`** (`client/vite.config.ts:11,23`, `offline.ts:2,69`, verified in `client/dist/sw.js`). | Wastes mobile data/storage on initial PWA install; `stationsAssetUrl` is dead code. |
| TD-FE-06 | **Medium** | **Silent error swallowing & missing React ErrorBoundary** (`offline.ts:281-285`, `App.tsx`, `main.tsx`). No ErrorBoundary around 3D canvas; API/timeout errors aren't surfaced distinctly from offline mode. | A 3D canvas or storage exception crashes the entire React tree; users don't know if a photo failed vs. network offline. |
| TD-FE-07 | **Medium** | **Minor UX/Accessibility gaps:** Unlocalized `"Reset"` button (`MapViewer.tsx:187`), unreachable `busy` indicator in `CameraModal.tsx:52`, no `Escape` / focus trap in modals (`CameraModal.tsx:44`, `IsometricStation3D.tsx:1717`), no keyboard controls for 3D canvas, async `getVoices()` race & missing unmount cleanup in `VoiceButton.tsx:38-63`, `vite.config.ts:16-17` dark `#020617` PWA theme mismatched with `#F8FAFC` UI. | Reduced accessibility and inconsistent PWA splash/chrome styling. |

---

## 4. Backend, DevSecOps & Quality Debt

| ID | Severity | Issue & Evidence | Impact |
|---|---|---|---|
| TD-OPS-01 | **Critical** | **Zero automated tests & zero CI/CD** (`package.json`, `client/package.json`, `server/package.json`). | No regression protection for routes, AI parsing, offline fallback, or build health. |
| TD-OPS-02 | **High** | **No graceful shutdown & `npm start` PID 1** (`Dockerfile:25`, `server/index.ts:35-37`). | Cloud Run `SIGTERM` drops active `/api/navigate` connections prematurely. |
| TD-OPS-03 | **High** | **`vite-plugin-pwa` in `dependencies` + 5 `npm audit` findings** (`client/package.json:15`, `Dockerfile:10`, `npm audit --omit=dev`). | Bloats production image with `workbox-build`, `esbuild`, `glob`, `minimatch`, `vite` and keeps vulnerable build tools in prod `node_modules`. |
| TD-OPS-04 | **High** | **Container runs as `root`** (`Dockerfile:12-25`). | Fails container least-privilege hardening. |
| TD-OPS-05 | **High** | **Unknown `/api/*` routes return `index.html` 200 OK & static assets lack `Cache-Control`** (`server/index.ts:30-33`). | Masks API routing errors and risks stale `sw.js` / `index.html` caching. |
| TD-OPS-06 | **Medium** | **No structured logging or health readiness signal** (`server/index.ts:17-19,36`, `server/gemini.ts:109`). | Poor Cloud Logging diagnostics; `/api/health` doesn't indicate whether `GEMINI_API_KEY` or `client/dist` is available. |
| TD-OPS-07 | **Low** | **Stale documentation & unused i18n keys** (`agent.md` mentions `swargate` & `StepCard`; `i18n.ts:49-50,117-118` defines unused `mainPageTab` / `map3dTab`; `App.tsx:22` `station` dropdown value never sent to API). | Misleads contributors and AI agents reading `agent.md`. |
