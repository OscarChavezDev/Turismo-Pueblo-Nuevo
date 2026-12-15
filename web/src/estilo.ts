import type { ExpressionSpecification, Map as Mapa, SkySpecification, StyleSpecification } from 'maplibre-gl';

const TITULAR = ['Letras del mapa', 'sans-serif'];
const enDistrito: ExpressionSpecification = ['get', 'distrito'];

const geojson = (nombre: string) => ({ type: 'geojson' as const, data: `/datos/${nombre}.geojson` });

/** Grosor que crece con el zoom, en píxeles. */
const ancho = (z10: number, z14: number, z18: number): ExpressionSpecification =>
  ['interpolate', ['exponential', 1.5], ['zoom'], 10, z10, 14, z14, 18, z18];

/** Mapa base: un día claro en la selva. Todo sale de archivos propios, sin servicios externos. */
export const estilo: StyleSpecification = {
  version: 8,
  sources: {
    // MapLibre recomienda fuentes separadas para el relieve 3D y el sombreado.
    relieve: fuenteRelieve(),
    sombras: fuenteRelieve(),
    region: imagen('region', -76.3, -9.42, -75.76, -8.92),
    distrito: imagen('distrito', -76.22, -9.165, -75.88, -9.0),
    limite: geojson('limite'),
    referencias: geojson('referencias'),
    servicios: geojson('servicios'),
    ruta: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    agua: geojson('agua'),
    rios: geojson('rios'),
    vias: geojson('vias'),
    edificios: geojson('edificios'),
    poblados: {
      ...geojson('poblados'),
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · relieve <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Terrain Tiles</a> · suelo <a href="https://esa-worldcover.org" target="_blank" rel="noopener">© ESA WorldCover 2021</a> · contiene datos Copernicus Sentinel 2026',
    },
  },
  sky: {
    'sky-color': '#6cc0f0',
    'horizon-color': '#e4f4fb',
    'fog-color': '#cfe9f3',
    'sky-horizon-blend': 0.7,
    'horizon-fog-blend': 0.7,
    'fog-ground-blend': 0.55,
  },
  layers: [
    { id: 'fondo', type: 'background', paint: { 'background-color': '#cfe3bd' } },
    { id: 'suelo-region', type: 'raster', source: 'region', paint: { 'raster-fade-duration': 0 } },
    { id: 'suelo-distrito', type: 'raster', source: 'distrito', paint: { 'raster-fade-duration': 0 } },
    {
      id: 'sombreado',
      type: 'hillshade',
      source: 'sombras',
      paint: {
        'hillshade-illumination-direction': 310,
        'hillshade-exaggeration': 0.45,
        'hillshade-shadow-color': '#1d4f5c',
        'hillshade-highlight-color': '#fff0b8',
        'hillshade-accent-color': '#4a7f58',
      },
    },
    { id: 'agua', type: 'fill', source: 'agua', paint: { 'fill-color': '#27b3cc' } },
    {
      id: 'agua-baja', type: 'line', source: 'agua', minzoom: 13,
      paint: { 'line-color': '#8fe8d8', 'line-width': ancho(0.5, 4, 46), 'line-offset': ancho(0.25, 2, 23), 'line-blur': ancho(0.5, 3, 40), 'line-opacity': 0.8 },
    },
    { id: 'orilla', type: 'line', source: 'agua', paint: { 'line-color': '#f3fbf4', 'line-width': ancho(0.3, 1.2, 3), 'line-opacity': 0.8 } },
    {
      id: 'rios', type: 'line', source: 'rios',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#27b3cc',
        'line-width': ['interpolate', ['exponential', 1.5], ['zoom'],
          10, ['match', ['get', 'clase'], 'river', 1.2, 0.4],
          16, ['match', ['get', 'clase'], 'river', 8, 3]],
      },
    },
    {
      id: 'exterior', type: 'fill', source: 'limite', filter: ['==', ['get', 'parte'], 'exterior'],
      paint: { 'fill-color': '#f4f1e4', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 11.5, 0.5, 14, 0.12] },
    },
    {
      // Las casas se dibujan en 3D; su huella corrida hacia el lado opuesto al sol hace de sombra.
      id: 'edificios', type: 'fill', source: 'edificios', minzoom: 13.5,
      paint: {
        'fill-color': '#2c4636', 'fill-opacity': 0.34,
        'fill-translate': ['interpolate', ['exponential', 2], ['zoom'], 14, ['literal', [0.5, -0.25]], 18, ['literal', [8, -4]]],
      },
    },
    ...capasDeVias(),
    {
      id: 'limite-halo', type: 'line', source: 'limite', filter: ['==', ['get', 'parte'], 'distrito'],
      paint: { 'line-color': '#ffffff', 'line-width': 7, 'line-blur': 2, 'line-opacity': 0.75 },
    },
    {
      id: 'limite', type: 'line', source: 'limite', filter: ['==', ['get', 'parte'], 'distrito'],
      paint: { 'line-color': '#e8744f', 'line-width': 2 },
    },
    {
      id: 'ruta-borde', type: 'line', source: 'ruta', filter: ['==', ['get', 'tramo'], 'via'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#fffaf0', 'line-width': ancho(8, 11, 18) },
    },
    {
      id: 'ruta', type: 'line', source: 'ruta', filter: ['==', ['get', 'tramo'], 'via'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#d8336f', 'line-width': ancho(4.5, 6.5, 12) },
    },
    {
      id: 'ruta-pie-borde', type: 'line', source: 'ruta', filter: ['==', ['get', 'tramo'], 'pie'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#fffaf0', 'line-width': ancho(5, 8, 12) },
    },
    {
      id: 'ruta-pie', type: 'line', source: 'ruta', filter: ['==', ['get', 'tramo'], 'pie'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#d8336f', 'line-width': ancho(3, 4.5, 7), 'line-dasharray': [0.1, 1.8] },
    },
    {
      id: 'servicios', type: 'symbol', source: 'servicios', minzoom: 15,
      layout: {
        'icon-image': ['concat', 's-', ['get', 'tipo']], 'icon-size': 0.55,
        'text-field': ['get', 'es'], 'text-font': TITULAR, 'text-size': 13,
        'text-anchor': 'top', 'text-offset': [0, 0.9], 'text-optional': true,
      },
      paint: { 'text-color': '#23402f', 'text-halo-color': '#fffaf0', 'text-halo-width': 1.6 },
    },
    {
      id: 'referencias', type: 'symbol', source: 'referencias', minzoom: 13,
      layout: {
        'icon-image': ['get', 'tipo'], 'icon-size': 0.6,
        'text-field': ['get', 'es'], 'text-font': TITULAR, 'text-size': 14,
        'text-anchor': 'top', 'text-offset': [0, 0.9], 'text-optional': true,
      },
      paint: { 'text-color': '#35507a', 'text-halo-color': '#fffaf0', 'text-halo-width': 1.6 },
    },
    {
      id: 'caserios', type: 'symbol', source: 'poblados', minzoom: 12,
      filter: ['all', enDistrito, ['==', ['get', 'clase'], 'hamlet']],
      layout: { 'text-field': ['get', 'nombre'], 'text-font': TITULAR, 'text-size': 14, 'text-padding': 6 },
      paint: { 'text-color': '#3c5745', 'text-halo-color': '#fffaf0', 'text-halo-width': 1.6 },
    },
    {
      id: 'poblados', type: 'symbol', source: 'poblados',
      // Fuera del distrito solo se nombran las ciudades, para no quitar atención a Pueblo Nuevo.
      filter: ['any', ['all', enDistrito, ['==', ['get', 'clase'], 'village']],
        ['in', ['get', 'clase'], ['literal', ['city', 'town']]]],
      layout: {
        'text-field': ['get', 'nombre'],
        'text-font': TITULAR,
        'text-size': ['interpolate', ['linear'], ['zoom'],
          10, ['match', ['get', 'clase'], 'village', 14, 17],
          14, ['match', ['get', 'clase'], 'village', 19, 24]],
        'text-letter-spacing': 0.03,
        'symbol-sort-key': ['match', ['get', 'clase'], 'village', 1, 0],
        'text-padding': 6,
      },
      paint: { 'text-color': '#23402f', 'text-halo-color': '#fffaf0', 'text-halo-width': 2 },
    },
  ],
};

/** Imagen del suelo, con las esquinas en el orden que pide MapLibre. */
function imagen(nombre: string, oeste: number, sur: number, este: number, norte: number) {
  return {
    type: 'image' as const,
    url: `${location.origin}/suelo/${nombre}.webp`,
    coordinates: [[oeste, norte], [este, norte], [este, sur], [oeste, sur]] as
      [[number, number], [number, number], [number, number], [number, number]],
  };
}

function fuenteRelieve() {
  return {
    type: 'raster-dem' as const,
    tiles: [`${location.origin}/relieve/{z}/{x}/{y}.png`],
    encoding: 'terrarium' as const,
    tileSize: 256,
    minzoom: 8,
    maxzoom: 12,
    bounds: [-76.3, -9.42, -75.76, -8.92] as [number, number, number, number],
  };
}

function capasDeVias(): StyleSpecification['layers'] {
  const linea = { 'line-cap': 'round', 'line-join': 'round' } as const;
  const opacidad: ExpressionSpecification = ['case', enDistrito, 1, 0.55];
  const de = (...clases: string[]): ExpressionSpecification => ['in', ['get', 'clase'], ['literal', clases]];
  return [
    {
      id: 'senderos', type: 'line', source: 'vias', filter: de('sendero', 'camino'), minzoom: 12.5, layout: linea,
      paint: { 'line-color': '#b98a5a', 'line-width': ancho(0.3, 1, 4), 'line-dasharray': [2, 2] },
    },
    {
      id: 'calles', type: 'line', source: 'vias', filter: de('calle'), minzoom: 12, layout: linea,
      paint: { 'line-color': '#fffaf0', 'line-width': ancho(0.2, 1.2, 10), 'line-opacity': opacidad },
    },
    {
      id: 'locales', type: 'line', source: 'vias', filter: de('local'), layout: linea,
      paint: { 'line-color': '#fff3d6', 'line-width': ancho(0.6, 2, 12), 'line-opacity': opacidad },
    },
    {
      id: 'carreteras-borde', type: 'line', source: 'vias', filter: de('troncal', 'principal'), layout: linea,
      paint: { 'line-color': '#c98a3c', 'line-width': ancho(3, 6.5, 26), 'line-opacity': opacidad },
    },
    {
      id: 'carreteras', type: 'line', source: 'vias', filter: de('troncal', 'principal'), layout: linea,
      paint: {
        'line-color': ['match', ['get', 'clase'], 'troncal', '#ffd166', '#ffe7a8'],
        'line-width': ancho(1.6, 4, 20),
        'line-opacity': opacidad,
      },
    },
  ];
}

/**
 * Versión de noche del mapa, para el modo oscuro: suelo y relieve apagados, agua profunda,
 * carreteras tenues y nombres claros sobre halo oscuro. Solo cambia colores; las capas son las mismas.
 */
const NOCHE: Record<string, Record<string, unknown>> = {
  fondo: { 'background-color': '#16241d' },
  'suelo-region': { 'raster-brightness-max': 0.5, 'raster-saturation': -0.35, 'raster-contrast': 0.08 },
  'suelo-distrito': { 'raster-brightness-max': 0.58, 'raster-saturation': -0.25, 'raster-contrast': 0.08 },
  sombreado: { 'hillshade-shadow-color': '#020a0d', 'hillshade-highlight-color': '#5f7f86', 'hillshade-accent-color': '#0d2219', 'hillshade-exaggeration': 0.55 },
  agua: { 'fill-color': '#156f86' },
  'agua-baja': { 'line-color': '#2fa3a8', 'line-opacity': 0.45 },
  orilla: { 'line-color': '#8fd3da', 'line-opacity': 0.45 },
  rios: { 'line-color': '#1b88a3' },
  exterior: { 'fill-color': '#050d0a' },
  edificios: { 'fill-color': '#000000', 'fill-opacity': 0.5 },
  senderos: { 'line-color': '#a07a52' },
  calles: { 'line-color': '#7d8a80' },
  locales: { 'line-color': '#9a917a' },
  'carreteras-borde': { 'line-color': '#6e4a1f' },
  carreteras: { 'line-color': ['match', ['get', 'clase'], 'troncal', '#e3b453', '#c9b07a'] },
  'limite-halo': { 'line-color': '#0c1613', 'line-opacity': 0.6 },
  limite: { 'line-color': '#ff8a63' },
  'ruta-borde': { 'line-color': '#1a0a11' },
  ruta: { 'line-color': '#ff5c93' },
  'ruta-pie-borde': { 'line-color': '#1a0a11' },
  'ruta-pie': { 'line-color': '#ff5c93' },
  servicios: { 'text-color': '#e6efe9', 'text-halo-color': '#0c1613' },
  referencias: { 'text-color': '#b9cdf5', 'text-halo-color': '#0c1613' },
  caserios: { 'text-color': '#cfe0d6', 'text-halo-color': '#0c1613' },
  poblados: { 'text-color': '#eef5f0', 'text-halo-color': '#0c1613' },
};
const CIELO_NOCHE: SkySpecification = {
  'sky-color': '#0b1d33',
  'horizon-color': '#2b4766',
  'fog-color': '#15283a',
  'sky-horizon-blend': 0.7,
  'horizon-fog-blend': 0.7,
  'fog-ground-blend': 0.55,
};

/** El estilo listo para crear el mapa, de día o de noche. */
export function estiloSegun(oscuro: boolean): StyleSpecification {
  if (!oscuro) return estilo;
  return {
    ...estilo,
    sky: CIELO_NOCHE,
    layers: estilo.layers.map((capa) => (NOCHE[capa.id] ? { ...capa, paint: { ...(capa as { paint?: object }).paint, ...NOCHE[capa.id] } } : capa)) as StyleSpecification['layers'],
  };
}

/** Pasa un mapa ya abierto al día o a la noche, sin volver a cargarlo. */
export function cambiarTemaMapa(mapa: Mapa, oscuro: boolean) {
  for (const [id, propiedades] of Object.entries(NOCHE)) {
    if (!mapa.getLayer(id)) continue;
    const dia = (estilo.layers.find((c) => c.id === id) as { paint?: Record<string, unknown> }).paint ?? {};
    for (const [propiedad, noche] of Object.entries(propiedades)) {
      mapa.setPaintProperty(id, propiedad as Parameters<Mapa['setPaintProperty']>[1], (oscuro ? noche : dia[propiedad] ?? null) as never);
    }
  }
  mapa.setSky(oscuro ? CIELO_NOCHE : estilo.sky!);
}
