# MetroMap — Proposed Architecture & Migration Plan

**Status:** **P0 and P1 implemented** (commits `c095d3b`, `e2b836f`, `d2ae30f`, `927d1be`, `3298e31`). **P2 and P3** remain queued pending approval.  
**Objective:** Evolve MetroMap from a hackathon prototype into a deterministic, testable, production-grade indoor wayfinding platform on its existing React + Express + Gemini + Cloud Run stack—without unnecessary enterprise bloat.

---

## 1. Current Architecture Diagram

```mermaid
flowchart TB
  subgraph Client["Client (React + Vite PWA)"]
    App["App.tsx (370 LOC: UI + State + Hydration + API orchestration)"]
    Cam["CameraModal (compression)"]
    Voice["VoiceButton (Web Speech)"]
    Map2D["MapViewer (fetch SVG + DOM mutation)"]
    Map3D["IsometricStation3D (1739 LOC RAF loop)"]
    Offline["offline.ts (static route lookup + hardcoded startPath)"]
    Data["stations.json (10 hardcoded routes, no graph)"]
    LS[("localStorage (route only)")]
    SW["Workbox SW (duplicate precache)"]

    App --> Cam
    App --> Voice
    App --> Map2D
    Map2D --> Map3D
    App --> Offline
    Offline --> Data
    Offline --> LS
    SW -.-> Map2D
  end

  subgraph Server["Server (Express on Cloud Run)"]
    Index["index.ts (helmet + rateLimit + static * catch-all)"]
    GeminiH["gemini.ts (HTTP handler + prompt + NodeCache unbounded + @google/genai)"]
    GeminiAPI["Google Gemini 2.5 Flash (generates free-form steps + routeId)"]

    Index --> GeminiH
    GeminiH --> GeminiAPI
  end

  Offline -- "POST /api/navigate (5s timeout, broken in Vite dev)" --> Index
```

---

## 2. Proposed Architecture Diagram

Key architectural shift: **Separation of AI localization from deterministic graph routing**, paired with a shared domain/schema layer (`shared/`) usable by both client (offline) and server (validation/localization).

```mermaid
flowchart TB
  subgraph Shared["shared/ (Pure TS Domain & Schemas)"]
    Types["contracts/navigation.ts (Zod schemas + TS types)"]
    GraphData["data/district-court.graph.json (nodes, edges, landmarks, destinations)"]
    Router["navigation/graphRouter.ts (Dijkstra + liftFirst filter + step generator)"]
    Validator["navigation/graphValidator.ts (CI graph & SVG integrity checks)"]
  end

  subgraph Client["client/src/"]
    Pages["App.tsx (thin shell) + ErrorBoundary"]
    Hooks["hooks/ (useNavigation, useOnlineStatus, usePersistedSettings)"]
    API["services/navigationApi.ts (fetch + 5s AbortController + fallback)"]
    Features["components/ (WayfindingControls, StepList, Map2DViewer, CameraModal, VoiceButton)"]
    Iso3D["features/station3d/ (projection, renderer, hitTest, IsometricStation3D)"]
    Storage["services/routeStorage.ts (validated localStorage with full context)"]
    SW2["Workbox SW (deduplicated precache)"]

    Pages --> Hooks
    Hooks --> API
    Hooks --> Storage
    Hooks --> Router
    Features --> Iso3D
    API --> Types
    Router --> GraphData
  end

  subgraph Server["server/src/"]
    AppFactory["app.ts (Express + helmet + /api/* 404 + cache headers + pino)"]
    Routes["routes/navigate.ts + routes/health.ts"]
    ReqVal["middleware/validate.ts (Zod body & base64 validation)"]
    Service["services/navigationService.ts (cache + AI localizer + deterministic check)"]
    AI["services/ai/visionLocalizer.ts + geminiLocalizer.ts (responseSchema)"]
    Cache["infrastructure/cache.ts (bounded LRUCache)"]
    Env["config/env.ts (Zod env validation)"]

    AppFactory --> Routes
    Routes --> ReqVal
    Routes --> Service
    Service --> Cache
    Service --> AI
    Service --> GraphData
    AI --> Types
    AppFactory --> Env
  end

  API -- "POST /api/v1/navigate (Vite proxy in dev)" --> Routes
```

---

## 3. Proposed Folder Structure

