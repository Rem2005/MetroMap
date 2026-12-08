# MetroMap — Physical Navigation Accuracy Audit (P2.5)

**Audit Date:** 2026-12-08  
**Audited Baseline:** Commit `fe8852b` (post-P2)  
**Post-Remediation Update:** 2026-12-08 (resolved in `1a2a294` & `12c617f` — Schema v2 zones/accessibility, verified `L1`/`G`/`B1`/`B2` coordinates & labels, shared 2D/3D coordinate layer; items requiring physical survey remain explicitly preserved as unverified)  
**Scope:** Forensic comparison of `shared/src/data/district-court.json`, `client/public/maps/district-court-*.svg`, `client/public/index-legend.svg`, and `client/src/data/stationModels3d.ts` to evaluate real-world physical usability vs. mathematical graph validity.

---

## 1. Executive Summary

While MetroMap's graph is **mathematically valid** (`0` errors in `validateStationGraph`, all 360 routes connected), forensic inspection of the 5 Figma-exported SVG floor maps (`district-court-{l2,l1,g,b1,b2}.svg`) and 3D scene (`stationModels3d.ts`) reveals that the current graph **does not yet model a physically accurate metro interchange**:

1. **Fare-gate bypasses:** `G`, `L1`, and `B1` all contain AFC fare-gate turnstiles in the SVG artwork, yet the graph has no `paid` / `unpaid` zone boundaries—routing street entrants directly onto `L2`/`B2` platforms without passing fare gates.
2. **Visual-to-graph coordinate discrepancies:** Most notably on `L1`, `lift-l1` (`[885, 160]`) sits directly on a `#A13D6C` shop/counter block while the drawn lift symbols are at `[870, 21]` and `[908, 310]`, and `ticket-l1` (`[1230, 160]`) sits on east `#A13D6C` blocks while the actual `#EDEDED` turnstile array sits on the west side (`x ≈ 184`).
3. **Overlapping & mislabeled landmarks:** On `B2`, `gate-b2-main` and `lift-b2-left` share `[200, 200]` (`60 px` off the drawn west lift bank at `x ≈ 260`); on `B1`, concourse landmark `platform-b1-purple` is labeled `"Purple Line Platform"` even though Purple Line platforms are on `B2`.
4. **Distorted 3D-to-2D projection:** All 5 SVGs use different cropped `viewBox` dimensions (`1218×329` on `L2` vs. `1241×795` on `G`), yet `svgToWorldXZ()` stretches every floor uniformly onto a `20 × 12.6` 3D slab—distorting proportions and preventing vertical shafts from aligning across floors.
5. **Unverified physical constraints:** Escalator operating directions (`bidirectional: true` everywhere) and paid/unpaid lift placement cannot be confirmed from repository assets alone and require physical survey or MahaMetro CAD plans.

---

## 2. Physical Station Validation (Graph vs. SVGs vs. 3D Model)

### 2.1 Level-by-Level Forensic Comparison

