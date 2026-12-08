# MetroMap — Station Data Specification & Validation Rules (P2.5)

**Status:** Active Implemented Contract (`shared/src/types/navigation.ts`, `shared/src/navigation/graphValidator.ts`, `shared/src/coordinates/transform.ts`, verified at commit `12c617f`)  
**Target Module:** `shared/src/types/navigation.ts`, `shared/src/data/district-court.json`, `shared/src/navigation/graphValidator.ts`

---

## 1. Purpose

This specification defines the canonical data contract for any Pune Metro station onboarded into MetroMap. It bridges **2D SVG rendering**, **3D isometric visualization**, **paid/unpaid AFC zone compliance**, **wheelchair/lift accessibility**, and **automated CI validation** from a single JSON source of truth per station.

---

## 2. Canonical Station JSON Schema (v2)

### 2.1 Root `StationGraph` Object

```ts
export interface StationGraph {
  schemaVersion: 2;
  station: StationInfo;
  floors: FloorSpec[];
  destinations: StationDestination[];
  landmarks: StationLandmark[];
  nodes: GraphNode[];
  edges: GraphEdge[];
  scene3d?: StationScene3DConfig; // Optional 3D props; 2D + graph work even if omitted
}
```

### 2.2 Station Metadata (`StationInfo`)

```ts
export interface StationInfo {
  id: string;                   // Lowercase slug, e.g., "district-court", "swargate"
  lines: LineColor[];           // e.g., ["purple", "aqua"]
  label: LocalizedText;         // { en, mr, hi }
  defaultEntryLandmarkId: string;
}
```

### 2.3 Floor Definitions & Unified Coordinate Calibration (`FloorSpec`)

Each floor defines both its 2D SVG `viewBox` and its physical 3D calibration so `stationModels3d.ts` never duplicates `SVG_VIEWBOX_BY_LEVEL` or distorts floor aspect ratios:

```ts
export interface FloorSpec {
  level: string;                // "L2" | "L1" | "G" | "B1" | "B2" | custom level code
  rank: number;                 // Vertical stack order (e.g., G=1, L1=2, B1=0, B2=-1)
  svgAsset: string;             // Relative public path, e.g., "/maps/district-court-g.svg"
  viewBox: [number, number];    // Exact SVG [width, height]
  worldBounds: {
    widthMeters: number;        // Physical/scaled 3D slab width
    depthMeters: number;        // Preserves SVG aspect ratio or calibrated real meters
    elevationMeters: number;    // 3D Y height (e.g., -8, -4, 0, 4, 8)
    offsetXMeters?: number;
    offsetZMeters?: number;
  };
  plainName: LocalizedText;     // Jargon-free ("one floor above the street", never "mezzanine")
}
```

### 2.4 Nodes (`GraphNode`) with Paid / Unpaid Zones

```ts
export type FareZone = 'unpaid' | 'paid';

export interface GraphNode {
  id: string;                   // Unique within station
  station: string;              // Must equal station.id
  level: string;                // Must exist in floors[].level
  x: number;                    // 2D SVG X within [0, viewBox[0]]
  y: number;                    // 2D SVG Y within [0, viewBox[1]]
  zone: FareZone;               // Paid vs unpaid AFC boundary enforcement
  kind: 'landmark' | 'corridor' | 'fare-gate-entry' | 'fare-gate-exit';
  shaftId?: string;             // Optional vertical shaft grouping (e.g. "shaft-west-lift")
  label?: LocalizedText;
}
```

### 2.5 Edges (`GraphEdge`) with Accessibility & Directionality

```ts
export type EdgeMode = 'walk' | 'stairs' | 'escalator' | 'lift' | 'fare-gate';

export interface GraphEdge {
  from: string;                 // GraphNode.id
  to: string;                   // GraphNode.id
  mode: EdgeMode;
  cost: number;                 // Positive traversal weight (seconds or normalized distance)
  accessible: boolean;          // False for stairs, escalators, narrow turnstiles, or stepped paths
  bidirectional: boolean;       // Explicit (no implicit default); false for one-way escalators/gates
  operationalStatus?: 'open' | 'closed'; // Allows modeling lift/escalator maintenance
}
```

**Routing Mode Rules:**
- **Standard mode:** Allows all edges with `operationalStatus !== 'closed'`.
- **Lift-First / Wheelchair Accessible mode (`liftFirst: true`):** Allows **only** edges where `accessible === true` and `mode !== 'stairs'` and `mode !== 'escalator'` and `operationalStatus !== 'closed'`.
- **Fare-gate crossing rule:** Only `mode === 'fare-gate'` edges may connect an `'unpaid'` node to a `'paid'` node (or vice versa).

### 2.6 Landmarks (`StationLandmark`)

