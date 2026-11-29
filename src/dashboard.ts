import { WeatherError } from './services/weatherApi.ts';

// shortcut: tiles and the list of forecast times come from IMGW's undocumented tms.xml and tileserver.php, so they can change without notice; switch to an official IMGW API or agreement (their terms allow private use only).
const IMGW_TILES = 'https://tilesources-a.imgw.pl/tileserver.php?/index.json?/';
const IMGW_TIMES = 'https://tilesources-a.imgw.pl/vector/tms.xml';
const IMGW_LEGENDS = 'https://tilesources-b.imgw.pl/legends/';
const MODEL = 'gfs0d25';
// shortcut: fixed zoom for every place (issue #2), add a query parameter if it is ever needed.
const ZOOM = 7;

// IMGW layers shown on the dashboard, in display order.
const layers = [
  { title: 'Opady deszczu', param: 'ra-0-sfc', unit: 'mm/h' },
  { title: 'Temperatura', param: 't-2-agl', unit: '°C' },
  { title: 'Prędkość wiatru', param: 'spd-10-agl', unit: 'km/h' },
  { title: 'Zachmurzenie', param: 'tcc-0-sfc', unit: '%' },
];

type Place = { name: string; country: string; latitude: number; longitude: number };

const escapeHtml = (value: string | number): string =>
  String(value).replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

// The coordinates come from the provider's JSON and end up in the page, so they must be real numbers.
function coordinate(value: unknown, limit: number): number {
  const number = typeof value === 'number' ? value : Number.NaN;
  if (!Number.isFinite(number) || Math.abs(number) > limit) {
    throw new WeatherError('Weather provider returned invalid coordinates', 502);
  }
  return number;
}

// Client script: no backticks and no dollar-brace sequences, so it stays a plain string inside this template.
const clientScript = `
(function () {
  var grid = document.getElementById('grid');
  var status = document.getElementById('status');
  var slider = document.getElementById('slider');
  var play = document.getElementById('play');
  var label = document.getElementById('label');
  var model = grid.dataset.model;
  var center = [Number(grid.dataset.lat), Number(grid.dataset.lon)];
  var zoom = Number(grid.dataset.zoom);
  var tiles = grid.dataset.tiles;
  var entries = [];

  Array.prototype.forEach.call(grid.querySelectorAll('section'), function (section) {
    var map = L.map(section.querySelector('.map'), { zoomControl: false, fadeAnimation: false }).setView(center, zoom);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    L.marker(center).addTo(map);
    entries.push({ param: section.dataset.param, map: map, layers: [] });
  });

  function fail(message) { status.textContent = message; }

  function formatTime(t) {
    var date = new Date(Date.UTC(+t.slice(0, 4), +t.slice(4, 6) - 1, +t.slice(6, 8), +t.slice(9, 11)));
    return date.toLocaleString('pl-PL', {
      timeZone: 'Europe/Warsaw', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
    });
  }

  // fadeAnimation is off: Leaflet's 200 ms tile fade starts at opacity 0 after 'load', so removing the old layer then made the overlay vanish.
  // Add the next time as a new layer and drop the older ones only once it has loaded, so the map never goes blank.
  function setTime(entry, time) {
    var next = L.tileLayer(tiles + model + '-' + entry.param + '-' + time + '/{z}/{y}/{x}.png', {
      maxNativeZoom: 6,
      opacity: 0.75,
      attribution: 'Dane: <a href="https://meteo.imgw.pl/">IMGW-PIB</a>, model GFS'
    });
    // Drop steps still loading (all but the shown, first layer) so layers never pile up on fast slider moves.
    entry.layers.splice(1).forEach(function (old) { entry.map.removeLayer(old); });
    entry.layers.push(next);
    next.once('load', function () {
      var index = entry.layers.indexOf(next);
      if (index < 0) return;
      next.getContainer().style.visibility = '';
      entry.layers.splice(0, index).forEach(function (old) { entry.map.removeLayer(old); });
    });
    next.addTo(entry.map);
    next.getContainer().style.visibility = 'hidden'; // revealed on load together with the old layer's removal, so the two are never visible at once
  }

  fetch(grid.dataset.times).then(function (response) {
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response.text();
  }).then(function (text) {
    var doc = new DOMParser().parseFromString(text, 'text/xml');
    var titles = Array.prototype.map.call(doc.getElementsByTagName('TileMap'), function (node) {
      return node.getAttribute('title') || '';
    });
    var common = null;
    entries.forEach(function (entry) {
      var prefix = model + '-' + entry.param + '-';
      var times = titles.filter(function (t) { return t.indexOf(prefix) === 0; })
        .map(function (t) { return t.slice(prefix.length); });
      common = common === null ? times : common.filter(function (t) { return times.indexOf(t) >= 0; });
    });
    if (!common || !common.length) { fail('IMGW nie zwróciło terminów prognozy.'); return; }
    common.sort();

    var now = new Date().toISOString().replace(/[-:]/g, '').slice(0, 11) + '0000Z';
    var current = common.findIndex(function (t) { return t >= now; });
    if (current < 0) current = common.length - 1;

    function show(index) {
      current = index;
      slider.value = index;
      label.textContent = formatTime(common[index]);
      entries.forEach(function (entry) { setTime(entry, common[index]); });
    }

    slider.max = common.length - 1;
    slider.disabled = false;
    play.disabled = false;
    slider.addEventListener('input', function () { show(Number(slider.value)); });

    var timer = null;
    play.addEventListener('click', function () {
      if (timer) {
        clearInterval(timer);
        timer = null;
        play.textContent = '\\u25B6';
        play.setAttribute('aria-label', 'Odtwarzaj');
      } else {
        play.textContent = '\\u23F8';
        play.setAttribute('aria-label', 'Zatrzymaj');
        timer = setInterval(function () { show((current + 1) % common.length); }, 800);
      }
    });
    show(current);
  }).catch(function () {
    fail('Nie udało się pobrać terminów prognozy z IMGW. Spróbuj odświeżyć stronę.');
  });
})();
`;

