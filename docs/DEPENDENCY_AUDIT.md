# MetroMap — Dependency & Library Audit

**Initial Audit Date:** 2026-12-08  
**Post-Implementation Update:** 2026-12-08 (P0 + P1 applied)  
**Sources Verified:** `package.json`, `client/package.json`, `server/package.json`, `shared/package.json`, `npm audit`, `npm audit --omit=dev`.

> **Implementation Update:** `zod`, `lru-cache`, and `pino` were added to `server`; `node-cache` was removed; `vite-plugin-pwa` was moved from `dependencies` to `devDependencies` in `client`; `vitest`, `supertest`, `@types/supertest`, `@testing-library/react`, and `jsdom` were added as root `devDependencies`. Production dependency audit (`npm audit --omit=dev`) now reports **0 vulnerabilities**.

---

## 1. Direct Dependency Audit Table

### Root Workspace (`package.json`)

| Package | Installed / Spec | Current Usage | Industry Adoption | Assessment | Recommendation |
|---|---|---|---|---|---|
| `concurrently` | `^9.1.2` (`devDep`) | Runs `client` (`vite`) and `server` (`tsx watch`) together in `npm run dev`. | Standard monorepo dev runner. | Appropriate, zero runtime impact. | **KEEP** |

### Client (`client/package.json`)

| Package | Installed / Spec | Current Usage | Industry Adoption | Assessment | Recommendation |
|---|---|---|---|---|---|
| `react` | `18.3.1` (`^18.3.1`) | UI rendering across `App.tsx`, `MapViewer.tsx`, `CameraModal.tsx`, `VoiceButton.tsx`, `IsometricStation3D.tsx`. | Industry standard. | Used well; `App.tsx` needs hook extraction, not a framework change. | **KEEP** |
| `react-dom` | `18.3.1` (`^18.3.1`) | `ReactDOM.createRoot` mount in `client/src/main.tsx`. | Industry standard. | Appropriate. | **KEEP** |
| `browser-image-compression` | `2.0.2` (`^2.0.2`) | Compresses signboard photos to ~150 KB / 800px JPEG in `CameraModal.tsx:25-30` before upload. | Widely adopted for client-side image shrinking. | Prevents large uploads on weak underground mobile signal. | **KEEP** |
| `vite-plugin-pwa` | `1.1.0` (`1.1.0`) | Generates `sw.js`, `manifest.webmanifest`, and Workbox precache in `client/vite.config.ts`. | Standard Vite PWA integration. | **Misplaced in `dependencies` instead of `devDependencies`**, causing `workbox-build`, `glob`, `minimatch`, and `vite` to survive `npm prune --omit=dev` in Docker. Also has duplicate precache globs (`includeAssets` + `globPatterns`). | **KEEP (Move to `devDependencies` & fix config)** |
| `vite` | `5.4.21` (`^5.4.11` `devDep`) | Frontend dev server & bundler. | Industry standard. | Missing `server.proxy` for `/api`, breaking AI calls during `npm run dev`. Also flagged by `npm audit` (`<=6.4.3` high advisory via `esbuild`). | **KEEP (Upgrade to patched Vite & add `/api` proxy)** |
| `@vitejs/plugin-react` | `4.7.0` (`^4.3.4` `devDep`) | React Fast Refresh / JSX transform. | Official Vite plugin. | Appropriate. | **KEEP** |
| `tailwindcss` | `3.4.19` (`^3.4.17` `devDep`) | Utility-first styling (`client/tailwind.config.js`). | Industry standard. | Clean custom Pune Metro palette tokens (`brand`, `aqua`, `route`, `danger`). | **KEEP** |
| `postcss` | `8.5.34` (`^8.4.49` `devDep`) | CSS pipeline for Tailwind. | Standard. | Appropriate. | **KEEP** |
| `autoprefixer` | `10.7.1` (`^10.4.20` `devDep`) | Vendor prefixing in `postcss.config.js`. | Standard. | Appropriate. | **KEEP** |
| `typescript` | `5.9.3` (`^5.6.3` `devDep`) | `tsc --noEmit` strict type-checking. | Industry standard. | `strict: true` passes cleanly. | **KEEP** |
| `@types/react` / `@types/react-dom` | `18.3.32` / `18.3.7` (`devDep`) | React 18 TypeScript types. | Standard. | Appropriate. | **KEEP** |

