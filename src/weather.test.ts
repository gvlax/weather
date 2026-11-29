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

test('forwards the encoded city and the days value to the provider', async () => {
  let forecastDays: string | null = null;
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/geocode')) {
      assert.equal(url.searchParams.get('city'), 'New York');
      return Response.json({ results: [
        { name: 'New York', country: 'United States', countryCode: 'US', latitude: 40.71, longitude: -74 },
      ] });
    }
    forecastDays = url.searchParams.get('days');
    return Response.json({ daily: [] });
  };

  const response = await originalFetch(`${baseUrl}/weather?country=US&city=New%20York&days=3`);
  assert.equal(response.status, 200);
  assert.equal(forecastDays, '3');
});

test('rejects invalid queries without calling the provider', async () => {
  globalThis.fetch = async () => { throw new Error('Unexpected provider request'); };
  const valid = 'country=GB&city=London';
  const cases: [string, string][] = [
    ['/weather?city=London', 'country'],
    ['/weather?country=GB', 'city'],
    ['/weather?country=GB&city=%20', 'city'],
    // Express also routes these to /weather, so they must be validated too.
    ['/Weather?city=London', 'country'],
    ['/weather/?city=London', 'country'],
    ...['abc', '0', '00', '-1', '1.5', '2x', '0x10', '1e1', '%203', '', '1&days=2']
      .map((days): [string, string] => [`/weather?${valid}&days=${days}`, 'days']),
  ];
  for (const [url, field] of cases) {
    const response = await originalFetch(`${baseUrl}${url}`);
    assert.equal(response.status, 400, url);
    const body = await response.json();
    assert.equal(body.error, 'Invalid request', url);
    assert.ok(body.details[field], `${url} should report ${field}`);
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

test('GET /forecast renders a dashboard with four IMGW map layers centred on the place', async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return Response.json({ results: [
      { name: 'Paszków', country: 'Poland', countryCode: 'PL', latitude: 50.361176, longitude: 16.527367 },
    ] });
  };

  const response = await originalFetch(`${baseUrl}/forecast?country=PL&city=${encodeURIComponent('Paszków')}`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') ?? '', /^text\/html/);
  const html = await response.text();
  assert.equal(calls, 1, 'only the geocode call is needed');
  assert.ok(html.includes('data-lat="50.361176" data-lon="16.527367" data-zoom="7" data-model="gfs0d25"'));
  assert.ok(html.includes('data-tiles="https://tilesources-a.imgw.pl/tileserver.php?/index.json?/"'));
  const layers: [string, string][] = [
    ['Opady deszczu', 'ra-0-sfc'], ['Temperatura', 't-2-agl'],
    ['Prędkość wiatru', 'spd-10-agl'], ['Zachmurzenie', 'tcc-0-sfc'],
  ];
  for (const [title, param] of layers) {
    assert.ok(html.includes(`<section data-param="${param}">`), param);
    assert.ok(html.includes(`<h2>${title}</h2>`), title);
    assert.ok(html.includes(`https://tilesources-b.imgw.pl/legends/${param}.png?1.1`), `${param} legend`);
  }
  assert.equal(html.match(/<section /g)?.length, 4);
  assert.ok(html.includes('<div id="track">') && !html.includes('id="scale"'), 'the scale is built in the browser after the steps load');
  assert.equal(html.match(/<iframe/g), null, 'maps are drawn by Leaflet, not iframes');
  assert.match(html, /leaflet@1\.9\.4\/dist\/leaflet\.js" integrity="sha256-/);
});

test('GET /forecast escapes the place name in the page', async () => {
  globalThis.fetch = async () => Response.json({ results: [
    { name: '<script>alert(1)</script>', country: 'Poland', countryCode: 'PL', latitude: 1, longitude: 2 },
  ] });
  const html = await (await originalFetch(`${baseUrl}/forecast?country=PL&city=x`)).text();
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('&#60;script&#62;'));
});

test('GET /forecast rejects invalid queries and maps provider errors like /weather', async () => {
  globalThis.fetch = async () => { throw new Error('Unexpected provider request'); };
  for (const [url, field] of [['/forecast?city=London', 'country'], ['/forecast?country=GB', 'city']]) {
    const response = await originalFetch(`${baseUrl}${url}`);
    assert.equal(response.status, 400, url);
    assert.ok((await response.json()).details[field], url);
  }

  globalThis.fetch = async () => Response.json({ results: [
    { name: 'London', country: 'Canada', countryCode: 'CA', latitude: 42.98, longitude: -81.23 },
  ] });
  assert.equal((await originalFetch(`${baseUrl}/forecast?country=GB&city=London`)).status, 404);

  globalThis.fetch = async () => new Response(null, { status: 503 });
  assert.equal((await originalFetch(`${baseUrl}/forecast?country=GB&city=London`)).status, 502);
});


test('GET /forecast refuses non-numeric coordinates from the provider', async () => {
  globalThis.fetch = async () => Response.json({ results: [
    { name: 'X', country: 'Poland', countryCode: 'PL', latitude: '1"></script><script>alert(1)', longitude: 2 },
  ] });
  const response = await originalFetch(`${baseUrl}/forecast?country=PL&city=X`);
  assert.equal(response.status, 502);
  assert.match(response.headers.get('content-type') ?? '', /^application\/json/);
  assert.deepEqual(await response.json(), { error: 'Weather provider returned invalid coordinates' });
});
