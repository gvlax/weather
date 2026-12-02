# Build the dashboard as a React app bundled with Vite

The `/forecast` **Dashboard** moves from a server-built HTML template with an inline script to a React single-page app, built with Vite and served as static files by Express. Leaflet is used directly in effects, not through `react-leaflet`.

## Why

The inline script is untyped, unlinted and untested, and holds state in closures and the DOM. Planned features (#8–#11) add shared state and more map logic. React gives typed components, testable helpers and a standard test stack, and it is cheap to adopt now while the page is small.

## Consequences

- The project gains a client build step (Vite output goes to `dist/client`, since Vite empties its output directory and `tsc` already writes to `dist`), a client `tsconfig.json` and new scripts.
- The server stops generating HTML: it serves a static shell and a JSON endpoint (`GET /forecast/data`). Page status codes no longer carry errors from geocoding.
- Leaflet is used directly because `react-leaflet`'s `TileLayer` swaps `url` on one layer and cannot do the hidden-until-loaded layer swap that fixes the flicker in #7.
- Reversing this later means rewriting the components, which is why the decision is recorded.

Alternatives considered: typed vanilla module (cheapest now, costs more with #8–#11), Preact (near-drop-in fallback if bundle size matters), Svelte and Solid (no gain here). Details in `docs/react-migration.md`.
