# MetroMap — P3 Product Validation & Experience Refinement Audit

**Audit Date:** 2026-12-09  
**Audited Baseline:** Commit `dff9683` (`format:check`, `lint`, `typecheck`, `51` Vitest tests, production `build`, `5/5` Playwright E2E, `npm audit --omit=dev` clean)  
**Method:** End-to-end user-journey code review + live headless Chromium walkthrough (`Pixel 7` `412×915` mobile and `1280×800` desktop against `node server/dist/index.js`).

---

## 1. Executive Verdict

While MetroMap's graph engine, API validation, and offline fallbacks are technically sound, evaluating it as an **unfamiliar commuter inside District Court station** reveals several genuine UX and clarity friction points that automated pass/fail tests did not catch:

1. **Active Route Stale State on Destination Change (High):** Changing **Where to go** while a route is already visible updates the `<select>` value only; the map, Route Summary (`To: Swargate`), and numbered steps remain frozen on the previous destination until `"Show Way!"` or a landmark button is pressed again.
2. **Step Text Grammar Defect (Medium):** `formatFloorTransitionStep()` (`shared/src/navigation/graphRouter.ts:86-92`) emits a lowercase letter immediately after a period when `isStart === true` (observed verbatim in Chromium: `"...on the street-level floor. follow the green path..."`).
3. **Sub-40 px Touch Targets on Mobile (High):** Live Pixel 7 DOM measurements recorded `< 40 px` heights on key interactive controls: floor picker pills (`32 px`), MapViewer view toggle (`24 px`), MapViewer floor tabs (`36 px`), and 2D zoom `−` / `+` / `Reset` controls (`30 px` / `26 px`).
4. **Silent Online AI/Camera Fallback (High):** When online (`/api/navigate` returns `503` without `GEMINI_API_KEY`, `502`, or `429`), `requestRoute()` silently falls back to `localNavigate()` labeled `"Offline route"` without telling the user that their signboard photo or voice transcript could not be analyzed.
5. **Fare-Gate & Floor-Meaning Discoverability (Medium):** `crossedFareGate` is computed in `graphRouter.ts` but omitted from `NavigationResponse` / UI badges; floor codes (`L2`, `L1`, `G`, `B1`, `B2`) appear without human-readable floor meaning (`Aqua Line Platforms`, `Street level`, etc.) or visual indicators showing which floors belong to the active route.
6. **Desktop & Initial-Load Empty State + Minor Form/A11y Polish (Medium):**
   - Desktop (`1280×800`) right column renders an empty placeholder box on first load instead of an interactive station map explorer (`MapViewer` with `hasRoute={false}`).
   - `"Read step aloud"` sits visible and disabled on first load before any route exists; `"Speak"` provides only a hover `title` when SpeechRecognition is unavailable on touch devices.
   - `CameraModal` `<input type="file">` does not clear `event.target.value`, preventing re-selection of the same file after an error, and gives no offline warning if opened without network connectivity.
   - `MapViewer` displays a blank box if an SVG fetch fails offline or after a network hiccup.

---

## 2. Live Walkthrough & Chromium Measurements (Observed)

Executed against `node server/dist/index.js` (`NODE_ENV=production`, `aiConfigured: false`):

| Check | Observed Result | Product Impact |
|---|---|---|
| Initial load (`Pixel 7` & `1280×800`) | `mapVisible: false`, `docOverflow: false` | Zero horizontal overflow, but right desktop pane is nearly blank and map cannot be browsed before picking a landmark. |
| Active route -> change destination dropdown to `Vanaz` | `headingAfterDestChange: "Route to Swargate"` | **Confirmed desync:** `<select>` shows `Vanaz`, screen still shows `Route to Swargate`. |
| First step text (`gate-g-main -> swargate`) | `"...street-level floor. follow the green path..."` | Missing capitalization on `"Follow"`. |
| Mobile touch targets `< 40 px` (`Pixel 7`) | Floor buttons `32 px`, `2D/3D` toggle `24 px`, `−/+` `30 px`, `Reset` `26 px` | Below mobile WCAG / Material 44–48 px ergonomic touch target range. |
| Browser speech APIs in Chromium | `speechSupported: true`, `ttsSupported: true` | Note: real Android WebViews / Firefox may lack `SpeechRecognition`; tested in headless Chromium desktop engine, not physical Android hardware. |

---

## 3. Section-by-Section Audit Findings