```ts
export interface StationLandmark {
  id: string;
  nodeId: string;               // Must reference GraphNode on same level & zone
  station: string;
  level: string;
  zone: FareZone;
  category: 'gate' | 'station' | 'ticket' | 'lift' | 'stairs';
  line: 'purple' | 'aqua' | 'pink' | 'neutral';
  pin: [number, number];        // Must match GraphNode [x, y]
  label: LocalizedText;
  plainLanguageLocation: LocalizedText;
}
```

### 2.7 Destinations (`StationDestination`)

```ts
export interface StationDestination {
  id: string;                   // e.g., "swargate", "dc-gates"
  station: string;
  goalNodeIds: string[];        // All goal nodes must exist and share destination's expected zone
  expectedZone: FareZone;       // "paid" for boarding platforms, "unpaid" for street exits
  label: LocalizedText;
  arrivalInstruction: LocalizedText;
  routeIdPrefix: string;
  warning: LocalizedText | null;
  feederTip: LocalizedText | null;
}
```

### 2.8 SVG Assets & Optional 3D Configuration

- **SVG Assets:** Stored at `/client/public/maps/<station-id>-<level.toLowerCase()}.svg`. No `<script>` or inline event attributes (`onload`, `onclick`, etc.) permitted. `viewBox` must match `FloorSpec.viewBox` exactly.
- **3D Scene (`scene3d`):** Optional structural 3D features (`platforms`, `trains`, `lifts`, `escalators`, `doors`, `fareGates`). Floor slabs and vertical route transitions are **derived automatically** from `floors[]` + vertical `GraphEdge[]` via `svgToStationMeters()`, eliminating hardcoded transition switches.

---

## 3. Expanded Automated Graph Validation Rules (`graphValidator.ts`)

Every station file must pass all of the following deterministic checks in Vitest / CI before merge:

| Rule Code | Check Description | Severity |
|---|---|---|
| `SCHEMA_INVALID` | Station JSON passes Zod `StationGraphSchema` (`en`/`mr`/`hi` non-empty, no jargon words like `"mezzanine"` or `"concourse"` in user strings). | Error |
| `SVG_VIEWBOX_MISMATCH` | Each `FloorSpec.svgAsset` exists on disk, parses cleanly, contains zero script/event attributes, and matches `FloorSpec.viewBox`. | Error |
| `NODE_OUT_OF_BOUNDS` | Every `GraphNode` `(x, y)` lies within `[0..viewBox[0], 0..viewBox[1]]`. | Error |
| `SELF_LOOP_EDGE` | No edge has `edge.from === edge.to`. | Error |
| `DUPLICATE_EDGE` | No two edges share identical `(from, to, mode)` (or overlapping reverse duplicate when `bidirectional: true`). | Error |
| `INVALID_VERTICAL_TRANSITION` | Any edge where `fromNode.level !== toNode.level` must have `mode` in `['lift', 'escalator', 'stairs']` and `Math.abs(fromRank - toRank) === 1`. | Error |
| `WALK_CROSSES_FLOORS` | `walk` and `fare-gate` edges must have `fromNode.level === toNode.level`. | Error |
| `ZONE_BOUNDARY_VIOLATION` | Any edge where `fromNode.zone !== toNode.zone` **must** have `mode === 'fare-gate'`; conversely `mode === 'fare-gate'` must connect `unpaid` ↔ `paid` (or explicit one-way). | Error |
| `ACCESSIBILITY_FLAG_MISMATCH` | `stairs` and `escalator` edges must have `accessible: false`; `lift` edges must have `accessible: true` (unless flagged closed). | Error |
| `DUPLICATE_LANDMARK_PIN` | Two distinct landmarks on the same `level` must not share identical `[x, y]` coordinates (prevents overlapping pins like `gate-b2-main` & `lift-b2-left`). | Warning/Error |
| `LANDMARK_NODE_MISMATCH` | Landmark `level`, `zone`, and `pin` must match its referenced `GraphNode`. | Error |
| `DESTINATION_ZONE_MISMATCH` | Every `goalNodeId` for a destination must have `node.zone === destination.expectedZone`. | Error |
| `DISCONNECTED_NODE` | Every node in `nodes[]` must be reachable from at least one street entry landmark in `standard` mode. | Error |
| `UNREACHABLE_DESTINATION` | Every `(landmark × destination × {standard, liftFirst})` pair must produce a valid path with `steps.length === mapSteps.length`, zero floor skips, and zero `accessible: false` edges in `liftFirst` mode. | Error |
| `SHAFT_ALIGNMENT_DRIFT` | If two nodes share a `shaftId`, their physical meter coordinates `(xMeters, zMeters)` across adjacent floors must be within configurable tolerance (e.g., `<= 2.0 m`). | Warning |
