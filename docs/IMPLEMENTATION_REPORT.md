# MetroMap — Implementation Report (P0–P2 & P3 Product Quality / Multi-Station Roadmap)

**Updated:** 2026-12-09  
**Baseline Audits:** `a8b3452` (Architecture Audit), `1d3b9ee` (P2.5 Physical & Multi-Station Audit), and `docs/PRODUCT_QUALITY_AUDIT.md` (P3 UX Walkthrough)  
**Milestones Covered:** P0 (`c095d3b`–`927d1be`), P1 (`3298e31`), P1.5 (`551f661`), P2 (`154e053`–`fe8852b`), P3 Navigation Accuracy & Multi-Station (`1a2a294`–`dff9683`), and **P3 Product Validation & UX Refinement** (`aceda17`).

---

## 1. Milestone Commits & Changes Made

| Phase / Milestone | Commit | Summary of Changes |
|---|---|---|
| **P0 Milestone 1** | `c095d3b` | Created `@metromap/shared` workspace with strongly typed graph schema, `district-court.json` (5 floors, 5 destinations, 36 landmarks, 50 nodes, 64 edges), pure Dijkstra solver (`computeGraphRoute`), build/test integrity validator (`validateStationGraph`), 1:1 `steps`/`mapSteps` alignment, multi-floor 2D/3D `pathPoints` rendering, and 8 Vitest graph regression tests. |
| **P0 Milestone 2** | `e2b836f` | Restricted Gemini (`GeminiVisionLocalizer`) via `@google/genai` `Type` `responseSchema` strictly to visual/text localization (`detectedStation`, `detectedLevel`, `matchedLandmarkId`, `confidence`, `warning`, `feederTip`). Added deterministic `resolveAiLocalization()` with `< 0.4` confidence fallback, `NavigationService` combining AI localization with `computeGraphRoute()`, and `App.tsx`/`offline.ts` `detectedLevel` + `landmarkId` state synchronization. |
| **P0 Milestone 3** | `d2ae30f` | Added `validateNavigatePayload()` with Zod enum/length checks (`query <= 300`, valid destinations/landmarks), base64 image decoding & magic-byte MIME sniffing (JPEG/PNG/WebP `<= 1.5 MB`), bounded `LRUCache({ max: 500, ttl: 3_600_000 })` replacing `node-cache`, and `server/app.ts` extraction. |
| **P0 Milestone 4** | `927d1be` | Added Supertest API integration suite, SVG-to-graph `viewBox` cross-check test, React Testing Library `App` integration suite, root `typecheck` & `test` scripts, and `.github/workflows/ci.yml`. |
| **P1 Hardening** | `3298e31` | Moved `vite-plugin-pwa` to `devDependencies`; removed duplicate `includeAssets` precaching and unused `stationsAssetUrl` / `client/src/data/stations.json` / unused i18n keys; added Vite `/api` proxy and aligned PWA theme to `#F8FAFC`; hardened `Dockerfile` (`USER node`, `CMD ["node", "server/dist/index.js"]`); added `SIGTERM`/`SIGINT` graceful shutdown, `/api/*` 404 handler, `sw.js`/`index.html` `no-cache` + `/assets` `immutable` headers, `pino` structured logging with `x-request-id` & base64 redaction, `useNavigation`/`useOnlineStatus` hooks, v2 `localStorage` full-state persistence, and React `ErrorBoundary`. |
| **P1.5 Verification** | `551f661` | Independently verified production server (`node server/dist/index.js`), station SVG geometry, production dependency tree (`0` vulns), added `playwright.config.ts` + `e2e/wayfinding.spec.ts` + `ErrorBoundary.test.tsx`, and documented findings in `docs/PRODUCTION_VERIFICATION.md`. |
| **P2 (3D Refactor)** | `154e053` | Split 1,741-LOC `IsometricStation3D.tsx` into `client/src/features/station3d/` (`types.ts`, `projection.ts`, `hitTest.ts`, `renderer.ts`, `IsometricStation3D.tsx`), preserving the re-export at `client/src/components/IsometricStation3D.tsx`. Added demand-driven invalidation (`hasConvergedCamera`, `hasActiveSceneAnimation`), `IntersectionObserver`, `visibilitychange` pausing, `prefers-reduced-motion` support, and 3 unit tests in `client/tests/station3d.test.ts`. |
| **P2 (Lint & Format)** | `ff215b8` | Added ESLint v9 flat config (`eslint.config.mjs` with `typescript-eslint`, `react-hooks`, `react-refresh`), Prettier (`.prettierrc`, `.prettierignore`), `lint`/`format`/`format:check` scripts, and CI `npm run lint` gate. |
| **P2 (A11y & Tests)** | `fe8852b` | Added `Escape` key handling, Tab focus trap, and focus restoration to `CameraModal.tsx` and fullscreen `IsometricStation3D.tsx`; added `VoiceButton.tsx` `SpeechRecognition.abort()` unmount cleanup, `voiceschanged` listener cleanup, `speechSynthesis.cancel()` on unmount, and `try/catch` around `start()`; removed `setState`-in-effect anti-patterns in `MapViewer.tsx`, `useNavigation.ts`, and `IsometricStation3D.tsx`; added `client/tests/components.test.tsx` and expanded `e2e/wayfinding.spec.ts`. |
| **P3 M1 (Navigation & Zones)** | `1a2a294` | Upgraded `StationGraph` to Schema v2 (`zone`, `accessible`, `bidirectional`, `operationalStatus`, `svgAsset`, `worldBounds`, `expectedZone`, `crossedFareGate`). Corrected verified District Court SVG geometry (`L1` lifts `[870, 21]` / `[908, 310]`, `L1` fare gates `[184, 160]`, `G` east/west `fare-gate` split `[972, 418]` & `[268, 420]`, `B1` relabeled concourse escalators + `[990, 350]` exit fare gate, `B2` separated passage vs lift `[260, 200]`). Preserved field uncertainty on unmapped `G` lifts and paired escalators. Expanded `graphValidator.ts` and `graphRouter.test.ts`. |
| **P3 M2 (Multi-Station & Coordinates)** | `12c617f` | Implemented shared `svgToWorldXZ` / `svgToWorld3D` / `getGraphFloorTransition` (`shared/src/coordinates/transform.ts`) consumed by `stationModels3d.ts` & `renderer.ts`; implemented real `STATION_REGISTRY` (`listStations`, `hasStation`, `getStationGraph` throwing `UnknownStationError`, `registerStationGraph`, `unregisterStationGraph`); parameterized `server` (`navigateRequest.ts`, `geminiLocalizer.ts`, `navigationService.ts`) and `client` (`offline.ts`, `useNavigation.ts`, `MapViewer.tsx`, `App.tsx`, `IsometricStation3D.tsx`) by `stationId`, hiding 3D view cleanly when absent; added `/maps/*.svg` Workbox `CacheFirst` runtime caching; added synthetic station tests across `shared`, `server`, and `client`. |
| **P3 M3 (UI/UX Polish)** | `c8de8c1` | Added responsive 2-column desktop + sticky map layout (`App.tsx`), localized Route Summary card (`From → To`, floor count, mode badge), low-confidence AI fallback alert, inline current-step guidance bar + `Previous`/`Next Step` controls and localized `Reset` zoom (`MapViewer.tsx`), and photo-compression progress feedback (`CameraModal.tsx`). |
| **P3 UX Validation & Refinement** | `aceda17` | Audited live DOM & user journey (`docs/PRODUCT_QUALITY_AUDIT.md`); fixed active-route destination change recalculation (`selectDestination`), first-step English capitalization & `crossedFareGate` exposure (`graphRouter.ts`), scannable `Fare gate scan` summary badge, honest online AI fallback/timeout notice (`requestRoute` + `useNavigation`), initial floor explorer view (`MapViewer hasRoute={false}`) with route-floor tab dots, floor `plainName` caption, SVG load error state, `>= 40–44 px` mobile touch targets, `CameraModal` file-input reset & offline hint, and `VoiceButton` inline speech-unsupported notice. |