> **Workspace Packaging Note:** In a monorepo bundled into a single static `client/dist` inside Docker (`Dockerfile:10` runs `npm prune --omit=dev`), `react`, `react-dom`, and `browser-image-compression` are only needed at Vite build time, while `vite-plugin-pwa` is strictly a build tool. At minimum `vite-plugin-pwa` must move to `devDependencies` (and Docker production stage can prune client workspaces or install `--workspace=server --omit=dev`).

### Server (`server/package.json`)

| Package | Installed / Spec | Current Usage | Industry Adoption | Assessment | Recommendation |
|---|---|---|---|---|---|
| `@google/genai` | `3.7.0` (`^3.7.0`) | Calls `gemini-2.5-flash` via `ai.models.generateContent()` in `server/gemini.ts`. | Official Google GenAI SDK. | Correct SDK, but underutilized: omits `responseSchema` (despite `Type` being exported by v3.7.0), lacks retry/structured error classification, and hardcodes `image/jpeg`. | **KEEP (Add `responseSchema` & wrap behind service interface)** |
| `express` | `4.22.3` (`^4.21.2`) | HTTP server, `/api/health`, `/api/navigate`, static serving of `client/dist`. | Industry standard. | Solid choice for 2 endpoints + static SPA; missing structured error middleware, `/api/*` 404 guard, cache-control headers, and `SIGTERM` shutdown. | **KEEP** |
| `express-rate-limit` | `8.7.5` (`^8.7.5`) | Limits `/api/navigate` to 15 req/min/IP (`server/index.ts:21-27`). | Standard Express rate limiter. | Correct `trust proxy` setting for Cloud Run, though per-instance in-memory store resets on scale-out; consider a looser global `/api` limiter + tighter AI-specific limiter. | **KEEP** |
| `helmet` | `8.3.0` (`^8.3.0`) | Default security headers (`server/index.ts:14`). | Industry standard. | Good baseline; default CSP includes `upgrade-insecure-requests` which can hinder HTTP LAN testing, and should explicitly configure `contentSecurityPolicy` if needed. | **KEEP (Tune CSP config)** |
| `node-cache` | `5.1.2` (`^5.1.2`) | In-memory cache (`stdTTL: 3600`) for text-only `/api/navigate` responses. | Mature, simple in-memory cache (`node-cache` is older; `lru-cache` is more actively maintained and bounds memory natively). | **Memory DoS risk:** configured without `maxKeys`. Unbounded keys for 1 hour can exhaust Cloud Run RAM. | **REPLACE** with `lru-cache` (or add `maxKeys` + strict key normalization) |
| `tsx` | `4.23.15` (`^4.19.2` `devDep`) | `tsx watch index.ts` in server dev script. | Standard TS runner. | Appropriate. | **KEEP** |
| `typescript` | `5.9.3` (`^5.6.3` `devDep`) | Server compilation (`tsc -p tsconfig.json`). | Industry standard. | Enable `noUnusedLocals` / `noUnusedParameters` to match client. | **KEEP** |
| `@types/express` / `@types/node` | `4.17.25` / `20.19.43` (`devDep`) | Express 4 & Node 20 types. | Standard. | Appropriate. | **KEEP** |

---

## 2. Evaluation of Missing Library Categories

Per the audit guidelines, every candidate category is evaluated critically—**recommending additions only where manual code is demonstrably insufficient or risky**.

### 2.1 Recommended Additions (`ADD`)

