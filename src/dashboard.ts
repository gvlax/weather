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

  // Read-only scale under the slider: one mark per step (evenly spaced like the slider's own positions), Europe/Warsaw time.
  // Steps sit on UTC multiples of 3 h, so in the 3-hourly part no step is at local 06/12/18: the hour label goes on the first step at or after
  // that hour (less than one step spacing later). A day label goes on the first step of each local day and wins over an hour label.
  function buildScale(common) {
    var parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
    var dayFormat = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', weekday: 'short', day: '2-digit', month: '2-digit' });
    var info = common.map(function (t) {
      var date = new Date(Date.UTC(+t.slice(0, 4), +t.slice(4, 6) - 1, +t.slice(6, 8), +t.slice(9, 11)));
      var p = {};
      parts.formatToParts(date).forEach(function (x) { p[x.type] = x.value; });
      return { date: date, day: p.year + p.month + p.day, hour: +p.hour };
    });
    var scale = document.createElement('div');
    scale.id = 'scale';
    scale.setAttribute('aria-hidden', 'true');
    var labels = [];
    info.forEach(function (step, i) {
      var prev = info[i - 1];
      var left = (info.length > 1 ? i / (info.length - 1) * 100 : 0) + '%';
      var text = null;
      var kind = 'day';
      if (!prev || prev.day !== step.day) {
        text = dayFormat.format(step.date);
      } else {
        var gap = (step.date - prev.date) / 36e5;
        [6, 12, 18].forEach(function (h) {
          if (step.hour >= h && prev.hour < h && step.hour - h < gap) { text = (h < 10 ? '0' : '') + h; kind = 'hour'; }
        });
      }
      var tick = document.createElement('span');
      tick.className = text ? 'tick major' : 'tick';
      tick.style.left = left;
      scale.appendChild(tick);
      if (text) {
        var item = document.createElement('span');
        item.className = 'mark ' + kind + (i === 0 ? ' first' : '') + (i === info.length - 1 ? ' last' : '');
        item.style.left = left;
        item.textContent = text;
        scale.appendChild(item);
        labels.push(item);
      }
    });
    document.getElementById('track').appendChild(scale);

    // Hide labels that would touch an already kept one: day labels first, then hour labels. Hour labels with display none have no width and are skipped.
    function thin() {
      var kept = [];
      labels.forEach(function (item) { item.style.visibility = ''; });
      ['day', 'hour'].forEach(function (kind) {
        labels.forEach(function (item) {
          if (!item.classList.contains(kind) || !item.offsetWidth) return;
          var r = item.getBoundingClientRect();
          var free = kept.every(function (k) { return r.right + 4 <= k.left || r.left >= k.right + 4; });
          if (free) kept.push({ left: r.left, right: r.right }); else item.style.visibility = 'hidden';
        });
      });
    }
    thin();
    window.addEventListener('resize', thin);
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
    buildScale(common);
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
    #track { flex: 1; min-width: 0; }
    /* Explicit 16px thumb: the scale below assumes thumb centres at 8px + value/max * (width - 16px). */
    #slider { -webkit-appearance: none; appearance: none; display: block; width: 100%; height: 16px; margin: 0; background: transparent; }
    #slider::-webkit-slider-runnable-track { height: 4px; border-radius: 2px; background: #bbb; }
    #slider::-moz-range-track { height: 4px; border-radius: 2px; background: #bbb; }
    #slider::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; box-sizing: border-box; width: 16px; height: 16px; margin-top: -6px; border: 0; border-radius: 50%; background: #1a73e8; }
    #slider::-moz-range-thumb { box-sizing: border-box; width: 16px; height: 16px; border: 0; border-radius: 50%; background: #1a73e8; }
    #slider:disabled::-webkit-slider-thumb { background: #888; }
    #slider:disabled::-moz-range-thumb { background: #888; }
    #scale { position: relative; height: 1.5rem; margin: 2px 8px 0; pointer-events: none; user-select: none; }
    #scale .tick { position: absolute; top: 0; width: 1px; height: 3px; background: #999; transform: translateX(-50%); }
    #scale .major { height: 6px; background: #333; }
    #scale .mark { position: absolute; top: 7px; transform: translateX(-50%); white-space: nowrap; font-size: 0.7rem; line-height: 1; color: #333; }
    #scale .day { font-weight: bold; }
    /* End labels hang inwards, so they never run under the play button or the time label. */
    #scale .first { transform: none; }
    #scale .last { transform: translateX(-100%); }
    #bar button { font-size: 1.1rem; min-width: 2.5rem; }
    #label { min-width: 11rem; text-align: right; }
    #status { margin: 0.25rem 1rem; color: #b00020; }
    main { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; padding: 0.5rem; }
    section { position: relative; }
    h2 { position: absolute; z-index: 1000; margin: 0.4rem; padding: 0.1rem 0.5rem; background: #fffc; font-size: 1rem; border-radius: 4px; }
    .map { height: 46vh; min-height: 360px; }
    .legend { position: absolute; z-index: 1000; left: 0.5rem; bottom: 1.8rem; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 4px; background: #fffc; border-radius: 4px; font-size: 0.8rem; pointer-events: none; }
    .legend img { max-height: 300px; width: auto; }
    @media (max-width: 800px) { main { grid-template-columns: 1fr; } #scale .hour { display: none; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <div id="bar">
    <button id="play" type="button" disabled aria-label="Odtwarzaj">▶</button>
    <div id="track">
      <input id="slider" type="range" min="0" max="0" value="0" disabled aria-label="Termin prognozy">
    </div>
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
