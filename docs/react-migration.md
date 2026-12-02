# Migrating the /forecast Dashboard to React

Analysis for issue #13. Decision: **React + Vite, with Leaflet used directly in effects**. See `docs/adr/0001-react-frontend.md`. Nothing in `src/` changes in this issue; the work is split into follow-up issues (last section).

Terms follow `GLOSSARY.md` (**Place**, **Layer**, **Frame**, **Dashboard**). New: **Step** (one forecast time offered by IMGW) and **Time bar** (play button, slider, scale and time label).

## 1. Components

```
Dashboard                  owns steps, index, playing, status; fetches the Place and the Step list
├── TimeBar                play button, slider, time label
│   └── TimeScale          ticks and thinned labels (aria-hidden)
├── StatusMessage          role="status", error text
└── FrameGrid
    └── Frame ×4           one per Layer config: title, LayerMap, Legend
        ├── LayerMap       Leaflet map: OSM base, marker, IMGW overlay for the current Step
        └── Legend         IMGW legend image and unit
```

| Component | Props | Owns |
| --- | --- | --- |
| `Dashboard` | `place` (from the data endpoint) | shared state below |
| `TimeBar` | `steps`, `index`, `playing`, `onIndex`, `onTogglePlay` | nothing (controlled) |
| `TimeScale` | `steps` | measured label widths (layout effect) |
| `FrameGrid` | `layers`, `place`, `step` | nothing |
| `LayerMap` | `layer`, `center`, `zoom`, `step` | the Leaflet map and its tile-layer buffer (ref) |
| `Legend`, `StatusMessage` | plain values | nothing |