| Floor | SVG `viewBox` | Verified Drawn SVG Features (`district-court-*.svg`) | Graph & 3D Discrepancies Found |
|---|---|---|---|
| **L2** (Aqua Platforms) | `1218 × 329` | Top lift (`#A9A9A9`, `x=629..691, y=15..43`, center `[660, 29]`); bottom lift (`x=630..692, y=285..313`, center `[661, 299]`). Side platforms separated by central tracks. | **Mostly consistent:** `lift-l2-top [660, 20]` and `lift-l2-bottom [660, 310]` align closely; L2 correctly models north (Ramwadi) and south (Vanaz) platforms as disconnected via `L2` (must transfer via `L1`). However, `stationModels3d.ts:355-356` draws east stairs (`x=4.2..6.5`) that are not modeled in the graph. |
| **L1** (Upper Concourse) | `1303 × 334` | Drawn lifts (`#A9A9A9`) at **`[870, 21]`** (`x=839..901, y=7..35`) and **`[908, 310]`** (`x=877..939, y=296..324`). West green door (`#79AE53`, `x=0..11, y=199..320`). West AFC turnstiles (`#EDEDED`, `x ≈ 184, y=89..241`). `#A13D6C` magenta blocks at `[872, 144]` and east `[1109..1245, 75..254]`. Escalator banks (`#ECECEC`) at `x=592..789`. | **Critical mismatches:** (1) `lift-l1 [885, 160]` and `lift-l1-lower [885, 270]` do **not** point to the drawn lifts—`[885, 160]` lands on a `#A13D6C` block! (2) `ticket-l1 [1230, 160]` is labeled `"Fare Gates"` on the east `#A13D6C` blocks, whereas the actual `#EDEDED` fare-gate turnstiles sit at `x ≈ 184` separating `gate-l1` from the concourse. |
| **G** (Street Level) | `1241 × 795` | Green doors (`#79AE53`/`#75B746`) at north-east (`x=979..1240, y=192..207`), west (`x=29..38, y=462..671`), and south-east (`x=1077..1208, y=751..766`). Enquiry rect (`#B1B1B1`, `x=493, y=467`). `#A9A9A9` lifts at **`[656, 327]`**, **`[655, 740]`**, NW angled (`[111..144, 83..102]`), and rotated west lift (`matrix(0 -1 -1 0 299 506)`). Two `#EDEDED` AFC turnstile banks at **west (`x=250..288, y=399..447`)** and **east (`x=954..992, y=408..428`)**, plus south `#A13D6C` blocks (`y=703..737`). | **Zone & landmark gaps:** (1) `gate-g-main`, `gate-g-left`, `gate-g-exit`, `ticket-g-enquiry`, and `lift-g` match drawn positions. (2) Two drawn central lifts (`[656, 327]` and `[655, 740]`) and the NW angled lift are missing from the graph. (3) Graph edges bypass the east/west `#EDEDED` turnstile banks completely (`gate-g-main -> g-spine-east -> g-spine-mid -> escalator-g-down`), permitting unpaid access to platforms. (4) `ticket-g-fare [500, 720]` sits on south `#A13D6C` blocks (`y=703..737`) rather than the east/west `#EDEDED` turnstile arrays. |
| **B1** (Lower Concourse) | `1355 × 685` | West escalator banks (`#ECECEC`, `x=61..301, y=85..263`); center-east banks (`x=533..773, y=30..208`). Fare gates (`#EDEDED`) at `x=939..977, y=129..189` and `x=982..1020, y=313+`. Rotated lift (`x ≈ 950..997, y ≈ 250..268`) + angled lift (`[883, 304]`). Green exit door (`#79AE53`) at `[830..907, 559..619]`. | **Mislabeling & offset:** (1) `platform-b1-purple [400, 120]` is categorized `'station'` (`"Purple Line Platform"`) even though `B1` has no train tracks/platforms. (2) West escalator banks end at `x=301`, ~`100 px` west of `platform-b1-purple [400, 120]`. (3) Graph ignores the `#EDEDED` fare-gate barrier between the central concourse and `gate-b1-exit [860, 555]`. |
| **B2** (Purple Island Platform) | `1291 × 414` | 17 green PSDs (`#6CB540`) along north (`y=77`) & south (`y=310`) track edges. West & east escalator banks (`#ECECEC`, `x=396..636` and `x=666..906`, `y=138..189`). West lift bank (`x ≈ 246..274, y ≈ 128..267`, center `~[260, 200]`) and east lift bank (`x ≈ 1014..1042, y ≈ 128..267`, center `~[1029, 200]`). | **Overlap & mislabeling:** (1) `gate-b2-main` and `lift-b2-left` share identical coordinates **`[200, 200]`** (`60 px` west of the drawn lift bank at `x ≈ 260`). (2) `gate-b2-main` and `gate-b2-concourse` (`[1050, 200]`) use `category: "gate"`, despite `B2` being a fully paid island platform with no street or fare gates. |