### 3.1 End-to-End Flow & Navigation Clarity
- **Where am I / Which floor?** The Route Summary card (`From → To`) states the landmark name, and `MapViewer` shows `Floor map — L2`, but `L1`/`L2`/`B1`/`B2` meanings are buried inside long sentence prose rather than shown alongside the floor selector (`L2 • the Aqua Line platform floor`).
- **Fare gate awareness:** Users currently must spot the phrase inside step 1 or 2 prose; adding a visible `"Fare gate scan"` badge in Route Summary makes ticketing requirements scannable at a glance.
- **Line identity on destinations:** `"Where to go"` lists `Swargate`, `PCMC`, `Vanaz`, `Ramwadi` without indicating Purple vs. Aqua Line until after routing.
- **Active-route floor overview:** In `MapViewer`, commuters cannot tell from the 5 floor tabs (`G`, `L1`, `L2`, `B1`, `B2`) which floors their route visits without clicking `Next Step` repeatedly.

### 3.2 Real-Device & Deployment Verification Matrix

| Area | Verification Status in Environment | Evidence / Gap |
|---|---|---|
| Production Express bundle (`server/dist/index.js`) | **Verified** | Serves `client/dist`, `/api/health`, `/api/navigate` validation/rate limits, cache headers, and Playwright E2E suite. |
| Offline PWA service worker & reload | **Verified (Headless Chromium)** | `vite-plugin-pwa` SW installs (`14` entries + `/maps/*.svg` `CacheFirst`), offline navigation + `localStorage` reload verified in Playwright. |
| Mobile viewport (`Pixel 7`) & desktop (`1280×800`) layout | **Verified (Chromium Emulation)** | Layout alignment, 2-column switch, and bounding boxes verified; real iOS Safari / physical mid-range Android memory & pinch-zoom testing **not available** on host. |
| Camera file compression (`browser-image-compression`) | **Partially Verified** | Modal focus trap, `Escape` key, loading UI verified in RTL/Playwright; live rear-camera capture on Android Chrome **requires physical device testing**. |
| Web Speech API (`Speak` / `Read step aloud`) | **Mocked / API Presence Checked** | `SpeechRecognition` unmount abort & `speechSynthesis.cancel()` verified in Vitest; live microphone permission & Marathi/Hindi TTS pronunciation quality **require physical Android device**. |
| Live Google Gemini API (`gemini-2.5-flash`) | **Not Executed (No Key)** | `GEMINI_API_KEY` not set on host (`aiConfigured: false`); `GeminiVisionLocalizer` request & schema verified via mocks only. |
| Docker build & Cloud Run `SIGTERM` | **Not Executed (No Docker CLI)** | `Dockerfile` statically audited (`USER node`, multi-stage build, `node server/dist/index.js`); live container build/signal test requires Docker runtime. |

---

## 4. Prioritized Refinement Outcomes (`aceda17`)

1. **Milestone A — Core UX & Navigation Clarity Fixes (Implemented & Verified):**
   - Auto-recalculates active routes immediately when changing **Where to go** (`selectDestination` in `client/src/hooks/useNavigation.ts`).
   - Fixed English sentence capitalization after periods in `formatFloorTransitionStep()` (`shared/src/navigation/graphRouter.ts`).
   - Exposed `crossedFareGate` on `NavigationResponse` and displays a scannable **Fare gate scan** badge alongside lift/escalator mode and floor count in `client/src/App.tsx`.
   - Displays localized `aiUnavailableNotice` / `aiTimeoutNotice` (`aiFallbackReason` from `requestRoute` -> banner in `App.tsx`) when an online AI/camera/voice attempt falls back cleanly to local routing.
2. **Milestone B — Touch Targets, Initial Station Map, Camera/Voice/SVG Resilience (Implemented & Verified):**
   - Upgraded touch targets across `App.tsx` (floor pills `min-h-[42px]`), `MapViewer.tsx` (view mode & zoom controls `min-h-[40px]`, floor tabs `min-h-[44px]`), and `VoiceButton.tsx` (`min-h-[44px]`), plus enlarged 3D viewport controls (`min-h-[36px]`) in `IsometricStation3D.tsx`.
   - Enabled `MapViewer` explorer mode (`hasRoute={false}`) before route generation, displays selected floor's `plainName` subtitle, highlights route floors on tabs, and renders an inline alert if an SVG floor map fails to load.
   - Clears `<input type="file">` value after photo selection and shows `cameraOfflineHint` in `CameraModal.tsx` when offline; shows inline `voiceUnsupported` notice in `VoiceButton.tsx` when `SpeechRecognition` is absent.
3. **Milestone C — Regression Tests & Documentation Sync (Implemented & Verified):**
   - Verified in Vitest (`10 files, 53 tests` passing) and Playwright E2E (`5/5` passing against `node server/dist/index.js`).
   - Updated `docs/IMPLEMENTATION_REPORT.md` and `docs/TECHNICAL_DEBT.md`. *(Deferred item: adding Purple/Aqua line labels inside the destination `<option>` text was skipped to keep dropdown labels concise.)*
