# MetroMap — Multi-Station Architecture Readiness Assessment (P2.5)

**Assessment Date:** 2026-12-08  
**Baseline Commit:** `fe8852b`  
**Post-Remediation Update:** 2026-12-08 — **All 9 multi-station coupling points resolved in commit `12c617f`** (`STATION_REGISTRY`, `stationId` API & Gemini scoping, shared `coordinates/transform.ts`, `useNavigation` reset & persistence, 2D-only fallback, Workbox `/maps/*.svg` runtime caching, verified with synthetic second station tests).

---

## 1. Verdict: Can MetroMap Support a Second Station Without Code Changes?

**No.** While the core Dijkstra algorithm (`shared/src/navigation/graphRouter.ts`) and validator (`graphValidator.ts`) are already **data-driven and station-agnostic** (accepting any `StationGraph`), **9 surrounding integration points across `shared/`, `server/`, and `client/` remain hardcoded to `district-court`**:

| # | Coupling Point (Verified Evidence) | Current Behavior | Required Refactor for Multi-Station |
|---|---|---|---|
| 1 | `shared/src/types/navigation.ts:3,7` | `StationId = 'district-court'` and `DestinationId = 'swargate' \| 'pcmc' \| ...` are closed unions. | Widen to `string` (validated dynamically against station registry at runtime). |
| 2 | `shared/src/index.ts:11-16` | `getStationGraph(stationId)` ignores `stationId` and always returns `districtCourtGraph`. | Export a `STATION_REGISTRY: Record<string, StationGraph>` and `listStations()`, returning `400`/`NotFound` on unknown `stationId`. |
| 3 | `server/validation/navigateRequest.ts:6-10` | `VALID_DESTINATIONS` & `VALID_LANDMARKS` are static sets built once from `districtCourtGraph`; request body lacks `stationId`. | Add optional `stationId` (default `'district-court'` for backward compatibility) to `NavigateRequest`, then validate `destination` and `landmarkId` against `getStationGraph(stationId)`. |
| 4 | `server/navigationService.ts:94-105` | Calls `resolveAiLocalization(..., districtCourtGraph, ...)` and `computeGraphRoute(districtCourtGraph, ...)`; cache key omits `stationId`. | Resolve `graph = getStationGraph(input.stationId)` and prefix `cacheKey` with `stationId`. |
| 5 | `server/ai/geminiLocalizer.ts:15-26` | `SYSTEM_PROMPT` & `LOCALIZATION_SCHEMA` hardcode District Court's 36 landmarks and `enum: ['district-court']`. | Build schema enum / prompt catalog from `STATION_REGISTRY` (or scope to requested `stationId` when user selects a station, allowing multi-station detection when omitted). |
| 6 | `client/src/utils/offline.ts:22-25,98-133` | Exports static `destinationList`, `landmarkList`, `quickPickOptions`; `labelFor`, `levelsFor`, `localNavigate`, `mapStepsFor` ignore `station` and read `districtCourtGraph`. | Parameterize all selectors & helpers by `stationId`: `getDestinations(stationId)`, `getLandmarks(stationId)`, `levelsFor(stationId)`, `localNavigate(stationId, ...)`. |
| 7 | `client/src/hooks/useNavigation.ts:23-39` | `setStation` changes `station`, but never resets `destination`, `landmarkId`, `pickFloor`, `route`, or `selectedLevel` to the newly selected station's defaults; `PersistedNavigationState` lacks `stationId`. | Add `selectStation(nextStationId)` resetting dependent state cleanly and persist `stationId` in `localStorage`. |
| 8 | `client/src/data/stationModels3d.ts:3,1396-1420` | `STATION_MODELS_3D` only contains `'district-court'`; `getStationScene3D` & `getFloorTransition3D` ignore `_station` parameter. | Key scenes by `stationId`, derive floor transitions from graph vertical edges, and gracefully hide/disable the `3D Isometric` toggle when a station lacks 3D geometry (`scene3d` optional). |
| 9 | `client/vite.config.ts:26` & `MapViewer.tsx:48` | Workbox precaches `**/*.svg` upfront for all stations (fine for 1–3 stations; grows unboundedly at 10+ stations). | Keep Workbox precaching for core stations up to ~5 stations; switch to runtime `CacheFirst` (with per-station SVG manifest) once station count exceeds ~5. |

---

## 2. Target Multi-Station Onboarding Contract

Once the 9 refactors above are implemented, onboarding any new station requires **zero changes to routing, API, AI, or UI components**—only supplying validated data and SVG assets:

