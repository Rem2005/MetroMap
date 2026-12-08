# MetroMap — P0 & P1 Implementation Report

**Implementation Date:** 2026-12-08  
**Baseline Commit:** `a8b3452`  
**Final Code Commit:** `3298e31`  
**Scope Executed:** Approved **P0 (Milestones 1–4)** and **P1 (Production Hardening)**. **P2** and **P3** were intentionally not started.

---

## 1. Milestone Commits & Changes Made

| Phase / Milestone | Commit | Summary of Changes |
|---|---|---|
| **P0 Milestone 1** | `c095d3b` | Created `@metromap/shared` workspace with strongly typed graph schema, `district-court.json` (5 floors, 5 destinations, 36 landmarks, 50 nodes, 64 edges), pure Dijkstra solver (`computeGraphRoute`), build/test integrity validator (`validateStationGraph`), 1:1 `steps`/`mapSteps` alignment, multi-floor 2D/3D `pathPoints` rendering, and 8 Vitest graph regression tests. |
| **P0 Milestone 2** | `e2b836f` | Restricted Gemini (`GeminiVisionLocalizer`) via `@google/genai` `Type` `responseSchema` strictly to visual/text localization (`detectedStation`, `detectedLevel`, `matchedLandmarkId`, `confidence`, `warning`, `feederTip`). Added deterministic `resolveAiLocalization()` with `< 0.4` confidence fallback, `NavigationService` combining AI localization with `computeGraphRoute()`, and `App.tsx`/`offline.ts` `detectedLevel` + `landmarkId` state synchronization. |
| **P0 Milestone 3** | `d2ae30f` | Added `validateNavigatePayload()` with Zod enum/length checks (`query <= 300`, valid destinations/landmarks), base64 image decoding & magic-byte MIME sniffing (JPEG/PNG/WebP `<= 1.5 MB`), bounded `LRUCache({ max: 500, ttl: 3_600_000 })` replacing `node-cache`, and `server/app.ts` extraction. |
| **P0 Milestone 4** | `927d1be` | Added Supertest API integration suite, SVG-to-graph `viewBox` cross-check test, React Testing Library `App` integration suite, root `typecheck` & `test` scripts, and `.github/workflows/ci.yml`. |
| **P1 Hardening** | `3298e31` | Moved `vite-plugin-pwa` to `devDependencies`; removed duplicate `includeAssets` precaching and unused `stationsAssetUrl` / `client/src/data/stations.json` / unused i18n keys; added Vite `/api` proxy and aligned PWA theme to `#F8FAFC`; hardened `Dockerfile` (`USER node`, `CMD ["node", "server/dist/index.js"]`); added `SIGTERM`/`SIGINT` graceful shutdown, `/api/*` 404 handler, `sw.js`/`index.html` `no-cache` + `/assets` `immutable` headers, `pino` structured logging with `x-request-id` & base64 redaction, `useNavigation`/`useOnlineStatus` hooks, v2 `localStorage` full-state persistence, and React `ErrorBoundary`. |

---

## 2. Files Changed

### Created
- `shared/package.json`, `shared/tsconfig.json`, `shared/src/index.ts`
- `shared/src/types/navigation.ts`, `shared/src/data/district-court.json`
- `shared/src/navigation/graphRouter.ts`, `shared/src/navigation/graphValidator.ts`, `shared/src/navigation/localizationResolver.ts`
- `shared/tests/graphRouter.test.ts`, `shared/tests/svgCrossCheck.test.ts`
- `server/app.ts`, `server/navigationService.ts`
- `server/ai/visionLocalizer.ts`, `server/ai/geminiLocalizer.ts`
- `server/validation/navigateRequest.ts`, `server/infrastructure/logger.ts`
- `server/tests/navigationService.test.ts`, `server/tests/validation.test.ts`, `server/tests/api.integration.test.ts`
- `client/src/components/ErrorBoundary.tsx`, `client/src/hooks/useNavigation.ts`, `client/src/hooks/useOnlineStatus.ts`, `client/tests/App.test.tsx`
- `vitest.config.ts`, `.github/workflows/ci.yml`
- `docs/ARCHITECTURE_AUDIT.md`, `docs/DEPENDENCY_AUDIT.md`, `docs/TECHNICAL_DEBT.md`, `docs/PROPOSED_ARCHITECTURE.md`, `docs/IMPLEMENTATION_REPORT.md`

