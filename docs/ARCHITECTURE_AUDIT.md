# MetroMap — Comprehensive Architecture & Engineering Audit

**Initial Audit Date:** 2026-12-08 (at commit `a8b3452`)  
**Post-Implementation Update:** 2026-12-08 (P0–P2 completed through `fe8852b`; P3 Navigation Accuracy, Multi-Station Readiness & UI/UX completed through `c8de8c1`)  
**Target Repository:** `https://github.com/Rem2005/MetroMap`  

> **Implementation Status:** **All P0, P1, P2, and P3 architectural & product remediation milestones have been implemented and verified** (`1a2a294`, `12c617f`, `c8de8c1`): Schema v2 paid/unpaid zones & accessibility enforcement, verified SVG coordinate alignment, shared `coordinates/transform.ts` 2D/3D bridge, multi-station registry across shared/server/client, and responsive 2-column/mobile UI with inline guidance. *(The baseline scorecard and discovery findings below are preserved verbatim as the historical `a8b3452` record.)*

---

## 1. Executive Summary & Scorecard

MetroMap is a hackathon-originated MVP that successfully demonstrates an accessible, multilingual indoor wayfinding interface for Pune Metro's **District Court** interchange (5 levels: `L2`, `L1`, `G`, `B1`, `B2`), including custom SVG floor plans, a zero-dependency 2D-canvas isometric 3D viewer, Web Speech voice I/O, client-side photo compression, and Gemini Vision signboard interpretation.

However, **MetroMap is not yet industry-standard or production-ready for public transit deployment**. Its most critical gap is architectural rather than cosmetic: **there is no deterministic graph-based navigation engine**. Both offline routing (`client/src/utils/offline.ts`, `client/src/data/stations.json`) and AI routing (`server/gemini.ts`) bypass graph traversal:
- Offline routing relies on a static table of 5 destinations × 2 modes whose step text always begins at Ground (`G`) regardless of the user's selected starting floor/landmark, causing text instructions and 2D/3D map steps to desynchronize.
- Online AI routing asks Gemini to invent free-form route `steps` and `routeId` instead of restricting AI to visual/natural-language localization and delegating pathfinding to a deterministic graph engine.
- `client/src/App.tsx` discards Gemini's `detectedLevel` when building `mapSteps`, always plotting the map from the stale previously selected `landmarkId`.

### Overall Engineering Scorecard

| Category | Score / 10 | Key Findings |
|---|---:|---|
| Architecture | 4.5 | Simple monorepo fit for scale, but lacks domain/API/state boundaries; navigation logic split inconsistently across `App.tsx`, `offline.ts`, `stationModels3d.ts`, and `gemini.ts`. |
| Frontend engineering | 4.5 | Strict TS passes (`tsc --noEmit`), clean mobile-first Tailwind UI, but `App.tsx` (370 lines) owns state/orchestration/persistence, `IsometricStation3D.tsx` is a 1,739-line monolith running an unbounded 60fps RAF loop, and `vite.config.ts` lacks an `/api` dev proxy. |
| Backend engineering | 4.0 | Clean minimal Express setup, but business/prompt/cache/validation logic is fused into `server/gemini.ts` route handler; no schema validation, no structured logging, no graceful shutdown, catch-all `*` masks unknown `/api/*` routes. |
| Navigation engine | 2.5 | Not graph-based; hardcoded 5-destination lookup + hardcoded floor/coordinate switch statements in `offline.ts`; starting off-`G` produces wrong step text and desynchronized step counts vs `mapSteps`. |
| AI integration | 3.5 | Uses `@google/genai` with 5s `AbortController` timeout, but asks AI to generate navigation steps without grounding/graph verification, lacks `responseSchema`, has weak input/image validation, and drops AI `detectedLevel` on the client. |
| Offline-first | 5.0 | Real Workbox precache via `vite-plugin-pwa`, local `stations.json`, and 5s timeout fallback, but duplicate asset precaching, `stations.json` bundled twice, and `localStorage` persistence loses destination/landmark/language metadata on reload. |
| Security | 4.5 | `helmet()` and `express-rate-limit` present, no XSS scripts found in current SVGs; however, unbounded `NodeCache` (DoS/memory growth), prompt injection surface, unvalidated `imageBase64` MIME/payloads, no CORS policy, container runs as `root`, and `vite-plugin-pwa` build deps leak into prod `node_modules`. |
| Testing | 0.0 | Zero unit, integration, contract, graph-integrity, or E2E tests; no CI/CD workflow; no linter. |
| Maintainability | 4.0 | Readable small codebase overall, but magic coordinates duplicated across `stations.json`, `offline.ts`, `stationModels3d.ts`, and `district-court-*.svg` paths; stale `swargate` references contradict single-station reality. |
| Production readiness | 3.5 | Multi-stage Dockerfile exists, but missing `SIGTERM` handling (`CMD ["npm", "start"]`), non-root user, `Cache-Control` headers for `sw.js`/`index.html`, instance-local rate-limit/cache caveat, and observability. |