### Onboarding Checklist
1. **Create Graph Data:** `shared/src/data/stations/<station-id>.json` conforming to `STATION_DATA_SPECIFICATION.md` (`schemaVersion: 2`, `station`, `floors`, `destinations`, `landmarks`, `nodes` with `zone`, `edges` with `accessible` & `bidirectional`).
2. **Add SVG Floor Plans:** `client/public/maps/<station-id>-<level>.svg` (matching `floors[].svgAsset` and `viewBox`, zero `<script>`/event handlers).
3. **Register Station:** Add `<station-id>.json` import to `STATION_REGISTRY` in `shared/src/index.ts`.
4. **Optional 3D Config:** Populate `scene3d` (or omit to offer 2D-only wayfinding cleanly).
5. **Run CI Gate:** `npm test` automatically discovers every station in `STATION_REGISTRY` and runs `validateStationGraph()` + SVG `viewBox` + security scans + full reachability tests (`landmarks × destinations × {standard, liftFirst}`).

---

## 3. Hypothetical Onboarding Example: Swargate (`swargate`)

> **Important Disclaimer:** No authoritative Swargate station architectural drawings or physical layouts exist in this repository (`swargate-g.svg` was removed in commit `11ca1ee`). Below is strictly a **structural onboarding template** showing how Swargate would plug into the contract once real CAD/station plans and field surveys are obtained—**without fabricating Swargate's real floor layout or coordinates**.

### 3.1 File Layout to Add
```text
shared/src/data/stations/swargate.json          # Schema v2 graph (metadata, floors, nodes, edges, landmarks, destinations)
client/public/maps/swargate-<level>.svg         # Verified floor-plan SVGs matching FloorSpec.viewBox
```

### 3.2 Template Skeleton (`shared/src/data/stations/swargate.json`)
```json
{
  "schemaVersion": 2,
  "station": {
    "id": "swargate",
    "lines": ["purple"],
    "label": {
      "en": "Swargate",
      "mr": "स्वारगेट",
      "hi": "स्वारगेट"
    },
    "defaultEntryLandmarkId": "<verified-entry-gate-id>"
  },
  "floors": [
    {
      "level": "<verified-level-code>",
      "rank": 1,
      "svgAsset": "/maps/swargate-<level>.svg",
      "viewBox": [0, 0],
      "worldBounds": { "widthMeters": 0, "depthMeters": 0, "elevationMeters": 0 },
      "plainName": {
        "en": "<verified plain-language floor name>",
        "mr": "<Marathi translation>",
        "hi": "<Hindi translation>"
      }
    }
  ],
  "destinations": [
    {
      "id": "swargate-pcmc",
      "station": "swargate",
      "goalNodeIds": ["<verified-paid-platform-node-id>"],
      "expectedZone": "paid",
      "label": { "en": "Towards PCMC", "mr": "पीसीएमसीकडे", "hi": "पीसीएमसी की ओर" },
      "arrivalInstruction": { "en": "<verified platform side>", "mr": "...", "hi": "..." },
      "routeIdPrefix": "sg-pcmc",
      "warning": null,
      "feederTip": null
    },
    {
      "id": "swargate-gates",
      "station": "swargate",
      "goalNodeIds": ["<verified-unpaid-exit-gate-id>"],
      "expectedZone": "unpaid",
      "label": { "en": "Entry / Exit Gates", "mr": "प्रवेश / बाहेर पडण्याचे गेट", "hi": "प्रवेश / निकासी गेट" },
      "arrivalInstruction": { "en": "<verified exit instruction>", "mr": "...", "hi": "..." },
      "routeIdPrefix": "sg-gates",
      "warning": null,
      "feederTip": null
    }
  ],
  "landmarks": [],
  "nodes": [],
  "edges": []
}
```

### 3.3 Automated Checks Triggered Automatically
Once registered in `STATION_REGISTRY`:
- `validateStationGraph` verifies all `<verified-*>` IDs, SVG `viewBox` dimensions, `unpaid ↔ paid` `fare-gate` boundaries, adjacent floor ranks, directional escalators, and `liftFirst` accessibility reachability from every Swargate landmark to every Swargate destination.
- `GeminiVisionLocalizer` automatically includes Swargate's landmarks when localizing inside `swargate`.
- `MapViewer` hides or disables the `3D Isometric` switch if `scene3d` is not yet authored for `swargate`, keeping 2D + offline + AI wayfinding 100% functional on day one.

---

## 4. Implementation Status

All three remediation phases recommended at P2.5 have now been executed and verified in tests:
1. **Phase A (Data & Validator Correctness — `1a2a294`):** Upgraded `StationGraph` to Schema v2 (`zone`, `accessible`, explicit `bidirectional`, `operationalStatus`, `worldBounds`), added expanded `graphValidator.ts` checks, and corrected District Court's verified SVG geometry and fare-gate boundaries.
2. **Phase B (Unified Coordinate Transform — `12c617f`):** Extracted `svgToWorldXZ`, `svgToWorld3D`, and `getGraphFloorTransition` into `shared/src/coordinates/transform.ts`, removing duplicated SVG viewBoxes and hardcoded vertical transition switches from `stationModels3d.ts`.
3. **Phase C (Multi-Station Decoupling — `12c617f`):** Implemented `STATION_REGISTRY`, `stationId`-parameterized server validation/AI/routing and client selectors/persistence, `/maps/*.svg` runtime SVG caching, and graceful 2D-only rendering when a station omits 3D geometry.
