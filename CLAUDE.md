# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm run dev` — run the HTTPS server from TypeScript source with `node --watch` (no build step)
- `npm run build` — compile `src/` to `dist/` with `tsc` (also the only type check; there is no linter)
- `npm start` — build first (via the `prestart` script), then run the compiled `dist/index.js`
- `npm test` — run all tests (`node --test src/*.test.ts`)
- Single test: `node --test --test-name-pattern="returns 404" src/weather.test.ts`

Requires Node.js >= 22.18. Node runs `.ts` files directly through native type stripping, so there is no ts-node or bundler.

## TypeScript constraints from native type stripping

- Relative imports must use the `.ts` extension (`import { app } from './app.ts'`). `tsc` rewrites them to `.js` in `dist/` (`rewriteRelativeImportExtensions`).
- `erasableSyntaxOnly` is on, so enums, namespaces, and constructor parameter properties are not allowed. Use plain fields, as `WeatherError` does.
- Use `import type` for type-only imports.

## Configuration

Configuration uses the `config` package and loads `config/<NODE_ENV>.json`, which defaults to `development.json`. There is no `default.json`, so `config/development.json` must exist for both `npm run dev` and `npm test`. Copy it from `config/development.example.json`; Git ignores it. Keys:
- `weather.apiKey` — FreeOpenAPI key, sent as the `X-Api-Key` header
- `port`
- `tls.keyFile` and `tls.certFile` — can be overridden with the `TLS_KEY_FILE` and `TLS_CERT_FILE` env vars (see `config/custom-environment-variables.json`). A self-signed dev cert lives in `etc/cert/`; Git ignores the private key.

Config is validated with Zod in two parts (`src/schemas/configSchema.ts`):
- `appConfigSchema` covers what request handling needs (`weather`). `src/config.ts` parses it when first imported and exports the result as `appConfig`. App code and tests read config from `appConfig`, not `config.get`.
- `serverConfigSchema` covers `port` and `tls`. Only `src/index.ts` parses it, so importing `app` (as the tests do) does not require TLS settings.

An invalid config, such as an empty `weather.apiKey` or a non-numeric `port`, throws at startup.

`etc/api.http` has sample requests for a REST client.

## Architecture

An Express 5 app that proxies the FreeOpenAPI weather API (`https://freeopenapi.dev/api/v1/weather`).

- `src/app.ts` builds the Express app, with no server attached, plus a JSON 404 fallback. `src/index.ts` is the only place that reads TLS config and starts the HTTPS server. Tests import `app` and mount it on a plain HTTP server on a random port.
- Request flow: `weatherRouter` (`GET /weather` only) → `validateQuery(weatherRequestSchema)` → `weatherController.getWeather` → `services/geocode.getCoordinates` → `services/forecast.getForecast`.
- Query validation is per-route middleware: `validateQuery(schema)` (`src/middleware/validateQuery.ts`) checks `request.query` against a Zod schema from `src/schemas/`. On failure it responds with a 400 of the form `{ error: 'Invalid request', details: <field errors> }`. On success it stores the parsed result in `response.locals.query`, which controllers read through a typed `Response<unknown, { query: ... }>` (`request.query` is read-only in Express 5). `validateQuery` is generic over the schema, so `tsc` rejects a router line whose schema output doesn't match the controller's `locals` type. New routes should attach their schema the same way in the router.
- `services/weatherApi.ts` is the single provider client. It adds the API key and a 10s timeout, and it turns every failure into a `WeatherError(message, status)`. The controller maps `WeatherError.status` straight to the HTTP response: 404 when no geocode result matches the country, and 502 for provider errors.
- Geocoding returns several candidate cities. `getCoordinates` picks the first whose `country` or `countryCode` matches the requested country, case-insensitively.

## Testing

Tests use `node:test` with `node:assert/strict`. They replace `globalThis.fetch` to stub the provider, branching on the URL path (`/geocode` vs `/forecast`), and call the local server through the saved `originalFetch`. No real network calls are made, but `config/development.json` still has to exist with a non-empty `weather.apiKey`, because the app reads it through `appConfig`.