`LayerMap` is reused four times from a `layers` config (today's array in `dashboard.ts`: title, `param`, unit).

Pure helpers shared and unit-tested (no DOM, so plain Vitest):

- `parseSteps(xml)` and `commonSteps(perLayerSteps)`: today's `TileMap` title parsing and intersection.
- `initialIndex(steps, now)`: first Step at or after the current hour, else the last.
- `formatStep(step)`: Warsaw time label.
- `buildScaleMarks(steps)`: ticks, day and hour labels, first/last flags.
- `thinLabels` needs `getBoundingClientRect`, so it stays in `TimeScale` as a layout effect plus a resize listener. Its overlap rule can be a pure function over rectangles.

## 2. State

| State | Where | How |
| --- | --- | --- |
| `steps` (+ loading/error) | `Dashboard` | `useEffect` fetch on mount, cleanup aborts |
| `index` | `Dashboard` | `useState`; slider `onChange` and the timer set it |
| `playing` | `Dashboard` | `useState`; one `useEffect` runs `setInterval` (800 ms) while true |
| labels, scale marks, current `step` | derived | `useMemo` from `steps`/`index` |
| per-map tile-layer buffer | `LayerMap` | `useRef`, imperative; **not** React state |

Shared state is passed down as props. Four consumers and one level of nesting do not justify context or an external store. Revisit when #9 or #11 adds distant consumers (section 8).

The #7 flicker fix survives because the tile-layer buffer is deliberately kept out of React's render cycle: a `useTileSwap(map, layer, step)` effect runs the current `setTime` logic unchanged (new layer with `visibility: hidden`, `once('load')` reveals it and removes older layers in one tick, still-loading layers are dropped on fast slider moves, `fadeAnimation: false`). The effect's cleanup must remove pending layers on unmount, which the current script never needs to do.

## 3. Leaflet integration

Checked against the `react-leaflet` docs and npm:

- `MapContainer` props are immutable after the first render except `children`.
- `TileLayer` has mutable `url`, `opacity`, `zIndex`; changing `url` updates a single layer. That gives no hidden-until-loaded double buffer, which #7 needs, so it would reintroduce the flicker.
- `react-leaflet` 5.0.0 requires React 19 and Leaflet `^1.9` (peer dependencies), so it would work with Leaflet 1.9.4 and React 19.

**Choice: Leaflet directly in effects**, with `leaflet` and `@types/leaflet`. It is about 20 lines of lifecycle (create map in a mount effect, `map.remove()` on cleanup, tile swap hook). A binding would add a dependency and still need a custom layer for the swap. `react-leaflet` stays an option for #8 (popups) if it proves convenient; mixing is possible because it exposes the map through a hook.

React 19 StrictMode runs effects twice in development, so the mount effect must be idempotent: cleanup has to call `map.remove()`.

## 4. Framework comparison

| Option | Leaflet binding | Bundle (approx.) | Tooling | Testing | Migration effort | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| Do nothing: typed vanilla module | direct | smallest | needs a bundler or `tsc` for the client anyway | Vitest + jsdom, manual DOM | none, but #8-#11 mean more hand-written DOM and state sync | cheapest now, costly later |
| **React 19** | direct, or `react-leaflet` 5 | largest of these (~50 kB gzip runtime) | Vite plugin, mature | RTL, Vitest, Playwright | medium | **recommended**: ecosystem, familiarity |
| Preact | via `preact/compat` | ~4 kB | same Vite plugin | RTL works | low from React | cheap fallback; same code shape |
| Svelte | direct | small | Vite plugin | good | rewrite in a new syntax | no gain over React here |
| Solid | direct | small | Vite plugin | fine | new reactivity model | no gain over React here |

Bundle sizes are rough orders of magnitude, not measured; measure in follow-up #1. Leaflet itself is about the same in every option.

## 5. Build and delivery

**Vite** is a build tool and dev server, not a framework. It compiles TSX/TypeScript for the browser and serves hot-reload in development; `@vitejs/plugin-react` adds React support.

- **Output:** the client lives in `client/` with its own `tsconfig.json` (DOM lib, `jsx: react-jsx`; the server one stays `types: ["node"]`). `vite build` writes to `dist/client/`. **Gotcha, verified in the Vite docs:** `build.outDir` defaults to `dist` and Vite empties it before each build; `tsc` already writes the server to `dist/`, so set `build.outDir: 'dist/client'`.
- **Serving:** Express serves `dist/client` with `express.static`. The static assets are public; the existing TLS server in `src/index.ts` is unchanged.
- **Development:** `npm run dev` starts the server (`node --watch`) and Vite's dev server together; Vite's `server.proxy` forwards `/forecast/data` (and `/weather`) to the Express port. The page is opened on the Vite port in development, on Express in production.
- **`GET /forecast?country=&city=` keeps working.** It serves the static shell (`index.html`), and the app reads `country` and `city` from `location.search`. The shell no longer needs the Place, so no server-side templating or `escapeHtml` remains (this supersedes the template-string choice from #4).
- **New JSON endpoint** `GET /forecast/data?country=&city=` returns `{ name, country, latitude, longitude }`. It reuses `validateQuery(forecastRequestSchema)`, `getCoordinates` and `sendError`, so errors keep the #5 JSON contract (`{ error }` with 400/404/502). The coordinate-validation (`coordinate()` in `dashboard.ts`) moves there; the client still treats the numbers as untrusted input only to the extent TypeScript types them.
- **Error display on the shell:** a failed data request renders the error message in `StatusMessage`. The 400/404/502 statuses are no longer visible as the status of the page response itself; this is a behaviour change to accept explicitly (alternative: the route validates and geocodes first, then serves the shell, keeping the page status; costs one extra geocode call unless cached).
- **Leaflet:** bundled from npm instead of the CDN with SRI hashes. This drops the SRI maintenance and one third-party script load. The Leaflet CSS is imported in the entry module.

## 6. Testing

| Level | Tool | Covers |
| --- | --- | --- |
| Pure helpers | Vitest | step parsing, intersection, initial index, Warsaw formatting, scale marks, overlap rule |
| Components | Vitest + React Testing Library | `TimeBar` (play toggles label and `aria-label`, slider is keyboard operable), `StatusMessage`, `Dashboard` with a mocked `fetch` |
| Server | `node --test` (existing) | `/forecast/data`: validation, error mapping, invalid coordinates; shell is served at `/forecast` |
| Real browser | Playwright (Chromium first, Firefox later) | **#7:** step the slider and sample overlay visibility every animation frame; assert at least one overlay layer is visible in every frame. **#12:** compare the scale mark's x with the slider thumb centre at the first, middle and last Step, at two viewport widths |

The Playwright checks must run with IMGW tiles mocked (`page.route`) so they are deterministic and do not hit IMGW. They run locally and in CI on demand (they need browsers installed); unit tests stay in the default `npm test`.

## 7. Non-functional

- **Bundle and load time:** budget to be set after the first build; React plus Leaflet should stay well under 300 kB gzipped. Code-split later only if #9 adds a charting library.
- **Accessibility:** keep today's behaviour: scale `aria-hidden`, slider with `aria-label`, play button with a state-dependent `aria-label`, map containers with `role="img"` and a label, `role="status"` for errors. Add keyboard checks to the component tests.
- **Browsers:** only Chromium has been tested so far. The `::-webkit-slider-*` and `::-moz-range-*` rules assume the 16 px thumb in both engines; the Playwright #12 check should run in Firefox too.
- **IMGW terms:** private use only, and the tile and time-list (`tms.xml`) endpoints are undocumented. The browser fetches them directly today and that stays. If `tms.xml` ever blocks cross-origin requests, a server-side proxy is the fix; the `shortcut:` comment about this moves with the constants.
- **Node and tooling:** Vite 8 is current; check its Node requirement against `engines` (`>=22.18.0`) when scaffolding.

## 8. Upcoming features against the design

| Issue | Fits as | Rework risk |
| --- | --- | --- |
| #8 value popup on click | click handler inside `LayerMap`; a `ValuePopup` rendered through a Leaflet popup or a React portal; reads the current `step` | low |
| #9 meteogram | sibling of `FrameGrid` under `Dashboard`; reads `place` and `steps`, may highlight the current `index` | low |
| #10 wind animation overlay | a second overlay managed by a hook inside `LayerMap`, enabled by a field on the layer config | low; it must not use the tile-swap hook |
| #11 synced pan and zoom | lift a shared `view` (center, zoom) into `Dashboard`, or a `useMapSync` hook with a shared event target. Must avoid event loops (ignore moves caused by the sync itself) | medium: `LayerMap` needs `view`/`onViewChange`, so keep its map options in one place from the start |

## 9. Migration plan and risks

**Incremental, with the old page kept until parity:**

1. Scaffold `client/` and the build behind a new path (for example `/forecast/app`) while `/forecast` still serves `renderDashboard`.
2. Add `/forecast/data` and its tests.
3. Port helpers with tests, then `LayerMap` + `useTileSwap`, then `TimeBar`/`TimeScale`, then `Dashboard`.
4. Add the Playwright checks for #7 and #12 and run them against both the old and the new page (the old page is the reference).
5. Switch `/forecast` to the shell, delete `renderDashboard`, `clientScript`, `escapeHtml`, update the server tests and `CLAUDE.md`.

**Parity checklist** (each must hold on the new page):

- [ ] four Frames in the Layer order, with titles, legends and units
- [ ] OSM base map, marker on the Place, zoom 7, no zoom control
- [ ] IMGW overlay at opacity 0.75 with attribution; native zoom 6
- [ ] Step list is the intersection over all four Layers; initial Step is the current UTC hour or later
- [ ] slider, play/pause at 800 ms with wraparound, label in Europe/Warsaw
- [ ] scale: one tick per Step, day labels win over hour labels, thinning on resize, first/last labels hang inwards, hour labels hidden below 800 px
- [ ] no flicker or blank overlay while animating or dragging fast (#7)
- [ ] scale marks align with the slider thumb (#12)
- [ ] errors: invalid query, unknown Place, provider failure, IMGW times unavailable
- [ ] `/forecast?country=&city=` URL works and `lang="pl"` is kept

**Risks:** the #7 flicker regressing through React re-renders or StrictMode double effects (mitigated by the ref-based buffer and the Playwright check); slider/scale misalignment from CSS ported to a different box model; page status codes no longer reflecting errors (section 5); a new build step breaking `npm run dev`/`start` and the CLAUDE.md commands; first-time Vite 8 / React 19 tooling friction.

**Rollback:** until step 5, the old route is untouched. After step 5, revert the switch commit; the old renderer is in git history.

## Follow-up issues (order and rough size)

1. Scaffold Vite + React + TypeScript client, serve `dist/client` from Express, dev proxy, update scripts and `CLAUDE.md` — S
2. `GET /forecast/data` endpoint with validation and the #5 error contract — S
3. Pure helpers (steps, scale marks, formatting, overlap rule) with Vitest — S
4. `LayerMap` with `useTileSwap` (port of the #7 logic) — M
5. `TimeBar`, `TimeScale`, `Dashboard` state and play timer — M
6. Playwright checks for #7 and #12, with mocked tiles — M
7. Switch `/forecast` to the shell, remove `renderDashboard` and old tests, final docs — S

Blocking order: 1 → (2, 3) → 4 → 5; 6 needs 4 and 5; 7 needs all.