```text
MetroMap/
├── shared/                              # Pure TypeScript domain (zero Node/DOM deps)
│   ├── contracts/
│   │   └── navigation.ts                # Zod schemas: NavigateRequest, AiLocalizationResult, NavigationResponse
│   ├── data/
│   │   └── stations/
│   │       └── district-court.json      # Nodes, edges (walk/stairs/escalator/lift), landmarks, destinations
│   └── navigation/
│       ├── graphRouter.ts               # Dijkstra solver supporting liftFirst & startLandmarkId -> destinationId
│       ├── stepFormatter.ts             # Multilingual (en/mr/hi) step text & MapStep builder (1:1 aligned)
│       └── graphValidator.ts            # Pure integrity checks (connectivity, SVG viewBox bounds, lift-only reachability)
├── client/
│   ├── public/maps/*.svg
│   └── src/
│       ├── components/                  # ErrorBoundary, CameraModal, VoiceButton, StepList, StationControls
│       ├── features/
│       │   ├── map2d/MapViewer2D.tsx    # Fetches & caches SVGs in memory, renders dynamic route polyline from graph edges
│       │   └── station3d/               # Split from 1,739-LOC monolith
│       │       ├── IsometricStation3D.tsx
│       │       ├── projection.ts        # 3D math, lighting, polygon subdivision
│       │       ├── renderer.ts          # Canvas draw passes & on-demand frame scheduler
│       │       └── hitTest.ts           # Polygon/circle picking
│       ├── hooks/
│       │   ├── useNavigation.ts         # Coordinates online AI + offline graph fallback + race guard
│       │   └── useOnlineStatus.ts
│       ├── services/
│       │   ├── navigationApi.ts         # Fetch /api/navigate with 5s AbortController
│       │   └── routeStorage.ts          # Versioned localStorage persistence (route + destination + landmarkId + liftFirst + language)
│       ├── utils/i18n.ts
│       └── App.tsx                      # Thin layout shell (<150 LOC)
├── server/
│   └── src/
│       ├── config/env.ts                # Zod-validated PORT, GEMINI_API_KEY, NODE_ENV, CACHE_MAX_KEYS
│       ├── infrastructure/
│       │   ├── cache.ts                 # Bounded LRUCache
│       │   └── logger.ts                # Pino structured JSON logger
│       ├── middleware/
│       │   ├── rateLimit.ts
│       │   ├── validateRequest.ts       # Zod middleware + base64 MIME/size guard
│       │   └── errorHandler.ts
│       ├── routes/
│       │   ├── health.ts                # GET /api/health (liveness + AI readiness boolean)
│       │   └── navigate.ts              # POST /api/navigate
│       ├── services/
│       │   ├── ai/
│       │   │   ├── visionLocalizer.ts   # Provider-independent interface
│       │   │   └── geminiLocalizer.ts   # @google/genai + responseSchema + AbortSignal
│       │   └── navigationService.ts     # Orchestrates cache -> AI localization -> deterministic landmark/level check
│       ├── app.ts                       # Exported Express app (testable via Supertest without listening)
│       └── index.ts                     # HTTP server + SIGTERM/SIGINT graceful shutdown
└── tests/ (or per-workspace __tests__)
    ├── shared/graphRouter.test.ts
    ├── shared/graphIntegrity.test.ts
    ├── server/navigate.contract.test.ts
    ├── client/App.test.tsx
    └── e2e/wayfinding.spec.ts
```

---

## 4. Module Responsibility Matrix

| Module | Owns | MUST NOT Own |
|---|---|---|
| `shared/navigation/graphRouter.ts` | Shortest-path graph traversal (Dijkstra), `liftFirst` edge filtering/weighting, unreachable-path handling. | UI state, DOM/SVG manipulation, `localStorage`, HTTP calls, AI prompts. |
| `shared/data/stations/*.json` | Physical nodes (`id`, `level`, `x`, `y`), edges (`from`, `to`, `mode`, `cost`, `svgPathPoints`), landmarks, destinations. | Routing algorithms or hardcoded step-order switch statements. |
| `shared/contracts/navigation.ts` | Canonical Zod schemas & TS types shared across client and server. | Network or storage side effects. |
| `client/src/hooks/useNavigation.ts` | Triggering API requests, applying `detectedLevel` -> `landmarkId` synchronization, offline fallback, race condition cancellation. | Raw `fetch` details, Dijkstra logic, JSX markup. |
| `client/src/features/map2d` & `station3d` | Rendering SVG/3D visuals for a given `MapStep[]` and emitting user landmark/floor selection callbacks. | Computing routes or calling `/api/navigate`. |
| `server/src/routes/*` | HTTP status codes, request/response wiring, middleware composition. | Gemini prompts, SDK imports, cache keys, or navigation business logic. |
| `server/src/services/ai/*` | Multimodal signboard/text localization & intent extraction via `VisionLocalizer` interface using `responseSchema`. | Generating authoritative turn-by-turn routes or managing Express `req`/`res`. |
| `server/src/services/navigationService.ts` | Cache lookup, invoking `VisionLocalizer`, clamping/validating detected station/level/landmark against station metadata. | Raw HTTP parsing or Express middleware. |