**Weighted / Overall Assessment:** **3.6 / 10** (strong prototype UX; early-alpha engineering maturity).

---

## 2. Phase 0 — Repository Discovery & Execution Flow

### 2.1 Verification & Checks Performed
- **Static inspection:** Read all configuration files (`package.json`, `client/package.json`, `server/package.json`, `Dockerfile`, `.dockerignore`, `.gitignore`, `tsconfig.json` ×2, `vite.config.ts`, `tailwind.config.js`, `postcss.config.js`, `index.html`, `agent.md`, `README.md`) and all application source files under `client/src/` and `server/`.
- **TypeScript strict compilation (executed):**
  - `npx --workspace=client tsc --noEmit` → **Passed** (exit code 0).
  - `npx --workspace=server tsc --noEmit` → **Passed** (exit code 0).
- **SVG & Data Cross-Check Script (executed):** Verified all `viewBox` dimensions, `path-*` IDs across `client/public/maps/district-court-*.svg`, step pin bounds, and landmark references in `client/src/data/stations.json`.
- **SVG Security Scan (executed):** Scanned `client/public/maps/*.svg` for `<script`, `onload=`, `onerror=`, `onclick=`, `javascript:` → **0 matches**.
- **Dependency Vulnerability Scan (executed):** Ran `npm audit` and `npm audit --omit=dev` → **5 vulnerabilities** (1 high in `vite`, 4 moderate in `esbuild`, `glob`, `minimatch`, `workbox-build`), all present even under `--omit=dev` due to `vite-plugin-pwa` being in `client/package.json` `dependencies`.
- **Checks NOT performed (and why):**
  - Live Gemini API execution: Not run (no `GEMINI_API_KEY` configured; audit rules forbid runtime mutations).
  - Live browser / E2E / PWA offline simulation: Not run (audit-only static inspection; no test suite exists).
  - Docker image build / Cloud Run runtime test: Not run (audit-only; evaluated via `Dockerfile` and `server/index.ts` inspection).

### 2.2 Module & Dependency Map

```text
Root Workspace (package.json)
├── client/ (React 18 + Vite + Tailwind + vite-plugin-pwa)
│   ├── src/main.tsx                   ──► mounts App
│   ├── src/App.tsx                    ──► state, orchestration, route application, UI layout
│   ├── src/components/
│   │   ├── CameraModal.tsx            ──► file input + browser-image-compression -> base64
│   │   ├── VoiceButton.tsx            ──► Web Speech API (STT + TTS)
│   │   ├── MapViewer.tsx              ──► SVG fetch + DOM path injection + 2D/3D switcher
│   │   └── IsometricStation3D.tsx     ──► 1,739-LOC custom 2D-canvas 3D projection & hit-test
│   ├── src/data/
│   │   ├── stations.json              ──► 1 station, 5 destinations, 28 landmarks, 10 static routes
│   │   └── stationModels3d.ts         ──► 868-LOC 3D slabs, features, hardcoded floor transitions
│   ├── src/utils/
│   │   ├── offline.ts                 ──► localStorage, API fetch, 5s timeout, static routing & startPath()
│   │   └── i18n.ts                    ──► en/mr/hi static string dictionaries
│   └── public/maps/*.svg              ──► 5 floor SVGs (148 KB – 474 KB each; embedded path-* elements)
└── server/ (Node 20 + Express 4 + @google/genai 3.7.0)
    ├── index.ts                       ──► Express app, helmet, rateLimit, NodeCache, static serving
    └── gemini.ts                      ──► navigate() handler, prompt, Gemini call, JSON parse
```

