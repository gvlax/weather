// shortcut: fixed zoom for every place, see issue #2; revisit if a zoom parameter is ever needed.
const ZOOM = 7;

// IMGW map layers shown on the dashboard, in display order.
const layers = [
  { title: 'Opady deszczu', param: 'ra-0-sfc' },
  { title: 'Temperatura', param: 't-2-agl' },
  { title: 'Prędkość wiatru', param: 'spd-10-agl' },
  { title: 'Zachmurzenie', param: 'tcc-0-sfc' },
];

type Place = { name: string; country: string; latitude: number; longitude: number };

const escapeHtml = (value: string | number): string =>
  String(value).replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

const imgwUrl = (param: string, { latitude, longitude }: Place): string =>
  `https://meteo.imgw.pl/dyn/#group=nwp&param=${param}&model=gfs0d25&loc=${latitude},${longitude},${ZOOM}`;

export function renderDashboard(place: Place): string {
  const title = `${place.name}, ${place.country}`;
  const frames = layers.map(({ title: layerTitle, param }) => `
    <section>
      <h2>${escapeHtml(layerTitle)}</h2>
      <iframe title="${escapeHtml(layerTitle)}" src="${escapeHtml(imgwUrl(param, place))}" loading="lazy"></iframe>
    </section>`).join('');

  return `<!doctype html>
<html lang="pl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    body { margin: 0; font-family: sans-serif; }
    h1 { margin: 0.5rem 1rem; }
    main { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; padding: 0 0.5rem 0.5rem; }
    section { display: flex; flex-direction: column; }
    h2 { margin: 0.25rem 0; font-size: 1.1rem; }
    iframe { border: 1px solid #ccc; min-height: 450px; height: 60vh; width: 100%; }
    @media (max-width: 800px) { main { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <main>${frames}
  </main>
</body>
</html>
`;
}