---

## 5. Data Flow Diagrams

### 5.1 Normal Navigation Flow (Online, Landmark Selected)

```mermaid
sequenceDiagram
  actor User
  participant UI as App / useNavigation
  participant Graph as shared/graphRouter
  participant API as POST /api/navigate
  participant Cache as LRUCache

  User->>UI: Select landmark + destination + liftFirst + click "Show Way!"
  UI->>Graph: computeRoute(landmarkId, destination, liftFirst, lang)
  Note over UI,Graph: Instant deterministic route available immediately
  UI->>API: { station, landmarkId, destination, liftFirst, language, query }
  API->>Cache: lookup(normalizedKey)
  alt Cache Hit
    Cache-->>API: cached localization / tip
  else Cache Miss
    API-->>UI: 200 (grounded response or fast deterministic confirm)
  end
  UI->>UI: Sync MapViewer + StepList (1:1 aligned steps) + saveRoute()
```

### 5.2 AI-Assisted Identification Flow (Camera / Voice)

```mermaid
sequenceDiagram
  actor User
  participant Cam as CameraModal (compressed JPEG)
  participant UI as useNavigation
  participant Server as navigate route -> navigationService
  participant AI as GeminiLocalizer (responseSchema)
  participant Graph as shared/graphRouter

  User->>Cam: Snap signboard / speak location
  Cam->>UI: base64 image (<=150KB, 800px)
  UI->>Server: POST /api/navigate (5s AbortController)
  Server->>Server: Validate Zod schema + base64 MIME/size
  Server->>AI: localizeFromInput(imageBase64, query, station)
  alt AI returns valid JSON within 5s
    AI-->>Server: { detectedStation, detectedLevel, matchedLandmarkId, confidence, feederTip }
    Server->>Server: Validate landmarkId/level against station graph metadata
    Server-->>UI: 200 { localization }
    UI->>UI: Update landmarkId & pickFloor from detectedLandmarkId/Level
    UI->>Graph: computeRoute(matchedLandmarkId, destination, liftFirst, lang)
    Graph-->>UI: Aligned steps[] + mapSteps[]
  else Timeout (503) or Invalid AI output
    Server-->>UI: 503 / 502
    UI->>Graph: Fallback computeRoute(currentLandmarkId, destination, liftFirst, lang)
  end
```

### 5.3 Offline Navigation Flow

```mermaid
flowchart LR
  Start["User taps Show Way or Landmark"] --> Check{"navigator.onLine?"}
  Check -- "false" --> Local["shared/graphRouter.computeRoute(landmarkId, dest, liftFirst, lang)"]
  Check -- "true" --> Fetch["POST /api/navigate (5s timeout)"]
  Fetch -- "timeout / 5xx / network error" --> Local
  Local --> Persist["routeStorage.save(route + dest + landmarkId + liftFirst + lang)"]
  Persist --> Render["Render 1:1 aligned Steps + 2D SVG / 3D Route"]
```

### 5.4 Lift-First Navigation Flow

```mermaid
flowchart TD
  Req["computeRoute(startNode, destPlatform, liftFirst)"] --> Filter{"liftFirst === true?"}
  Filter -- "true" --> OnlyLift["Filter graph edges: allow mode in ['walk', 'lift'] (exclude 'stairs', 'escalator')"]
  Filter -- "false" --> AllModes["Allow all edges (prefer escalator/walk over long detours)"]
  OnlyLift --> Dijkstra["Run Dijkstra shortest path"]
  AllModes --> Dijkstra
  Dijkstra --> PathFound{"Path exists?"}
  PathFound -- "yes" --> Emit["Generate 1:1 Step[] + MapStep[] via lift shafts & flat corridors"]
  PathFound -- "no" --> Err["Return explicit accessibility-unavailable warning (never silently route via stairs)"]
```