### 2.3 Documentation vs. Source Code Discrepancies (Verified)
1. **Swargate station:** `agent.md` (§1, §3, §5) and `server/gemini.ts:45` reference `"swargate"` as a supported station (`detectedStation: "district-court" | "swargate"`), and `README.md:238` mentions `Swargate Station Maps`. In actual code, `stations.json` only defines `"district-court"`, `stationModels3d.ts:3` restricts `StationId = 'district-court'`, and `client/public/maps/` contains only `district-court-{b1,b2,g,l1,l2}.svg` (commit `11ca1ee` deleted `swargate-g.svg`).
2. **Pink Line (PMRDA):** `agent.md` (§1) claims support for Pune Metro's 3-line network including Pink Line ticketing rules. In actual code, `server/gemini.ts:32` and `stations.json` only cover Purple and Aqua lines.
3. **`StepCard` component:** `agent.md` (§3) lists `StepCard` in `client/src/components/`; no such file exists—step rendering lives inline in `App.tsx:317-354`.
4. **Graph lookup claim:** `agent.md` (§1) and `README.md:223` describe `stations.json` as a "local route graph". In actual code, `stations.json` has zero nodes/edges; it is a flat dictionary of 10 pre-authored routes.

---

## 3. Phase 1 — Architecture Audit

### A. Overall Architecture
- **Pattern:** Monolithic client + thin stateless Express BFF (`client/` + `server/` npm workspaces). For MetroMap's actual scale (1–5 stations, static spatial data, single AI proxy endpoint), a modular monolith is the **correct** macro-architecture; microservices or heavy Clean Architecture boilerplate would be counterproductive.
- **Boundary Violations & Coupling:**
  - Navigation domain knowledge is scattered across **four** places with duplicated magic coordinates: `client/src/data/stations.json`, `client/src/utils/offline.ts` (`floorRank`, `destinationFloor`, `floorOrder`, `startPath`), `client/src/data/stationModels3d.ts` (`SVG_VIEWBOX_BY_LEVEL`, `getFloorTransition3D`), and `client/public/maps/*.svg` (`path-*` geometries).
  - `server/gemini.ts` couples Express `Request`/`Response` directly to Gemini SDK invocation, prompt engineering, input validation, and `NodeCache` (`export async function navigate(req: Request, res: Response, cache: NodeCache)`).
  - Circular dependencies: None detected in TS imports (`main -> App -> components/utils/data`).
  - Independent testability: Poor on both sides—`offline.ts` mixes pure logic (`localNavigate`, `mapStepsFor`) with `localStorage`/`navigator.onLine`/`fetch` and JSON side-effect imports (`?url`); `server/gemini.ts` exports only an Express handler (`navigate`), not pure testable functions (`parseResponse` is private).

### B. Frontend Architecture
- **`App.tsx` is overloaded (370 lines):** It manages 12 `useState` hooks + `requestId` ref, online/offline listeners, `localStorage` hydration, API request cancellation/race protection, local recalculation on toggle/language change, landmark picking, step progression, and full page JSX.
- **State Desynchronization Bugs (Verified):**
  1. **AI `detectedLevel` ignored (`client/src/App.tsx:65-80`):** `runNavigation` calls `applyRoute(result.route, result.source, mapStepsFor(landmarkId, destination, lift))` using the *pre-existing* `landmarkId` rather than updating the user's location/floor from `result.route.detectedLevel`. Snap-a-signboard while standing on `L2` will show AI text for `L2`, while 2D/3D maps draw from `gate-g-main` on `G`.
  2. **Stale `localStorage` state on reload (`client/src/App.tsx:44-49`, `offline.ts:80-95`):** `NavigationResponse` does not persist `destination`, `liftFirst`, `landmarkId`, or `language`. Reloading the page hydrates `route` from `localStorage` while `destination` defaults to `'swargate'` and `mapSteps` defaults to `gate-g-main -> swargate`, displaying mismatched route title, steps, and map overlay.
  3. **Inconsistent query context (`client/src/App.tsx:90-103` vs `105-108`):** `showRoute()` includes `I am at ${location}`, whereas `toggleLiftFirst()` and `changeLanguage()` send `"I want to go to ..."`, dropping both the selected landmark AND any prior photo-detected location.
  4. **Missing Vite Dev Proxy (`client/vite.config.ts`):** `npm run dev` serves client on `:5173` and Express on `:8080`, with **no** `server.proxy` for `/api`. In local dev, `fetch('/api/navigate')` hits Vite (`:5173`) and fails silently into offline fallback!