export function renderDashboard(place: Place): string {
  const latitude = coordinate(place.latitude, 90);
  const longitude = coordinate(place.longitude, 180);
  const title = `${place.name}, ${place.country}`;
  const frames = layers.map(({ title: layerTitle, param, unit }) => `
    <section data-param="${escapeHtml(param)}">
      <h2>${escapeHtml(layerTitle)}</h2>
      <div class="map" role="img" aria-label="${escapeHtml(layerTitle)}"></div>
      <div class="legend"><img src="${escapeHtml(`${IMGW_LEGENDS}${param}.png?1.1`)}" alt="Legenda: ${escapeHtml(layerTitle)}"><span>${escapeHtml(unit)}</span></div>
    </section>`).join('');

  return `<!doctype html>
<html lang="pl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="anonymous">
  <style>
    body { margin: 0; font-family: sans-serif; }
    h1 { margin: 0.5rem 1rem; font-size: 1.4rem; }
    #bar { display: flex; gap: 0.75rem; align-items: center; padding: 0.4rem 1rem; background: #eee; }
    #bar input { flex: 1; }
    #bar button { font-size: 1.1rem; min-width: 2.5rem; }
    #label { min-width: 11rem; text-align: right; }
    #status { margin: 0.25rem 1rem; color: #b00020; }
    main { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; padding: 0.5rem; }
    section { position: relative; }
    h2 { position: absolute; z-index: 1000; margin: 0.4rem; padding: 0.1rem 0.5rem; background: #fffc; font-size: 1rem; border-radius: 4px; }
    .map { height: 46vh; min-height: 360px; }
    .legend { position: absolute; z-index: 1000; left: 0.5rem; bottom: 1.8rem; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 4px; background: #fffc; border-radius: 4px; font-size: 0.8rem; pointer-events: none; }
    .legend img { max-height: 300px; width: auto; }
    @media (max-width: 800px) { main { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <div id="bar">
    <button id="play" type="button" disabled aria-label="Odtwarzaj">▶</button>
    <input id="slider" type="range" min="0" max="0" value="0" disabled aria-label="Termin prognozy">
    <strong id="label"></strong>
  </div>
  <p id="status" role="status"></p>
  <main id="grid" data-lat="${latitude}" data-lon="${longitude}" data-zoom="${ZOOM}" data-model="${MODEL}" data-tiles="${escapeHtml(IMGW_TILES)}" data-times="${escapeHtml(IMGW_TIMES)}">${frames}
  </main>
  <script src="https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin="anonymous"></script>
  <script>${clientScript}</script>
</body>
</html>
`;
}