---

## 2. Files Changed (Cumulative P0–P2)

- **Shared (`shared/`):** `package.json`, `tsconfig.json`, `src/index.ts`, `src/types/navigation.ts`, `src/data/district-court.json`, `src/navigation/{graphRouter,graphValidator,localizationResolver}.ts`, `tests/{graphRouter,svgCrossCheck}.test.ts`
- **Server (`server/`):** `package.json`, `tsconfig.json`, `index.ts`, `app.ts`, `gemini.ts`, `navigationService.ts`, `ai/{visionLocalizer,geminiLocalizer}.ts`, `infrastructure/logger.ts`, `validation/navigateRequest.ts`, `tests/{navigationService,validation,api.integration}.test.ts`
- **Client (`client/`):** `package.json`, `tsconfig.json`, `vite.config.ts`, `src/main.tsx`, `src/App.tsx`, `src/components/{CameraModal,ErrorBoundary,IsometricStation3D,MapViewer,VoiceButton}.tsx`, `src/features/station3d/{types,projection,hitTest,renderer,IsometricStation3D}.{ts,tsx}`, `src/hooks/{useNavigation,useOnlineStatus}.ts`, `src/utils/{i18n,offline}.ts`, `tests/{App,ErrorBoundary,components,station3d}.test.tsx` *(deleted obsolete `client/src/data/stations.json`)*
- **Tooling & E2E:** `package.json`, `package-lock.json`, `Dockerfile`, `.gitignore`, `.prettierrc`, `.prettierignore`, `eslint.config.mjs`, `vitest.config.ts`, `playwright.config.ts`, `e2e/wayfinding.spec.ts`, `.github/workflows/ci.yml`
- **Docs (`docs/`):** `ARCHITECTURE_AUDIT.md`, `DEPENDENCY_AUDIT.md`, `TECHNICAL_DEBT.md`, `PROPOSED_ARCHITECTURE.md`, `PRODUCTION_VERIFICATION.md`, `IMPLEMENTATION_REPORT.md`, `PHYSICAL_NAVIGATION_AUDIT.md`, `STATION_DATA_SPECIFICATION.md`, `MULTI_STATION_READINESS.md`, `PRODUCT_QUALITY_AUDIT.md`