---

## 6. Exact Dependency Recommendations

| Action | Package | Workspace | Reason |
|---|---|---|---|
| **ADD** | `zod` | `server` (and `shared` / `client` if desired) | Request/response schema validation, base64/enum checks, env validation, AI output validation. |
| **REPLACE** | `lru-cache` (replaces `node-cache`) | `server` | Actively maintained, TypeScript-native, strict `max` memory bound prevents OOM DoS. |
| **ADD** | `pino` | `server` | Structured JSON logs for Google Cloud Run / Cloud Logging with request IDs and latency. |
| **MOVE** | `vite-plugin-pwa` (`dependencies` → `devDependencies`) | `client` | Eliminates build tools (`workbox-build`, `glob`, `minimatch`, `vite`) and 5 audit advisories from production `node_modules`. |
| **UPGRADE** | `vite` (to patched `^6.x` / `^5.x` fix) | `client` (`devDep`) | Resolves `esbuild` dev-server advisory (GHSA-67mh-4wv8-2f99) and add `/api` dev proxy. |
| **ADD (`devDep`)** | `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`, `supertest`, `@playwright/test` | Root / workspaces | Complete test pyramid: graph integrity, navigation unit tests, Express contract tests, React UI tests, offline E2E. |
| **ADD (`devDep`)** | `eslint`, `typescript-eslint`, `prettier` | Root | Enforce hook rules, unused-code checks, and formatting in CI. |

---

## 7. Prioritized Migration Plan (`P0` → `P3`)

### P0 — Critical Correctness, Security & Reliability (Must fix before public launch)

1. **Replace hardcoded route lookup with a real node/edge Graph + Dijkstra engine**
   - **Current problem:** Routes in `stations.json` always start from street gate `G`, `dc-gates` sequences `L1 -> B1 -> G`, `localNavigate()` and `mapStepsFor()` emit mismatched step counts/floors, and inter-line paths (`L2 -> B2`) skip `L1`/`G`.
   - **Evidence:** `client/src/data/stations.json:701-1238`, `client/src/utils/offline.ts:120-234`, `client/src/data/stationModels3d.ts:865-867`.
   - **Recommended solution:** Author `district-court.graph.json` with explicit nodes and weighted edges (`walk`, `stairs`, `escalator`, `lift`) across all 5 levels; implement a pure Dijkstra solver + 1:1 `Step` & `MapStep` formatter in `shared/navigation/`.
   - **Expected benefit:** Accurate routing from *any* starting landmark to *any* destination, strict `liftFirst` enforcement, 1:1 text-to-map step alignment, and multi-station extensibility.
   - **Complexity:** Medium-High (requires mapping/verifying ~40–60 physical coordinates on the 5 SVGs).
   - **Risk of regression:** Medium (mitigated by a build-time graph integrity validator and exhaustive `(landmark × destination × liftFirst)` unit tests).
   - **Files affected:** `client/src/data/stations.json`, `client/src/utils/offline.ts`, `client/src/components/MapViewer.tsx`, `client/src/data/stationModels3d.ts` (new `shared/` module).

2. **Restrict Gemini AI to visual/text localization + enforce `responseSchema` + sync `detectedLevel` in UI**
   - **Current problem:** Gemini invents ungrounded free-form steps/routeIds without `responseSchema`; `App.tsx` discards `result.route.detectedLevel` and plots from stale `landmarkId`.
   - **Evidence:** `server/gemini.ts:20-53,92-97`, `client/src/App.tsx:65-80`, `client/src/utils/offline.ts:278`.
   - **Recommended solution:** Update Gemini prompt & `responseSchema` (via `@google/genai` `Type`) to output `{ detectedStation, detectedLevel, matchedLandmarkId, confidence, destinationIntent, feederTip }`; validate against station metadata on server; compute actual route deterministically via the graph router; update `landmarkId` & `pickFloor` in client state.
   - **Expected benefit:** Eliminates AI route hallucinations and synchronizes signboard photos with 2D/3D maps.
   - **Complexity:** Medium.
   - **Risk of regression:** Medium (test with mocked Gemini responses).
   - **Files affected:** `server/gemini.ts`, `client/src/App.tsx`, `client/src/utils/offline.ts`.

