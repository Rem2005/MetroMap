# MetroMap — P1.5 Production Verification Report

**Verification Date:** 2026-12-08  
**Verified Baseline:** Commits `c095d3b` through `571c336` (P0 + P1 complete)  
**Environment:** Windows host (`Node.js v22.19.0`), Chromium Mobile (`Playwright Pixel 7`)  
**Rule:** Independent verification prior to P2; zero architectural changes made during verification.

---

## 1. Docker & Production Runtime Verification

| Check | Status | Method & Observed Evidence |
|---|---|---|
| Live `docker build` / `docker run` | **Not Executed (Blocked)** | `docker` CLI / Docker Desktop is not installed on this Windows host (`docker : The term 'docker' is not recognized`). |
| `Dockerfile` static inspection | **Verified** | Multi-stage `node:20-alpine` build copies `shared/`, `client/`, `server/`; runs `npm ci`, `npm run build`, `npm prune --omit=dev`; switches to `USER node`; runs `CMD ["node", "server/dist/index.js"]`. |
| Production dependency footprint | **Verified** | `npm ls --omit=dev --depth=0 --workspaces` shows only `@metromap/shared`, client runtime deps (`react`, `react-dom`, `browser-image-compression`), and 7 server prod deps (`@google/genai`, `express`, `express-rate-limit`, `helmet`, `lru-cache`, `pino`, `zod`). `vite-plugin-pwa` and build tools are excluded. |
| Production `node server/dist/index.js` live HTTP | **Passed** | Started compiled server (`PORT=48080 NODE_ENV=production`) and verified: `GET /api/health` → `200 {"status":"ok","aiConfigured":false}` + `x-request-id` + `x-content-type-options: nosniff`; `POST /api/navigate` invalid destination → `400`; `POST /api/navigate` without key → `503`; `GET /api/does-not-exist` → `404 {"error":"API route not found"}`. |
| `Cache-Control` headers | **Passed** | `GET /sw.js` & `GET /` → `no-cache, no-store, must-revalidate`; `GET /assets/<hash>.js` → `public, max-age=31536000, immutable`. |
| Structured Pino logging | **Passed** | Observed single-line JSON logs with `level`, `time`, `service: "metromap-server"`, `requestId`, `method`, `path`, `statusCode`, `latencyMs`, and `msg`. |
| Graceful `SIGTERM` shutdown | **Partially Verified** | `server/index.ts` registers `SIGTERM`/`SIGINT` handlers calling `server.close()` with a 10s force-exit timer. On Windows `child.kill('SIGTERM')` terminates via `TerminateProcess` (`sig: "SIGTERM"`, `code: null`) without invoking POSIX signal handlers; real Linux/Docker `SIGTERM` drain requires running the container on Linux. |

---

## 2. Browser E2E Verification (`Playwright`)

Executed `npx playwright test --reporter=list` (`chromium-mobile`, Pixel 7 device emulation) against live `node server/dist/index.js` (`PORT=4173`): **3/3 tests passed**.

| Journey Verified | Result | Evidence |
|---|---|---|
| Initial application load | **Passed** | Heading `MetroMap`, `Online` badge, station/destination selectors, and floor landmark buttons visible. |
| Destination selection & route generation | **Passed** | Selected `Swargate` from `L2` (`Ramwadi Platform`), clicked `Show Way!`, verified `Route to Swargate` and `Step 1 of 5`. |
| Navigation starting from non-Ground floors (`L2`, `B2`) | **Passed** | Verified `L2 → L1 → G → B1 → B2` (5 steps) and `B2 → Vanaz` (`B2 → B1 → G → L1 → L2` with `Lift-First Mode`). |
| Floor transitions | **Passed** | Stepping via `Next Step` updated `Floor map — L2` → `L1` → `G` → `B1` → `B2` cleanly. |
| Service worker installation & offline reload | **Passed** | Verified `navigator.serviceWorker.ready` active scope, switched `context.setOffline(true)`, navigated offline (`Offline route`), reloaded page offline (`Saved route` rendered via Workbox SW precache). |
| Persisted navigation state on refresh | **Passed** | After offline reload, `Route to Vanaz`, destination select value `vanaz`, `Lift-First Mode` `aria-checked="true"`, and `Floor map — B2` restored accurately. |
| Network recovery | **Passed** | Switched `context.setOffline(false)`, observed `Online` badge recover, and verified `Show Way!` hit `/api/navigate` (`AI route`, floor `L1`). |
| Corrupted `localStorage` recovery | **Passed** | Seeded `{broken-json` in `metromap_active_route`; app loaded cleanly without crashing. |
| React `ErrorBoundary` | **Passed (Unit/RTL)** | Verified in `client/tests/ErrorBoundary.test.tsx` (render error → accessible `role="alert"` fallback → `Try again` recovery). *(Not artificially injected into live production bundle.)* |