### Modified
- `package.json`, `package-lock.json`, `Dockerfile`
- `client/package.json`, `client/tsconfig.json`, `client/vite.config.ts`, `client/src/main.tsx`, `client/src/App.tsx`, `client/src/utils/offline.ts`, `client/src/utils/i18n.ts`, `client/src/components/MapViewer.tsx`, `client/src/components/IsometricStation3D.tsx`
- `server/index.ts`, `server/gemini.ts`, `server/package.json`, `server/tsconfig.json`

### Deleted
- `client/src/data/stations.json` (superseded by `shared/src/data/district-court.json`)

---

## 3. Key Architectural Decisions & Alternatives Considered

1. **Workspace Package (`@metromap/shared`) vs. Duplicated Logic / Monorepo Bundler**
   - *Decision:* Added `shared` as an npm workspace compiled to CommonJS (`shared/dist`) for Node (`server`), and aliased directly to `shared/src/index.ts` in Vite/Vitest/`client/tsconfig.json`.
   - *Alternative Rejected:* Copying graph files between `client` and `server` (causes drift) or switching `server` `rootDir` to `..` (breaks `server/dist/index.js` entrypoint layout).
2. **Custom Zero-Dependency Dijkstra (`~140 LOC`) vs. External Graph Libraries**
   - *Decision:* Implemented `runDijkstra()` + `buildAdjacency()` directly in `shared/src/navigation/graphRouter.ts`.
   - *Alternative Rejected:* `graphlib` / `ngraph.path` add bundle weight and extra adapters for a ~50-node graph with domain-specific `liftFirst` edge filtering.
3. **1:1 Floor-Segment Step Grouping vs. Per-Node Micro-Steps**
   - *Decision:* Grouped contiguous nodes on the same floor into one aligned `steps[i]` + `mapSteps[i]` entry with full `pathPoints` polyline.
   - *Rationale:* Preserves MetroMap's clean 1-step-per-floor commuter UX while eliminating the previous off-by-1/off-by-2 desynchronization between text steps and map floors.
4. **Magic-Byte Image Sniffing vs. Trusting Client MIME Strings**
   - *Decision:* Added JPEG/PNG/WebP header byte verification in `detectImageMimeType()` rather than trusting `image/jpeg` or `data:` prefixes.
   - *Rationale:* Prevents SVG/HTML/arbitrary payloads from hitting the Gemini API.
5. **Vitest `^2.1.9` vs. Vitest `5.x`**
   - *Decision:* Pinned `vitest@^2.1.9` to share `vite@5.4.21` cleanly with `vite-plugin-pwa@1.1.0` (which does not yet list Vite 8 peer support and caused type conflicts when `vitest@5` installed `vite@8`).

---

## 4. Dependencies Added, Removed, or Moved

| Workspace | Action | Package | Purpose / Impact |
|---|---|---|---|
| `server` | **Added** | `zod` (`^4.6.7`) | Strict API request, destination enum, and image payload validation. |
| `server` | **Added** | `lru-cache` (`^10.4.3`) | Bounded in-memory cache (`max: 500`, `ttl: 1h`) preventing OOM DoS. |
| `server` | **Added** | `pino` | Structured JSON logging with request IDs, latency, and base64 redaction. |
| `server` | **Removed** | `node-cache` | Replaced by `lru-cache`. |
| `client` | **Moved** | `vite-plugin-pwa` (`1.1.0`) | Moved from `dependencies` → `devDependencies`, removing build tools and all 5 prod `npm audit` findings. |
| Root (`devDep`) | **Added** | `vitest@^2.1.9`, `supertest`, `@types/supertest`, `@testing-library/react@^16.0.0`, `jsdom` | Automated test runner, HTTP contract tests, and React component integration tests. |