#### 1. `zod` (Runtime Schema & Env Validation — Server + Client/Shared)
- **Problem solved:** Eliminates manual `typeof` parsing in `server/gemini.ts:58-66`, validates `NavigationResponse` returned from AI or loaded from `localStorage` (`offline.ts:91`), and validates startup env vars (`PORT`, `GEMINI_API_KEY`).
- **Why existing implementation is insufficient:** `server/gemini.ts:36-53` uses unsafe `JSON.parse(...) as Partial<NavigationResponse>`, accepts arbitrary `destination` strings (prompt injection), accepts unvalidated `imageBase64`, and `offline.ts:91` trusts raw `localStorage` JSON via `as NavigationResponse`.
- **Alternatives:** `valibot` (smaller bundle), `joi` (server-heavy, weak TS inference), `ajv` (JSON Schema boilerplate). `zod` offers first-class TypeScript type inference (`z.infer`), universal browser/Node support, and ecosystem ubiquity.
- **Maintenance & compatibility:** Actively maintained (`zod` v3/v4), zero dependencies, ESM/CJS compatible.
- **Bundle/runtime impact:** ~12–14 KB gzipped on client (or server-only if kept to API + build-time JSON checks, ~0 KB client impact if client uses lightweight guards or shared minimal schemas).
- **Verdict:** **WORTH ADDING** — highest ROI dependency for contract safety and security.

#### 2. `lru-cache` (Bounded In-Memory Cache — Replaces `node-cache`)
- **Problem solved:** Bounds server memory with deterministic `max` entry count + `ttl` eviction.
- **Why existing implementation is insufficient:** `node-cache` (`5.1.2`, last major release years ago) defaults to unlimited keys (`maxKeys: -1`); `server/index.ts:11` never sets `maxKeys`.
- **Alternatives:** Configure `node-cache` with `maxKeys: 500` (zero new dependency) vs. `lru-cache` (actively maintained by isaacs, TypeScript-native, O(1) LRU eviction, zero dependencies).
- **Maintenance & compatibility:** Actively maintained (v10/v11), tiny footprint (~15 KB unpacked).
- **Verdict:** **WORTH REPLACING** `node-cache` with `lru-cache` (or at minimum enforcing `maxKeys` on `node-cache` immediately).

#### 3. `pino` (Structured JSON Logging — Server)
- **Problem solved:** Emits JSON logs (`level`, `time`, `reqId`, `latencyMs`, `status`, `err`) that Google Cloud Run / Cloud Logging parses natively into severity and searchable fields.
- **Why existing implementation is insufficient:** `server/index.ts:36` and `server/gemini.ts:109` use unstructured `console.log` / `console.error`, which can leak stack/SDK details and lack request correlation or latency tracking.
- **Alternatives:** `winston` (heavier, slower), `morgan` (HTTP access log only, not structured JSON).
- **Maintenance & compatibility:** Actively maintained, standard Node.js high-performance logger.
- **Bundle/runtime impact:** Server-only, minimal memory/CPU overhead.
- **Verdict:** **WORTH ADDING** for Cloud Run observability.

#### 4. Testing Stack (`vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`, `supertest`, `@playwright/test` — `devDependencies` only)
- **Problem solved:** Enables unit, graph-integrity, React component, Express API contract, and offline E2E browser tests where currently 0% coverage exists.
- **Why existing implementation is insufficient:** Zero automated verification exists.
- **Alternatives:** Jest (slower with Vite ESM/TS), Cypress (heavier than Playwright for PWA offline & mobile emulation).
- **Bundle/runtime impact:** Zero production bundle or container impact (`devDependencies`).
- **Verdict:** **WORTH ADDING**.

#### 5. Linting & Formatting (`eslint`, `@eslint/js`, `typescript-eslint`, `prettier` — `devDependencies` only)
- **Problem solved:** Enforces consistent code standards, hook dependency rules (`eslint-plugin-react-hooks`), and prevents dead exports/variables.
- **Verdict:** **WORTH ADDING** (`devDependencies` only).