---

## 3. Paid / Unpaid Zone Modelling Audit

### 3.1 Physical Reality Observed in SVGs
- **`L2` and `B2` (Platform Levels):** Contain **zero** `#EDEDED` fare-gate elements—100% **paid** zone.
- **`G`, `L1`, and `B1` (Concourse / Street Levels):** Contain `#EDEDED` AFC turnstile arrays separating street entry/exit doors (`#79AE53`/`#75B746`) and ticket enquiry counters (`#B1B1B1`) from the paid escalators/lifts leading to platforms.

### 3.2 Invalid Routes Permitted by Current Graph
Because nodes lack a `zone` attribute and edges lack a `fare-gate` boundary type:
- **Unpaid-to-paid bypass:** `gate-g-main` (`G` street entrance) → `swargate` (`B2` platform) routes along `g-spine-east -> g-spine-mid -> escalator-g-down -> B1 -> B2` without traversing any AFC gate.
- **Side-gate bypass:** `gate-g-left` (`G` west entrance) → `lift-g` → `L2`/`B2` bypasses ticketing entirely.
- **L1 west-gate bypass:** `gate-l1` (`L1` west door) → `l1-spine-west` → `escalator-l1-left` → `L2` bypasses the `x ≈ 184` `#EDEDED` turnstiles.
- **B1 exit bypass:** `B2` → `escalator-b1-up` → `b1-south-corner` → `gate-b1-exit` bypasses the `x ≈ 982` `#EDEDED` exit turnstiles.

### 3.3 Recommended Extensible Solution (Zero Algorithmic Bloat)
Do **not** replace Dijkstra with a stateful ticket-machine planner. Instead, model zones **topologically in the graph**:
1. Add `zone: 'unpaid' | 'paid'` to every `GraphNode` and `StationLandmark`.
2. Split AFC gate crossings into an `unpaid`-side node and a `paid`-side node connected by an edge with `mode: 'fare-gate'` (with `accessible: boolean` distinguishing wide PRM swing gates from narrow turnstiles).
3. Enforce in `GraphValidator` that **only** `mode: 'fare-gate'` edges may connect `unpaid ↔ paid`, and that `walk`, `stairs`, `escalator`, and `lift` edges must keep `fromNode.zone === toNode.zone`.
4. Update `stepFormatter.ts` so traversing a `fare-gate` edge emits a plain-language instruction (*"Scan your metro ticket or QR code at the fare gates"*).
5. **Result:** Paid-to-paid interchanges (`L2 ↔ B2`) stay purely inside `paid` corridors; street-to-platform routes are forced through a ticketed AFC boundary; platform-to-exit routes pass an exit gate naturally.

---

## 4. Accessibility Verification

### 4.1 What Is Enforced Today
- `buildAdjacency(edges, liftFirst)` (`shared/src/navigation/graphRouter.ts:99-118`) strictly excludes `mode === 'stairs'` and `mode === 'escalator'` when `liftFirst === true`.
- `validateStationGraph` verifies all 360 `(landmark × destination × liftFirst)` pairs succeed without stairs/escalator edges.

### 4.2 Accessibility Gaps Identified
1. **Unverified lift paid/unpaid access:** If `lift-g` sits inside the paid zone behind `x=250..288` turnstiles, a wheelchair user starting at `gate-g-main` must first pass through a **wheelchair-accessible wide fare gate (`accessible: true`)** before reaching `lift-g`—currently unmodeled.
2. **All 64 edges are `bidirectional: true`:** Real station escalators are predominantly **one-way** (`up` or `down`); modeling all escalators as bidirectional can route users **against** escalator travel direction in `standard` mode! (`buildAdjacency` already honors `bidirectional: false`, so the graph data simply needs directional accuracy once verified on site.)
3. **No `accessible: boolean` edge attribute:** Standard narrow turnstiles (`mode: 'fare-gate', accessible: false`) vs. wide accessible gates (`accessible: true`), or stepped short passages (`mode: 'walk', accessible: false`), cannot be distinguished under `liftFirst` / `accessibleOnly` mode.
4. **No live or simulated outage handling:** Real interchange lifts occasionally undergo maintenance; `computeGraphRoute` should accept an optional `disabledNodeIds?: Set<string>` / `disabledModes?: Set<EdgeMode>` option so inaccessible/broken lifts return `UnreachableRouteError` explicitly (never silently falling back to stairs!).