---

## 5. Verification & Test Results (Post-P1)

| Check | Command | Result |
|---|---|---|
| TypeScript Strict Check | `npm run typecheck` | **Passed** (`shared`, `client`, `server` — 0 errors) |
| Automated Test Suite | `npm test` | **Passed** (**6 files, 34 tests**: 8 graph routing/integrity, 1 SVG viewBox cross-check, 8 `NavigationService`/AI mock, 7 Zod/image/LRU validation, 6 Supertest API integration, 4 RTL `App` integration) |
| Production Build & PWA | `npm run build` | **Passed** (`shared` CJS, `client` Vite + SW `14 entries (1636.65 KiB)` down from `20 entries (1685.46 KiB)`, `server` CJS) |
| Production Security Audit | `npm audit --omit=dev` | **Passed** (`found 0 vulnerabilities`, down from 5) |
| Not Executed | Live Gemini API / Docker build / Playwright E2E | Not run (no `GEMINI_API_KEY` in environment; Docker daemon & E2E deferred outside P0/P1). |

---

## 6. Known Limitations & Remaining Technical Debt (Deferred P2/P3)

- **P2 (Intentionally Deferred):**
  - `client/src/components/IsometricStation3D.tsx` remains 1,739 lines with a continuous 60fps `requestAnimationFrame` loop (`TD-FE-03`, `TD-FE-04`).
  - Minor UX/accessibility polish (`MapViewer.tsx` `"Reset"` string localization, modal `Escape`/focus trap, `VoiceButton` unmount cleanup, `CameraModal` busy state, `TD-FE-07`).
  - ESLint/Prettier enforcement and Playwright offline browser E2E suite.
- **P3 (Intentionally Deferred):**
  - `agent.md` still references `swargate` station / `StepCard` (`TD-OPS-07`); onboarding additional stations onto `shared/src/data/`.
- **Operational Note:** `express-rate-limit` and `LRUCache` are per-instance in-memory on Cloud Run; sufficient for current single/low-instance scale, upgradable to Redis/Memorystore if multi-instance quota abuse arises.

---

## 7. Before / After Architecture Comparison

| Aspect | Before (`a8b3452`) | After P0 + P1 (`3298e31`) |
|---|---|---|
| **Routing Engine** | Hardcoded 5×2 lookup table assuming `G` start; `steps` & `mapSteps` desynced; `L1→B1→G` bug | Pure Dijkstra graph router (`50` nodes, `64` edges) supporting any start floor, strict `liftFirst`, and 1:1 aligned steps & polylines |
| **AI Role** | Free-form Gemini JSON inventing `steps` & `routeId` without `responseSchema`; `detectedLevel` ignored in UI | `responseSchema`-enforced localization only; `<0.4` confidence fallback; graph computes route; UI syncs `detectedLevel` & `landmarkId` |
| **Validation & Caching** | Manual `typeof` checks, prompt injection surface, unvalidated JPEG, unbounded `NodeCache` | Zod schemas, base64 magic-byte MIME/size validation, bounded `LRUCache` (`max: 500`) |
| **Frontend State** | 370-LOC `App.tsx`, partial `localStorage` losing destination/language, no `ErrorBoundary`, broken Vite `/api` dev | `useNavigation` + `useOnlineStatus` hooks, v2 full-state `localStorage` persistence, `ErrorBoundary`, Vite `/api` proxy |
| **Container & Server** | Root user, `CMD ["npm", "start"]`, no `SIGTERM`, `/api/*` returns `index.html`, `console.log`, 5 prod audit vulns | `USER node`, `CMD ["node", "server/dist/index.js"]`, `SIGTERM` shutdown, `/api` 404 JSON, `no-cache` SW headers, `pino` JSON logs, 0 prod vulns |
| **Verification** | 0 tests, no CI | 34 automated tests (graph, SVG, AI mock, security, API, React UI) + GitHub Actions CI |