**PWA Nuance Observed:** Workbox `generateSW` runs with `registerType: 'autoUpdate'` without `clientsClaim: true`. Navigation reloads after first registration are served offline cleanly (verified by Playwright), whereas first-visit subresource fetches before any reload rely on the initial HTTP load.

---

## 3. Navigation Correctness & Physical Geometry Audit

Independently cross-checked `shared/src/data/district-court.json` (`36` landmarks, `50` nodes, `64` edges, `5` destinations) against `client/public/maps/district-court-{l2,l1,g,b1,b2}.svg` and `client/src/data/stationModels3d.ts`:

- **Verified Matches:**
  - All 5 SVG `viewBox` dimensions (`L2: 1218×329`, `L1: 1303×334`, `G: 1241×795`, `B1: 1355×685`, `B2: 1291×414`) match `districtCourtGraph.floors` and `node` coordinates (`svgCrossCheck.test.ts` passed).
  - All 360 `(36 landmarks × 5 destinations × 2 modes)` routes succeed with 1:1 `steps.length === mapSteps.length`, zero non-adjacent floor skips, and zero `stairs`/`escalator` edges when `liftFirst: true` (`graphRouter.test.ts` passed).
  - `L2` (Aqua Line) models Ramwadi (`PF 1`) and Vanaz (`PF 2`) as **separate side platforms** connected only via `L1`, preventing impossible track-crossing routes.
  - `B2` (Purple Line) models Swargate (`PF 2`) and PCMC (`PF 1`) on a single **island platform**, allowing direct flat transfers.
  - Vertical transition endpoints match `getFloorTransition3D()` in `client/src/data/stationModels3d.ts:800-868`.
- **Physical Fidelity Limitations (Documented, Not Blocking):**
  1. **Stylized lift `(x, y)` coordinates across SVG floors:** In the source SVG artwork, `lift-g` (`[296, 488]`), `lift-l1` (`[885, 160]`), `lift-l2-top` (`[660, 20]`), `lift-b1` (`[950, 250]`), and `lift-b2-left` (`[200, 200]`) sit at different horizontal coordinates rather than a vertically aligned shaft column; the graph accurately reflects the SVG artwork and 3D transition table.
  2. **AFC Fare-Gate Paid/Unpaid Zone Modeling:** Ground floor (`G`) and `L1` fare gates (`ticket-g-fare`, `ticket-l1`) are modeled as pass-through nodes rather than enforcing ticketed-zone gating (e.g., routing from unpaid street to platform assumes the rider passes through ticket/fare gates).

---

## 4. AI Integration Verification

| Check | Status | Notes |
|---|---|---|
| Live Gemini API calls | **Not Executed (Blocked)** | `GEMINI_API_KEY` is not configured in this environment (`GEMINI_API_KEY: NOT SET`). Live multimodal accuracy against real station photos remains unverified here. |
| Structured output, low-confidence fallback, invalid landmark IDs, deterministic routing independence | **Passed (Mocked)** | Verified in `server/tests/navigationService.test.ts` (8 tests) and `server/tests/api.integration.test.ts` (6 tests): `responseSchema` configured via `@google/genai` `Type`; `confidence < 0.4` falls back to user landmark with uncertainty note; unknown `matchedLandmarkId` resolves to valid floor landmark; Gemini cannot invent `steps` or `routeId`. |

---

## 5. Security Verification Summary

*Note: This review documents verified technical controls and gaps; it is not a formal penetration test or production security certification.*

- **Verified Controls:**
  - `npm audit --omit=dev` → **`0 vulnerabilities`** across production runtime dependencies.
  - `helmet()` active (`x-content-type-options: nosniff`, CSP, etc.); `express-rate-limit` (`15 req/min`) enforced (`429` verified in Supertest).
  - Zod schema validation + base64 magic-byte JPEG/PNG/WebP sniffing (`<= 1.5 MB`) blocks prompt injection strings and spoofed SVG/HTML uploads (`400`).
  - `LRUCache({ max: 500, ttl: 3_600_000 })` prevents unbounded memory growth; Pino redacts `req.headers.authorization` and `req.body.imageBase64`.
- **Remaining Operational Caveats:**
  - `express-rate-limit` and `LRUCache` are per-instance in-memory when Cloud Run scales (`--max-instances=10`).
  - Default `helmet()` enables `upgrade-insecure-requests`, which expects HTTPS in production (Cloud Run provides TLS termination) and may require disabling over plain HTTP LAN testing.
  - Docker container execution as `node` user was verified in `Dockerfile`, pending execution in a Linux Docker environment.

---

## 6. Readiness Verdict for Phase 2 (P2)

No blocking architectural defects were discovered during verification. All 35 Vitest tests and 3 Playwright E2E tests pass against the production build. Proceed to **Phase 2 (P2 Implementation)**.