---

## 5. Physical Coordinate Consistency (2D SVG vs. 3D World)

### 5.1 Current Coordinate Distortion (Verified)
- `shared/src/data/district-court.json` stores node `(x, y)` in each SVG's local `viewBox` pixels.
- `client/src/data/stationModels3d.ts:116-136` duplicates `SVG_VIEWBOX_BY_LEVEL` and maps all 5 differently sized SVGs onto an identical `20 × 12.6` 3D slab:
  - `L2` (`1218×329`, aspect `3.70:1`) → compressed vertically/stretched onto `1.59:1` (`xScale = 0.0164`, `zScale = 0.0383`, **2.33× aspect distortion**!).
  - `L1` (`1303×334`, aspect `3.90:1`) → **2.46× aspect distortion**!
  - `G` (`1241×795`, aspect `1.56:1`) → `1.02×` (nearly undistorted).
  - `B2` (`1291×414`, aspect `3.12:1`) → **1.96× aspect distortion**!
- Additionally, `stationModels3d.ts:800-868` duplicates floor-transition coordinates in `getFloorTransition3D()` instead of reading them from the graph's vertical edges.

### 5.2 Recommended Unified Coordinate Transformation Layer
1. Keep SVG pixel coordinates `[x, y]` for 2D rendering, **and** attach per-floor calibration metadata on `FloorSpec`:
   - `viewBox: [width, height]`
   - `worldBounds: { widthMeters: number; depthMeters: number; offsetXMeters?: number; offsetZMeters?: number; elevationMeters: number }` (preserving true aspect ratios per floor rather than forcing `20 × 12.6` on narrow `3.9:1` elevated/platform decks!).
2. Introduce pure transform helpers in `shared/src/coordinates/transform.ts`:
   - `svgToStationMeters(x, y, floorSpec) -> { x, y: elevationMeters, z }`
   - `stationMetersToWorld3D(...)`
3. Derive 3D floor-transition segments (`from`, `to`) directly from the graph's vertical `GraphEdge` endpoints rather than maintaining a second hardcoded coordinate switch table in `stationModels3d.ts:800-868`.

---

## 6. Verification Confidence Matrix (Repo Evidence vs. Field Survey Required)

| Aspect | Verifiable from Repository Assets? | Requires Authoritative Plans / On-Site Inspection? |
|---|---|---|
| SVG `viewBox` bounds & drawn icon pixel positions | **Yes** (verified directly in SVGs) | No |
| Discrepancy between graph pins (`lift-l1`, `ticket-l1`, `lift-b2-left`) and drawn SVG symbols | **Yes** (verified directly in SVGs) | Yes — confirm which (symbol vs. pin) reflects real physical location |
| Presence of AFC fare gates on `G`, `L1`, `B1` vs. none on `L2`, `B2` | **Yes** (`#EDEDED` elements verified) | Yes — confirm exact paid/unpaid perimeter around `lift-g`, `lift-l1`, `escalator-g-low` |
| Whether `lift-g`, `lift-l1`, `lift-l2` represent one shared elevator shaft or separate elevator banks | **No** (SVGs show misaligned positions) | **Yes** — requires MahaMetro CAD plans / physical inspection |
| Escalator travel directions (`up` vs. `down` vs. reversible) & adjacent stair availability | **No** (SVGs lack directional arrows on step banks) | **Yes** — requires physical inspection |
| Platform 1 vs. Platform 2 train directions & left/right boarding orientation | **Partially** (text in `stations.json` / 3D model) | **Yes** — verify against live station signage |