3. **Add `zod` request/image validation & bounded `lru-cache` on `/api/navigate`**
   - **Current problem:** Prompt injection via arbitrary `destination`/`query`; unvalidated `imageBase64` forwarded to Gemini; unbounded `NodeCache` allows OOM DoS.
   - **Evidence:** `server/index.ts:11`, `server/gemini.ts:58-67,88-89,102`.
   - **Recommended solution:** Validate body with Zod (`destination` enum, `language` enum, `query` max 300 chars, valid base64 image with magic-byte MIME detection `jpeg/png/webp`), replace `NodeCache` with `LRUCache({ max: 500, ttl: 3600_000 })`, and normalize cache keys.
   - **Expected benefit:** Prevents OOM crashes, blocks prompt-injection strings, and protects paid Gemini quota.
   - **Complexity:** Low.
   - **Risk of regression:** Low.
   - **Files affected:** `server/index.ts`, `server/gemini.ts`, `server/package.json`.

4. **Establish core automated test suite & CI gate**
   - **Current problem:** 0% test coverage; no CI pipeline.
   - **Evidence:** Absence of test files/scripts in root, `client/package.json`, `server/package.json`, and no `.github/workflows/`.
   - **Recommended solution:** Add Vitest + Supertest + Graph Integrity tests + GitHub Actions workflow running `tsc --noEmit`, graph validation, unit tests, and production build on every PR.
   - **Expected benefit:** Prevents silent route/map breakage.
   - **Complexity:** Medium.
   - **Risk of regression:** None (additive).
   - **Files affected:** `package.json`, `client/package.json`, `server/package.json`, new `tests/` and `.github/workflows/ci.yml`.

---

### P1 — Important Architectural & Production Readiness Improvements

5. **Fix `vite-plugin-pwa` dependency placement, duplicate precache globs, `stations.json` double-bundling, and Vite dev `/api` proxy**
   - **Current problem:** `vite-plugin-pwa` in `dependencies` pulls 5 vulnerable build packages into prod Docker image; `sw.js` duplicates SVG/icon entries; unused `stationsAssetUrl` emits duplicate `stations.json`; `npm run dev` cannot reach `/api/navigate`.
   - **Evidence:** `client/package.json:15`, `client/vite.config.ts:1-28`, `client/src/utils/offline.ts:2,69`, `client/dist/sw.js:1`.
   - **Recommended solution:** Move `vite-plugin-pwa` to `devDependencies`, remove redundant `includeAssets` entries covered by `globPatterns`, remove dead `stationsAssetUrl` `?url` import, align manifest `theme_color`/`background_color` (`#F8FAFC`), and add `server: { proxy: { '/api': 'http://localhost:8080' } }` in `vite.config.ts`.
   - **Expected benefit:** Smaller, vulnerability-free prod `node_modules`, faster PWA install, working local full-stack dev.
   - **Complexity:** Low.
   - **Risk of regression:** Low (verify built `sw.js` manifest).
   - **Files affected:** `client/package.json`, `client/vite.config.ts`, `client/src/utils/offline.ts`.

6. **Harden Express server & Dockerfile for Google Cloud Run**
   - **Current problem:** Container runs as `root` with `CMD ["npm", "start"]`; no `SIGTERM` handler; catch-all `*` masks `/api/*` 404s; no `Cache-Control` headers for `sw.js`/`index.html`; unstructured `console` logging; `/api/health` lacks readiness detail.
   - **Evidence:** `Dockerfile:10-25`, `server/index.ts:17-37`, `server/gemini.ts:109`.
   - **Recommended solution:** Add `USER node` and `CMD ["node", "server/dist/index.js"]` in `Dockerfile`; prune to server prod deps only; add `SIGTERM`/`SIGINT` `server.close()` handler; add `app.use('/api', ...)` 404 handler; set `no-cache` on `sw.js`/`index.html`; add `pino` structured logger and `aiConfigured` in `/api/health`.
   - **Expected benefit:** Clean Cloud Run rolling deployments, Cloud Logging integration, reduced container attack surface.
   - **Complexity:** Low-Medium.
   - **Risk of regression:** Low.
   - **Files affected:** `Dockerfile`, `server/index.ts`, `server/gemini.ts` (split into `app.ts`, `routes/`, `services/`).