- **Rendering & Accessibility:**
  - `MapViewer.tsx:58-68` fetches `/maps/*.svg` on every floor switch and injects raw SVG markup via `dangerouslySetInnerHTML` (`MapViewer.tsx:195`), mutating DOM attributes directly via `querySelector` (`MapViewer.tsx:75-92`).
  - `IsometricStation3D.tsx` (1,739 lines) runs an **unconditional continuous `requestAnimationFrame` loop** (`IsometricStation3D.tsx:755-1306`) re-projecting, sorting, and rasterizing up to 3 floor SVGs at 60fps even when camera/animation state is idle—a significant mobile battery drain underground.
  - Accessibility: Good baseline (`role="switch"`, `aria-checked`, `aria-live="polite"`, `role="dialog"`, `aria-modal="true"`), **except** `<canvas>` in `IsometricStation3D.tsx` provides no keyboard navigation for 3D features, `CameraModal.tsx` does not trap focus or handle `Escape`, `IsometricStation3D.tsx` fullscreen modal lacks `Escape` handling, and `MapViewer.tsx` step-pin `Reset` button (`line 187`) is hardcoded in English instead of using `i18n`.
- **Dead Code / Unused Exports:**
  - `offline.ts:2,69`: `stationsAssetUrl` is exported but never imported anywhere (causes `stations.json` to be emitted twice in `client/dist`).
  - `offline.ts:112-114`: Wait—`landmarkLine` is used in `App.tsx:261`, `levelsFor` in `MapViewer.tsx:146`.
  - `i18n.ts:49-50, 117-118`: `mainPageTab` and `map3dTab` are defined in all 3 languages (`en`, `mr`, `hi`) and never referenced in any component.
  - `CameraModal.tsx:52`: `{busy && <p>...{s.findingRoute}</p>}` is unreachable in normal flow because `App.tsx:364` calls `setCameraOpen(false)` before `runNavigation()` sets `busy = true`.

### C. Backend Architecture
- **Structure:** Two files (`server/index.ts`: 37 lines; `server/gemini.ts`: 114 lines).
- **Missing Boundaries:** `navigate()` in `server/gemini.ts` handles HTTP request parsing, validation, cache lookup/insertion, prompt construction, Gemini API call, timeout handling, response parsing, and HTTP error responses in one 60-line function.
- **Concrete Backend Flaws:**
  1. **No schema validation:** Manual `typeof` checks only (`server/gemini.ts:58-66`). Any arbitrary `destination` string (including prompt-injection text) is accepted and forwarded to Gemini.
  2. **Catch-all SPA fallback masks API 404s (`server/index.ts:31-33`):** `app.get('*', ...)` serves `index.html` for unknown `/api/*` GET paths.
  3. **No structured logging or request correlation:** Uses `console.log` (`index.ts:36`) and `console.error('Gemini navigation failed:', error)` (`gemini.ts:109`), which may dump raw SDK/network error objects without request IDs or latency metrics.
  4. **No graceful shutdown:** `server/index.ts` lacks `SIGTERM`/`SIGINT` handlers, and `Dockerfile:25` uses `CMD ["npm", "start"]` instead of `CMD ["node", "server/dist/index.js"]`.
  5. **No API versioning or OpenAPI contract:** Routes are unversioned (`/api/health`, `/api/navigate`) and types (`NavigationResponse`) are duplicated manually between `server/gemini.ts` and `client/src/utils/offline.ts`.