---

### 2.2 Categories Evaluated and Explicitly NOT Recommended (Avoid Bloat)

| Category | Evaluated Libraries | Decision | Why NOT Recommended for MetroMap |
|---|---|---|---|
| **Frontend Server-State / HTTP** | TanStack Query, Axios | **DO NOT ADD** | Only 1 API endpoint (`POST /api/navigate`) with a simple 5s `AbortController` + offline fallback. Native `fetch` wrapped in a small `api/navigationClient.ts` module is cleaner and avoids 13+ KB of unnecessary abstraction. |
| **Frontend Routing** | React Router, TanStack Router | **DO NOT ADD** | Single-screen mobile wayfinding flow with modal/view toggles. Multi-page URL routing adds complexity without user value right now (revisit only if MetroMap adds multi-station directory pages). |
| **Global State Management** | Redux Toolkit, Zustand | **DO NOT ADD** | Extracting 2–3 focused React custom hooks (`useNavigation`, `useStationSettings`) + optional Context solves `App.tsx` bloat cleanly with zero extra libraries. |
| **Client Error Boundaries** | `react-error-boundary` | **OPTIONAL / DIY** | A 20-line React class `ErrorBoundary` component around `App` and `IsometricStation3D` provides identical protection with zero dependency bloat. |
| **Graph / Pathfinding** | `graphlib`, `ngraph.path`, `pathfinding` | **DO NOT ADD** | A station indoor graph has ~30–100 nodes. A clean, well-tested 50-line TypeScript **Dijkstra** function tailored to MetroMap's `liftFirst` / accessibility edge constraints is faster, 100% transparent, strongly typed, and zero-dependency. |
| **AI Provider Abstraction** | LangChain, Vercel AI SDK | **DO NOT ADD** | MetroMap calls a single model (`gemini-2.5-flash`) for multimodal JSON extraction. `@google/genai` with `responseSchema` behind a tiny `VisionLocalizer` TypeScript interface avoids massive SDK churn and bundle weight. |
| **Offline Storage** | `idb` / Dexie (IndexedDB) | **DO NOT ADD** | `stations.json` is 53 KB and SVGs (~1.13 MB total) are already precached by Workbox Cache Storage. `localStorage` handles the ~1–2 KB persisted route state cleanly. |
| **3D Rendering** | `three` / `@react-three/fiber` | **DO NOT ADD NOW** | `three` adds ~600+ KB minified JS and WebGL context complexity underground. Keep the custom 2D-canvas renderer for now, split into modular files and throttled to render on-demand instead of idle 60fps. Re-evaluate Three.js only if multi-station photorealistic 3D becomes a goal. |
| **API Docs** | `swagger-ui-express` | **DO NOT ADD** | Overkill for 2 internal BFF endpoints; generate/document OpenAPI or typed Zod contracts in `docs/` instead. |

---

## 3. Dependency Security Findings (`npm audit`)

Verified output from `npm audit` and `npm audit --omit=dev`:
- **5 total vulnerabilities (1 High, 4 Moderate):**
  - `vite <=6.4.3` (**High**, direct `devDependency`, GHSA-67mh-4wv8-2f99 via `esbuild <=0.24.2` dev-server CORS bypass).
  - `esbuild <=0.24.2` (**Moderate**, transitive via `vite`).
  - `workbox-build >=7.4.0` (**Moderate**, transitive via `vite-plugin-pwa`).
  - `glob <=14.0.5` (**Moderate**, transitive via `workbox-build`).
  - `minimatch 7.0.0 - 11.0.7` (**Moderate**, transitive via `glob`).
- **Critical Observation:** All 5 appeared in `npm audit --omit=dev` **only because `vite-plugin-pwa` is declared in `client/package.json` `dependencies` instead of `devDependencies`**. Moving build-time packages out of `dependencies` immediately removes all 5 from the production dependency tree.
