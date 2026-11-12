# Weather server

Requires Node.js 22.18 or newer. Install dependencies with `npm install`.
Configuration lives in `config/development.json` (ignored by Git). A new clone
can copy `config/development.example.json` to `config/development.json` and set
`weather.apiKey` to a FreeOpenAPI key. The server uses the TLS key and certificate
paths in `tls.keyFile` and `tls.certFile`; override them with `TLS_KEY_FILE` and
`TLS_CERT_FILE`. A local self-signed certificate and key are provided under
`etc/cert`. The private key is ignored by Git. Run `npm run dev` to start the
HTTPS server; `port` defaults to 3000 in the example.

`GET /weather?country=GB&city=London` resolves the city within the requested
country (full name or two-letter country code), then returns the location and a
one-day forecast as JSON. Missing parameters return 400, unmatched locations
return 404, and provider failures return 502.

Run `npm start` to start the server directly from TypeScript, or `npm test` for
tests. `npm run build` type-checks and compiles the source to `dist/`.