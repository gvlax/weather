import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { app } from './app.ts';
import { appConfig } from './config.ts';

const originalFetch = globalThis.fetch;
const server = createServer(app);
let baseUrl: string;

before(async () => {
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing server port');
  baseUrl = `http://localhost:${address.port}`;
});

after(async () => {
  globalThis.fetch = originalFetch;
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test('selects the requested country and sends the API key on both service calls', async () => {
  const calls: URL[] = [];
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    calls.push(url);
    assert.equal(new Headers(init?.headers).get('X-Api-Key'), appConfig.weather.apiKey);
    if (url.pathname.endsWith('/geocode')) {
      return Response.json({ results: [
        { name: 'London', country: 'United Kingdom', countryCode: 'GB', latitude: 51.5, longitude: -0.1 },
        { name: 'London', country: 'Canada', countryCode: 'CA', latitude: 42.98, longitude: -81.23 },
      ] });
    }
    return Response.json({ latitude: 42.98, longitude: -81.23, daily: [{ date: '2026-11-08' }] });
  };

  const response = await originalFetch(`${baseUrl}/weather?country=CA&city=London`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.location, { city: 'London', country: 'Canada' });
  assert.equal(body.forecast.daily.length, 1);
  assert.equal(calls[0].searchParams.get('city'), 'London');
  assert.equal(calls[1].searchParams.get('lat'), '42.98');
  assert.equal(calls[1].searchParams.get('lon'), '-81.23');
  assert.equal(calls[1].searchParams.get('days'), '1');
});

test('encodes city names when forwarding query values to geocoding', async () => {
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/geocode')) {
      assert.equal(url.searchParams.get('city'), 'New York');
      return Response.json({ results: [
        { name: 'New York', country: 'United States', countryCode: 'US', latitude: 40.71, longitude: -74 },
      ] });
    }
    return Response.json({ daily: [] });
  };

  const response = await originalFetch(`${baseUrl}/weather?country=US&city=New%20York`);
  assert.equal(response.status, 200);
});

test('rejects missing inputs without calling the provider', async () => {
  globalThis.fetch = async () => { throw new Error('Unexpected provider request'); };
  for (const [query, field] of [['city=London', 'country'], ['country=GB', 'city'], ['country=GB&city=%20', 'city']]) {
    const response = await originalFetch(`${baseUrl}/weather?${query}`);
    assert.equal(response.status, 400, query);
    const body = await response.json();
    assert.equal(body.error, 'Invalid request');
    assert.ok(body.details[field], `${query} should report ${field}`);
  }
});

test('rejects invalid days without calling the provider', async () => {
  globalThis.fetch = async () => { throw new Error('Unexpected provider request'); };
  for (const days of ['abc', '0', '00', '-1', '1.5', '2x', '0x10', '1e1', ' 3', '', 'days=1&days=2']) {
    const query = days.startsWith('days=') ? days : `days=${encodeURIComponent(days)}`;
    const response = await originalFetch(`${baseUrl}/weather?country=GB&city=London&${query}`);
    assert.equal(response.status, 400, `days=${days}`);
    const body = await response.json();
    assert.equal(body.error, 'Invalid request');
    assert.ok(body.details.days, `days=${days}`);
  }
});

test('forwards a valid days value to the forecast', async () => {
  let forecastDays: string | null = null;
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/geocode')) {
      return Response.json({ results: [
        { name: 'London', country: 'United Kingdom', countryCode: 'GB', latitude: 51.5, longitude: -0.1 },
      ] });
    }
    forecastDays = url.searchParams.get('days');
    return Response.json({ daily: [] });
  };

  const response = await originalFetch(`${baseUrl}/weather?country=GB&city=London&days=3`);
  assert.equal(response.status, 200);
  assert.equal(forecastDays, '3');
});

test('validates the query on every URL that Express routes to /weather', async () => {
  globalThis.fetch = async () => { throw new Error('Unexpected provider request'); };
  for (const path of ['/Weather', '/weather/']) {
    const response = await originalFetch(`${baseUrl}${path}?city=London`);
    assert.equal(response.status, 400, path);
  }
});

test('only GET /weather is routed', async () => {
  const missingRoute = await originalFetch(`${baseUrl}/other`);
  const wrongMethod = await originalFetch(`${baseUrl}/weather`, { method: 'POST' });
  assert.equal(missingRoute.status, 404);
  assert.equal(wrongMethod.status, 404);
  assert.deepEqual(await wrongMethod.json(), { error: 'Not found' });
});

test('returns 404 for a city in a different country', async () => {
  globalThis.fetch = async () => Response.json({ results: [
    { name: 'London', country: 'Canada', countryCode: 'CA', latitude: 42.98, longitude: -81.23 },
  ] });
  const response = await originalFetch(`${baseUrl}/weather?country=GB&city=London`);
  assert.equal(response.status, 404);
});

test('returns 502 when the provider rejects a request', async () => {
  globalThis.fetch = async () => new Response(null, { status: 503 });
  const response = await originalFetch(`${baseUrl}/weather?country=GB&city=London`);
  assert.equal(response.status, 502);
});