---

## 3. Architectural Decisions & Demand-Driven 3D Analysis

1. **Demand-Driven 3D Rendering Criteria (`client/src/features/station3d/renderer.ts`):**
   - **Continuous `requestAnimationFrame` runs ONLY when:** camera is interpolating (`!hasConvergedCamera`), pointer drag is active, OR visible animated elements exist (`hasActiveSceneAnimation`: active route dashed flow/badge pulse on visible floors, `liftFirst`/`lift` filter cabin bobbing, or visible escalator step shimmer) AND `prefers-reduced-motion` is false AND tab is visible (`!document.hidden`) AND canvas is in viewport (`IntersectionObserver`).
   - **Static scenes & hidden tabs/off-screen canvases:** Stop scheduling `requestAnimationFrame` immediately once camera lerp converges, switching to event-driven `scheduleRender()` on user input, prop/state changes, SVG `onload`, or `ResizeObserver`.
2. **React Compiler-Clean State Management (`eslint-plugin-react-hooks`):**
   - Eliminated synchronous `setState` inside `useEffect` in `useNavigation.ts` (lazy `useState` initializer for `localStorage`), `MapViewer.tsx` (URL-keyed SVG state), `CameraModal.tsx` (reset error in close handler), and `IsometricStation3D.tsx` (station-scoped selection state + effect-synchronized `renderParamsRef`).

---

## 4. Dependencies Added, Removed, or Moved

| Workspace | Action | Package | Purpose |
|---|---|---|---|
| `server` | **Added** | `zod` (`^4.6.7`), `lru-cache` (`^10.4.3`), `pino` | Request/image validation, bounded cache (`max: 500`), structured logging. |
| `server` | **Removed** | `node-cache` | Replaced by bounded `lru-cache`. |
| `client` | **Moved** | `vite-plugin-pwa` (`1.1.0`) | `dependencies` → `devDependencies` (`0` prod audit vulns). |
| Root (`devDep`) | **Added** | `vitest@^2.1.9`, `supertest`, `@types/supertest`, `@testing-library/react@^16.0.0`, `jsdom`, `@playwright/test`, `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`, `prettier` | Unit/API/UI/E2E testing, linting, and formatting. |

---

## 5. Verification Results (Post-P3 Product Validation & Refinement)

| Check | Command | Result |
|---|---|---|
| ESLint | `npm run lint` | **Passed** (`0` errors, `0` warnings) |
| Prettier | `npm run format:check` | **Passed** (`All matched files use Prettier code style!`) |
| TypeScript Strict Check | `npm run typecheck` | **Passed** (`shared`, `client`, `server` — `0` errors) |
| Vitest Suite | `npm test` | **Passed** (**10 files, 53 tests**: District Court Schema v2 & zone/accessibility/one-way graph routing + capitalization/crossedFareGate, synthetic multi-station registry & shared 2D/3D transforms, SVG viewBox/security scan, AI localization mock, Zod/MIME/LRU/stationId validation, Supertest API & multi-station integration, ErrorBoundary, CameraModal offline notice + VoiceButton cleanup, Station3D renderer/hitTest, React `App` integration including destination sync & online AI fallback notice) |
| Production Build & PWA | `npm run build` | **Passed** (`shared` CJS, `client` Vite + SW `14 entries (1662.96 KiB)` + `/maps/*.svg` runtime `CacheFirst`, `server` CJS) |
| Playwright E2E | `npm run test:e2e -- --reporter=list` | **Passed** (**5/5 tests** against `node server/dist/index.js`: initial floor explorer + `L2→B2` route, SW + offline reload + persistence + recovery, corrupted `localStorage` recovery, 3D isometric + filters + `Escape`, fare-gate scan badge + AI unavailable notice + live destination switch + `>= 40–44 px` touch targets + localized `रीसेट`/`मागील`) |
| Production Dependency Audit | `npm audit --omit=dev` | **Passed** (`0` vulnerabilities) |

---

## 6. Known Limitations & Field Verification Pending

- **Environment Limitations:** Live Docker container build/run (`docker` CLI absent on host), Linux POSIX `SIGTERM` signal delivery, and live Google Gemini API calls (`GEMINI_API_KEY` not set) could not be executed locally and should be verified in a Linux/Cloud Run staging environment with Secret Manager.
- **Physical Survey Pending (Unfabricated):** The three unlabelled lift symbols on `district-court-G.svg` (`[656, 327]`, `[655, 740]`, NW) remain intentionally unlinked, and paired escalator banks preserve bidirectional capability until confirmed via MahaMetro architectural drawings or on-site survey.
- **Real Second Station Onboarding:** Multi-station switching, API scoping, 2D-only fallback, and validation are verified with synthetic test fixtures (`synthetic-hub`); District Court SVG world-dimension aspect distortion (preserving existing `DC_FEATURES` placement in `20 × 12.6`) remains intact until a full 3D mesh recalibration is desired, while new stations calibrate `worldBounds` directly per floor.
- **Minor A11y Note:** 3D `<canvas>` remains pointer/touch-oriented without keyboard object navigation.