### D. Indoor Navigation Engine (Critical Weakness)
Inspection of `client/src/data/stations.json` and `client/src/utils/offline.ts` confirms **there is no graph representation**:
- **No nodes, no weighted edges, no adjacency list, no Dijkstra/A\*.**
- `stations.json` (`routes` object, lines 701–1238) stores 10 static routes (`5 destinations × 2 modes`), each hardcoding `steps` starting from **Ground Gate `gate-g-main` (`[1105, 235]`)**.
- **Verified Correctness Bugs:**
  1. **Wrong instructions when starting off-`G`:** `localNavigate()` (`offline.ts:120-147`) prepends `"You are here: <landmark>"` and blindly returns `route.steps` starting with `"Enter District Court through the green gate..."`. A user starting on `L2` going to `Swargate` is told to enter through the street green gate.
  2. **Text steps vs. Map steps mismatch:** For `swargate`/`pcmc`/`vanaz`/`ramwadi`, `localNavigate()` outputs **5** text steps (`[You are here, G, G, B1, B2]`), while `mapStepsFor()` (`offline.ts:208-234`) outputs **3** map steps (`[G, B1, B2]`). Clicking `Next Step` once advances text to Step 2 (still on `G`) while the map jumps to `B1`! For `dc-gates` starting on `G`, `localNavigate()` outputs **4** text steps (`[You are here, L1, B1, G]`) while `mapSteps` has **1** step (`[G]`).
  3. **Invalid `dc-gates` path order (`stations.json:1150-1237`):** `dc-gates` `steps` list `L1 -> B1 -> G` sequentially—a physical impossibility (one does not walk from `L1` through `B1` to reach `G`; `G` is between `L1` and `B1`).
  4. **Skipped intermediate floors & 3D mid-air jump:** `floorOrder()` (`offline.ts:158-162`) hardcodes `['L1', 'L2']` for Aqua and `['B1', 'B2']` for Purple. Navigating from `L2` to `B2` skips `L1` and `G`, causing `IsometricStation3D.tsx:1148` to call `getFloorTransition3D('district-court', 'L2', 'B1', ...)` which falls through to `stationModels3d.ts:865` and renders a diagonal line using `G`'s coordinates at `L2`'s height!
  5. **Hardcoded obstacle-unaware `startPath()` (`offline.ts:165-206`):** Generates a 3-point L-shaped polyline `[pin, corner, target]` using hardcoded pixel coordinates (`[296, 488]`, `[820, 340]`, etc.) without checking walls, tracks, or fare-gate barriers.
  6. **All 28 landmarks share `"pathId": "path-dc-gates-standard"`** (`stations.json:61..699`), even on `L2` and `B2` where that SVG path ID does not exist (verified by our script).

**Recommendation:** Replace this with a **real indoor navigation graph** (nodes with `{ id, station, level, x, y, type, landmarkId }` + directed/undirected edges with `{ from, to, mode: 'walk' | 'stairs' | 'escalator' | 'lift', distance, accessible, instructionKey }`) traversed by **Dijkstra** (small graph of ~40–100 nodes per station makes Dijkstra trivial, exact, <1ms, and cleanly supports `liftFirst` edge weighting/filtering without needing an A* heuristic). Station data (`nodes`, `edges`, `floors`, `destinations`) must be strictly separated from the graph solver.

