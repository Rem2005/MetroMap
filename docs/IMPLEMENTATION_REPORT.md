# MetroMap — P0, P1, P1.5 & P2 Implementation Report

**Implementation Date:** 2026-12-08  
**Baseline Commit:** `a8b3452`  
**Final Code Commit:** `fe8852b`  
**Scope Executed:** Approved **P0 (Milestones 1–4)**, **P1 (Production Hardening)**, **P1.5 (Production Verification)**, and **P2 (Engineering Quality)**. **P3** remains untouched.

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

---

## 2. Files Changed (Cumulative P0–P2)

- **Shared (`shared/`):** `package.json`, `tsconfig.json`, `src/index.ts`, `src/types/navigation.ts`, `src/data/district-court.json`, `src/navigation/{graphRouter,graphValidator,localizationResolver}.ts`, `tests/{graphRouter,svgCrossCheck}.test.ts`
- **Server (`server/`):** `package.json`, `tsconfig.json`, `index.ts`, `app.ts`, `gemini.ts`, `navigationService.ts`, `ai/{visionLocalizer,geminiLocalizer}.ts`, `infrastructure/logger.ts`, `validation/navigateRequest.ts`, `tests/{navigationService,validation,api.integration}.test.ts`
- **Client (`client/`):** `package.json`, `tsconfig.json`, `vite.config.ts`, `src/main.tsx`, `src/App.tsx`, `src/components/{CameraModal,ErrorBoundary,IsometricStation3D,MapViewer,VoiceButton}.tsx`, `src/features/station3d/{types,projection,hitTest,renderer,IsometricStation3D}.{ts,tsx}`, `src/hooks/{useNavigation,useOnlineStatus}.ts`, `src/utils/{i18n,offline}.ts`, `tests/{App,ErrorBoundary,components,station3d}.test.tsx` *(deleted obsolete `client/src/data/stations.json`)*
- **Tooling & E2E:** `package.json`, `package-lock.json`, `Dockerfile`, `.gitignore`, `.prettierrc`, `.prettierignore`, `eslint.config.mjs`, `vitest.config.ts`, `playwright.config.ts`, `e2e/wayfinding.spec.ts`, `.github/workflows/ci.yml`
- **Docs (`docs/`):** `ARCHITECTURE_AUDIT.md`, `DEPENDENCY_AUDIT.md`, `TECHNICAL_DEBT.md`, `PROPOSED_ARCHITECTURE.md`, `PRODUCTION_VERIFICATION.md`, `IMPLEMENTATION_REPORT.md`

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

## 5. Verification Results (Post-P2, Commit `fe8852b`)

| Check | Command | Result |
|---|---|---|
| ESLint | `npm run lint` | **Passed** (`0` errors, `0` warnings) |
| Prettier | `npm run format:check` | **Passed** (`All matched files use Prettier code style!`) |
| TypeScript Strict Check | `npm run typecheck` | **Passed** (`shared`, `client`, `server` — `0` errors) |
| Vitest Suite | `npm test` | **Passed** (**9 files, 41 tests**: graph routing/integrity, SVG viewBox, AI localization mock, Zod/MIME/LRU validation, Supertest API integration, ErrorBoundary, CameraModal/VoiceButton cleanup, Station3D renderer/hitTest, React `App` integration) |
| Production Build & PWA | `npm run build` | **Passed** (`shared` CJS, `client` Vite + SW `14 entries (1640.98 KiB)`, `server` CJS) |
| Playwright E2E | `npm run test:e2e -- --reporter=list` | **Passed** (**4/4 tests** on `chromium-mobile` Pixel 7 against `node server/dist/index.js`: initial load + non-Ground `L2→B2` transitions, SW + offline reload + persisted state + network recovery, corrupted `localStorage` recovery, 3D isometric + filters + `Escape` modal closing) |
| Production Dependency Audit | `npm audit --omit=dev` | **Passed** (`0` vulnerabilities, verified at P1.5; no prod deps changed in P2) |

---

## 6. Known Limitations & Remaining Technical Debt (P3 Untouched)

- **Environment Limitations:** Live Docker container build/run (`docker` CLI absent on host), Linux POSIX `SIGTERM` signal delivery, and live Google Gemini API calls (`GEMINI_API_KEY` not set) could not be executed locally and should be verified in a Linux/Cloud Run staging environment with Secret Manager.
- **Remaining Minor Items:** `MapViewer.tsx` `"Reset"` zoom button text is not localized via `i18n.ts`; 3D `<canvas>` remains pointer/touch-oriented without keyboard object navigation.
- **Deferred P3 Scope:** `agent.md` still references `swargate` / `StepCard`, and onboarding additional stations beyond District Court remains unstarted.