7. **Decompose `App.tsx` & fix `localStorage` persistence + photo-context retention**
   - **Current problem:** `App.tsx` (370 LOC) mixes all concerns; reload loses `destination`/`landmarkId`/`liftFirst`/`language`; toggling `liftFirst` or language after a photo snap drops location context.
   - **Evidence:** `client/src/App.tsx:21-135`, `client/src/utils/offline.ts:80-95`.
   - **Recommended solution:** Extract `useNavigation` hook and `routeStorage.ts` storing `{ route, destination, landmarkId, liftFirst, language }` with schema check; preserve `landmarkId` across `liftFirst`/language recalculations; add `ErrorBoundary` around app & 3D view.
   - **Expected benefit:** Reliable reloads underground, cleaner components, crash isolation.
   - **Complexity:** Medium.
   - **Risk of regression:** Low-Medium.
   - **Files affected:** `client/src/App.tsx`, `client/src/main.tsx`, new `hooks/` and `services/`.

---

### P2 — Maintainability, Performance & Accessibility

8. **Modularize `IsometricStation3D.tsx` (1,739 LOC) & switch to on-demand rendering**
   - **Current problem:** Single 1,739-LOC file runs continuous 60fps `requestAnimationFrame` even when idle.
   - **Evidence:** `client/src/components/IsometricStation3D.tsx:755-1306`.
   - **Recommended solution:** Split into `projection.ts`, `renderer.ts`, `hitTest.ts`; run RAF only during camera interpolation, active route dash animation (throttled to ~20–30fps or paused when off-screen/hidden via `visibilitychange`), or user pointer drag.
   - **Expected benefit:** Lower smartphone battery usage and maintainable 3D code.
   - **Complexity:** Medium.
   - **Risk of regression:** Medium (verify touch/mouse orbit and SVG projection).
   - **Files affected:** `client/src/components/IsometricStation3D.tsx` + new `features/station3d/*`.

9. **Fix accessibility, voice lifecycle, and i18n polish**
   - **Current problem:** Unlocalized `"Reset"` button in `MapViewer.tsx:187`; modals lack `Escape` / focus trap; `CameraModal` `busy` message unreachable; `VoiceButton` doesn't clean up on unmount or handle `recognition.start()` errors / async `getVoices()`.
   - **Evidence:** `client/src/components/MapViewer.tsx:187`, `CameraModal.tsx:44,52`, `VoiceButton.tsx:38-63`, `i18n.ts:49-50`.
   - **Recommended solution:** Localize `"Reset"`, add `Escape` handler + focus management to modals, wrap `recognition.start()` in `try/catch` + unmount cleanup, remove unused `mainPageTab`/`map3dTab` keys, and keep `CameraModal` spinner or show inline loading banner cleanly.
   - **Expected benefit:** Better screen-reader/keyboard support and zero dead UI states.
   - **Complexity:** Low.
   - **Risk of regression:** Low.
   - **Files affected:** `MapViewer.tsx`, `CameraModal.tsx`, `VoiceButton.tsx`, `i18n.ts`, `IsometricStation3D.tsx`.

10. **Add ESLint + Prettier + Playwright E2E offline suite**
    - **Current problem:** No lint enforcement or automated offline browser tests.
    - **Evidence:** Root and workspace `package.json` files.
    - **Recommended solution:** Add ESLint (`typescript-eslint`, `react-hooks`), Prettier, and Playwright tests covering offline route generation, 2D/3D switching, lift-first toggle, and language switching.
    - **Expected benefit:** Enforces engineering standards automatically in CI.
    - **Complexity:** Low-Medium.
    - **Risk of regression:** None.
    - **Files affected:** Root config files, `package.json`, `e2e/`.

---

### P3 — Future Enhancements

11. **Multi-station onboarding (e.g., Swargate, Shivajinagar) & stale-doc cleanup**
    - **Current problem:** `agent.md` and `server/gemini.ts:45` still reference `swargate` while `stations.json` and `stationModels3d.ts` support only `district-court`.
    - **Evidence:** `agent.md:5`, `server/gemini.ts:45`, `client/src/data/stations.json:2-9`, `client/src/data/stationModels3d.ts:3`.
    - **Recommended solution:** Sync `agent.md` to actual current scope now, and onboard new stations purely by adding `<station-id>.graph.json` + SVGs + optional 3D model definition once P0 graph routing is in place.
    - **Complexity:** Low (doc sync) / Medium per additional station.
    - **Risk of regression:** Low.
    - **Files affected:** `agent.md`, `README.md`, `shared/data/stations/*`.