### E. AI Integration
- **Current Role:** Gemini (`gemini-2.5-flash` via `@google/genai@^3.7.0`) is currently asked to both **identify location** AND **invent step-by-step navigation instructions and `routeId`** (`server/gemini.ts:20-34`).
- **Why this is architecturally wrong for MetroMap:**
  1. **Non-deterministic wayfinding / hallucination risk:** Gemini has no access to `stations.json` or the SVG floor coordinates. It can invent non-existent platforms, wrong `routeId`s, or stairs-based steps even when `liftFirst: true`. (Notice `offline.ts:278` overwrites Gemini's `routeId` anyway, leaving potentially contradictory Gemini text paired with a static SVG path!)
  2. **Missing `responseSchema`:** `@google/genai` v3.7.0 exports `Type` for structured JSON schemas, yet `gemini.ts:92-97` only sets `responseMimeType: 'application/json'` and parses with manual `JSON.parse` + markdown fence stripping (`gemini.ts:36-38`).
  3. **Prompt injection & input gaps:** Unvalidated `destination` and `query` are interpolated into the user prompt (`gemini.ts:88`); `imageBase64` has no magic-byte/MIME validation or size check beyond Express's 2MB JSON body limit, and hardcodes `mimeType: 'image/jpeg'` (`gemini.ts:89`).
  4. **Cache key & memory risks:** `cacheKey = ${language}:${destination}:${liftFirst}:${text.toLowerCase()}` (`gemini.ts:67`) skips normalization of `destination`, caches arbitrary unvalidated inputs, and `NodeCache` has no `maxKeys`.
- **Target AI Responsibility Split:**
  - **AI owns:** Visual/text/voice *localization & intent extraction* (`detectedStation`, `detectedLevel`, `matchedLandmarkId`, `confidence`, `recognizedSignText`, optional `destinationIntent`, and `feederTip` / `warning` if out-of-scope).
  - **Deterministic Graph Engine owns:** Validation of AI's `matchedLandmarkId` / `detectedLevel` against `stations.json`, route calculation (Dijkstra), step instruction generation (localized from templates), and 2D/3D path coordinates.
  - **Provider Abstraction:** A thin `VisionLocalizer` interface in `server/services/ai/` is justified so Gemini calls are mockable in unit tests and decouple Express from `@google/genai`, without building a bloated multi-vendor framework.

### F. Offline-First & PWA Architecture
- **Assessment:** MetroMap currently has a **hybrid offline fallback** that is close to offline-first, with three concrete gaps:
  1. **Duplicate asset precaching (`client/vite.config.ts:11,23`):** `includeAssets: ['icon.svg', 'maps/*.svg']` overlaps with `workbox.globPatterns: ['**/*.{js,css,html,json,svg,webmanifest}']`, causing `client/dist/sw.js` to list `icon.svg`, `manifest.webmanifest`, and all 5 `maps/district-court-*.svg` **twice** in `precacheAndRoute`.
  2. **Double bundling of `stations.json` (`client/src/utils/offline.ts:1-2,69`):** `stations.json` is imported both as JSON (inlined into `index-*.js`) and via `?url` (`stationsAssetUrl`, unused), emitting an extra `assets/stations-*.json` in `dist/` and precache.
  3. **No `Cache-Control` differentiation (`server/index.ts:30`):** `express.static(clientDist)` serves `sw.js` and `index.html` without `no-cache` / `must-revalidate`, risking stale service worker detection on Cloud Run behind CDN/browser caches.
  4. **Incomplete state persistence:** `localStorage` (`metromap_active_route`) stores only `NavigationResponse`, omitting `destination`, `landmarkId`, `liftFirst`, and `language`.
- **IndexedDB Suitability:** **Not justified right now.** Total static data is ~53 KB (`stations.json`) + ~1.13 MB of 5 SVGs (precached by Workbox Cache Storage). `localStorage` is sufficient for active route state (~1–2 KB) once the schema includes route context (`destination`, `landmarkId`, `liftFirst`, `language`). Avoid adding `idb` or IndexedDB complexity until MetroMap scales to dozens of stations or user-generated offline history.

---

## 4. Phase 3 — Security & Production Readiness

### Verified Findings vs. Theoretical Concerns

| Finding | Classification | Evidence | Impact & Remediation |
|---|---|---|---|
| Unbounded `NodeCache` in `server/index.ts` | **Actual vulnerability (DoS / OOM)** | `server/index.ts:11`, `server/gemini.ts:67,102` | `new NodeCache({ stdTTL: 3600 })` has no `maxKeys`; arbitrary `query` / `destination` strings create distinct keys. Set `maxKeys` (e.g., 500) + strict input allowlist. |
| Prompt injection & unvalidated `destination` / `query` | **Actual bug / abuse vector** | `server/gemini.ts:58-66,88` | Arbitrary `destination` and unbounded `query` are interpolated straight into Gemini prompt. Validate `destination` against enum and cap `query` length (e.g., 300 chars). |
| Unvalidated `imageBase64` & hardcoded `image/jpeg` | **Actual bug / API abuse** | `server/gemini.ts:66,89` | No base64 regex/decoded-byte cap or MIME sniffing; invalid/corrupt payloads are forwarded directly to paid Gemini API. |
| `vite-plugin-pwa` in `dependencies` | **Actual build/supply-chain issue** | `client/package.json:15`, `npm audit --omit=dev` | Keeps `vite`, `workbox-build`, `esbuild`, `glob`, `minimatch` (5 npm audit advisories) inside production `node_modules` after `npm prune --omit=dev`. Move to `devDependencies`. |
| Container runs as `root` & `CMD ["npm", "start"]` | **Actual prod readiness gap** | `Dockerfile:12-25` | Running as `root` violates least privilege; `npm start` as PID 1 breaks `SIGTERM` forwarding; no `server.close()` handler in `server/index.ts`. |
| Catch-all `GET *` serves `index.html` for `/api/*` | **Actual API bug** | `server/index.ts:31-33` | Unknown `/api/*` GETs return `200 text/html` instead of `404 application/json`. |
| `helmet()` default CSP + `upgrade-insecure-requests` | **Operational caveat** | `server/index.ts:14` | Default `helmet()` adds `upgrade-insecure-requests`, which breaks plain HTTP LAN testing on mobile devices (not an issue on HTTPS Cloud Run, needs explicit CSP tuning for local/LAN HTTP). |
| In-memory `rateLimit` & `NodeCache` on Cloud Run | **Architectural constraint** | `server/index.ts:11,21`, `README.md:399` | `--max-instances=10` means rate limits (15/min) and caches are per-instance, not global. Acceptable for low-traffic MVP; requires Memorystore/Redis only if abuse or cost becomes material. |
| `dangerouslySetInnerHTML` for SVG maps | **Low risk (currently safe)** | `MapViewer.tsx:195`, SVG scan | Current 5 local SVGs contain 0 scripts/handlers; still brittle if SVGs ever become dynamic/remote. Sanitize or render `<object>`/React SVG components if expanded. |
| No explicit `cors` middleware | **Currently safe (same-origin prod)** | `server/index.ts` | Safe in single-origin Cloud Run prod; local dev currently broken because `vite.config.ts` lacks `/api` proxy. |
| `GEMINI_API_KEY` exposure | **Verified safe in client** | `server/gemini.ts:15` | Key is read only on server; never exposed to Vite `VITE_*` env or client bundle. Ensure `.env` stays gitignored and use Cloud Run Secret Manager in prod. |

---

## 5. Phase 4 — Software Quality & Testing

### Current State
- **Tests present:** **0** (no unit tests, no integration tests, no E2E tests, no `test` script in any `package.json`).
- **Linting / Formatting:** None configured (no ESLint, no Prettier).
- **CI/CD:** None (no `.github/workflows/`).

### Recommended Testing Strategy & Tooling
1. **Vitest** (client + server + shared): Native Vite/TypeScript compatibility, fast zero-Babel execution.
2. **@testing-library/react + jsdom** (client): Component & hook tests (`App`, `MapViewer`, `CameraModal`, `VoiceButton`).
3. **Supertest** (server): HTTP contract & middleware tests (`/api/health`, `/api/navigate` validation, rate limiter, 404 on `/api/*`, mocked Gemini timeout -> 503).
4. **Playwright** (E2E + offline): Mobile viewport tests, `context.setOffline(true)` verification, service worker precaching, 2D/3D switching, language switching.

### Critical Test Suites Required Before Production
- **Graph Integrity Tests (build-time / CI gate):** Verify every node connects cleanly, every edge references existing nodes, every landmark maps to a valid node, every `pathId`/edge geometry matches existing SVG `viewBox` and `path-*` IDs, and every `liftFirst` route contains zero `stairs`/`escalator` edges.
- **Navigation Engine Unit Tests:** Test every `(startLandmarkId × destination × liftFirst)` combination for valid non-empty routes, exact alignment between text steps and `mapSteps`, and graceful error handling on unknown/unreachable nodes.
- **AI Integration Tests (Mocked `@google/genai`):** Valid JSON response, malformed JSON fallback, 5s timeout -> HTTP 503, missing `GEMINI_API_KEY` -> 503, invalid `detectedLevel` clamping/rejection, and prompt-injection resilience.
- **Offline & Recovery Tests:** `!navigator.onLine`, 503 API timeout fallback, `localStorage` persistence and hydration across reloads preserving `destination`, `landmarkId`, `liftFirst`, and `language`.

---

## 6. Phase 6 — Engineering Standards Evaluation

- **TypeScript Strictness:** `strict: true` enabled in both `client/tsconfig.json` and `server/tsconfig.json` (both pass `tsc --noEmit`). Client also enables `noUnusedLocals` and `noUnusedParameters`; server does not (`server/tsconfig.json`).
- **Type Duplication:** `NavigationResponse` and `Language` are defined separately in `server/gemini.ts` and `client/src/utils/offline.ts` (and `agent.md` defines a stricter union for `detectedStation` / `detectedLevel` than the code actually enforces).
- **DRY vs. Over-Abstraction:** `offline.ts` has clean helpers (`pickLocalized`), but `labelFor` / `landmarkLabel` / `localNavigate` repeat the 3-way `mr`/`hi`/`en` branching 5 times. Conversely, `IsometricStation3D.tsx` avoids external 3D libraries (Three.js) by writing a 1,739-line custom software 3D rasterizer—clever for bundle size, but high maintenance cost.
- **Predictable Error Handling:** Frontend swallows all fetch/compression errors silently into fallback (`requestRoute` catches everything identically, giving the user no distinction between a photo-recognition failure and a network outage!). Backend returns generic `502`/`503` JSON without structured error codes.
- **Configuration & Constants:** `TIMEOUT_MS = 5000`, `stdTTL: 3600`, `limit: 15`, `maxSizeMB: 0.15` are hardcoded literals instead of validated config modules.

---

## 7. Concluding Answers

1. **Is MetroMap currently industry-standard?**  
   **No.** It is a well-presented hackathon/MVP prototype with clean visual design, but it lacks a real graph navigation engine, schema validation, automated tests, CI/CD, observability, and production container hardening.

2. **Is the current technology stack appropriate?**  
   **Yes.** React 18 + TypeScript + Vite + Tailwind + `vite-plugin-pwa` on the client, and Node 20 + Express + `@google/genai` on a single Google Cloud Run container, is lean, cohesive, and well-matched to MetroMap's scale.

3. **Are standard libraries being used correctly?**  
   **Partially.** `browser-image-compression` and `helmet` / `express-rate-limit` are appropriately used. However, `vite-plugin-pwa` is misplaced in `dependencies` with overlapping precache globs, `@google/genai` is missing `responseSchema`, `node-cache` lacks `maxKeys`, and `express` lacks request validation and graceful shutdown.

4. **Which custom implementations should be replaced?**  
   - **Hardcoded route lookup & `startPath()` / `floorOrder()` in `offline.ts`** → Replace with a deterministic **graph + Dijkstra** engine over explicit station nodes/edges.
   - **Free-form AI step generation in `server/gemini.ts`** → Replace with **AI localization (`responseSchema`) + deterministic graph validation/routing**.
   - **Manual `typeof` request/response parsing in `server/gemini.ts`** → Replace with **Zod** schema validation.
   - *(Conditional watch item)* **1,739-line custom canvas 3D engine (`IsometricStation3D.tsx`)**: Keep for now if bundle size & offline simplicity are paramount, but refactor into smaller pure modules + on-demand rendering (`requestAnimationFrame` only while animating/interacting), or evaluate Three.js only if multi-station 3D complexity grows.

5. **Which libraries should be introduced?**  
   - **Runtime:** `zod` (shared/backend/client schema validation), `pino` (structured JSON logging for Cloud Run), `cors` (explicit origin policy if needed, plus Vite dev proxy).
   - **Dev/Test:** `vitest`, `@testing-library/react`, `supertest`, `@playwright/test`, `eslint` + `prettier`.

6. **Which architectural decisions should remain unchanged?**  
   - Single deployable monorepo container on Cloud Run (serving static client + `/api/*`).
   - SVG-based 2D floor maps for crisp, lightweight (<500 KB/floor), offline-capable rendering.
   - Client-side `browser-image-compression` before upload.
   - Client-side deterministic offline routing with 5s API timeout fallback.
   - Web Speech API for zero-dependency multilingual voice I/O.

7. **What are the biggest risks?**  
   - **Wayfinding correctness risk:** Users starting anywhere other than Ground Gate `G` receive wrong step instructions and out-of-sync 2D/3D map highlights (`offline.ts` + `stations.json`), and snapping a signboard photo ignores `detectedLevel` on the map (`App.tsx:79`).
   - **AI hallucination risk:** Gemini directly authors navigation steps without graph verification.
   - **Memory/DoS & cost risk:** Unbounded `NodeCache` + unvalidated base64/prompt inputs on `/api/navigate`.
   - **Zero test coverage:** Any map coordinate or data edit can silently break routes.

8. **What would you change before a real public deployment?**  
   Complete **P0** and **P1** from `docs/PROPOSED_ARCHITECTURE.md`: implement the real node/edge graph + Dijkstra router, restrict Gemini to structured localization (`responseSchema`), sync `detectedLevel` to the map, add `zod` validation + `maxKeys` + `pino` logging + `SIGTERM` shutdown + non-root Docker user, fix `vite-plugin-pwa` placement/precache duplication and Vite dev proxy, and add CI with graph-integrity, unit, API contract, and offline E2E tests.

9. **What should remain untouched?**  
   - Core product UX (3-language selector, high-contrast mobile layout, Lift-First switch, 1-tap visual landmark picker, 5s timeout fallback).
   - Core stack (React 18, TypeScript, Vite, Tailwind, Express, `@google/genai`, Cloud Run).
   - Existing Pune Metro District Court SVG artwork (only extract/align coordinates and route path IDs to the graph).
