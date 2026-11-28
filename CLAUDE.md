# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm run build` — compile `src/` to `dist/` with `tsc` (also the only type check; there is no linter)
- Single test: `node --test --test-name-pattern="returns 404" src/weather.test.ts`

## TypeScript constraints from native type stripping

- Relative imports must use the `.ts` extension (`import { app } from './app.ts'`). `tsc` rewrites them to `.js` in `dist/` (`rewriteRelativeImportExtensions`).
- `erasableSyntaxOnly` is on, so enums, namespaces, and constructor parameter properties are not allowed. Use plain fields, as `WeatherError` does.
- Use `import type` for type-only imports.

## Configuration

Configuration uses the `config` package and loads `config/<NODE_ENV>.json`, which defaults to `development.json`. There is no `default.json`, so `config/development.json` must exist for both `npm run dev` and `npm test`. Copy it from `config/development.example.json`; Git ignores it.

Config is validated with Zod in two parts (`src/schemas/configSchema.ts`):
- `appConfigSchema` covers what request handling needs (`weather`). `src/config.ts` parses it when first imported and exports the result as `appConfig`. App code and tests read config from `appConfig`, not `config.get`.
- `serverConfigSchema` covers `port` and `tls`. Only `src/index.ts` parses it, so importing `app` (as the tests do) does not require TLS settings.

An invalid config, such as an empty `weather.apiKey` or a non-numeric `port`, throws at startup.

## Architecture

- `src/app.ts` builds the Express app, with no server attached, plus a JSON 404 fallback. `src/index.ts` is the only place that reads TLS config and starts the HTTPS server. Tests import `app` and mount it on a plain HTTP server on a random port.
- Query validation is per-route middleware: `validateQuery(schema)` (`src/middleware/validateQuery.ts`) checks `request.query` against a Zod schema from `src/schemas/`. On failure it responds with a 400 of the form `{ error: 'Invalid request', details: <field errors> }`. On success it stores the parsed result in `response.locals.query`, which controllers read through a typed `Response<unknown, { query: ... }>` (`request.query` is read-only in Express 5). `validateQuery` is generic over the schema, so `tsc` rejects a router line whose schema output doesn't match the controller's `locals` type. New routes should attach their schema the same way in the router.

## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues for gvlax/weather, using the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-label vocabulary: needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
