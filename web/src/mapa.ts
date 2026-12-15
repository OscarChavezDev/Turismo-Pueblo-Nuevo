import 'maplibre-gl/dist/maplibre-gl.css';

import { LngLatBounds, Map, Marker, setWorkerUrl, type GeoJSONSource, type StyleSpecification } from 'maplibre-gl';
import urlTrabajador from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { agregarDetalles, LUZ } from './detalles';
import { cambiarTemaMapa, estiloSegun } from './estilo';
import { oscuro } from './tema';
import { SERVICIOS, TIPOS, type Guia, type Lugar } from './lugares';
import { agregarMarcadores } from './marcadores';
import { idioma, t } from './idioma';

setWorkerUrl(urlTrabajador);

const RELIEVE = { source: 'relieve', exaggeration: 1.4 };
const INCLINACION = 66;
const MUNICIPALIDAD: [number, number] = [-76.0607, -9.0787];
const sinMovimiento = matchMedia('(prefers-reduced-motion: reduce)');

export interface MapaGuia {
  acercar(lugar: Lugar): void;
  verRuta(): void;
  recorrer(): void;
  /** Cambia la ruta dibujada (por ejemplo, desde la ubicación del turista) y, si no se indica lo contrario, la encuadra. */
  cambiarRuta(via: [number, number][], pie: [number, number][], salida: string, encuadrar?: boolean): void;
  /** Modo «Ir»: sin controles, se mueve con un dedo y, al salir, vuelve a mostrar la ruta completa. */
  navegar(activo: boolean): void;
  /** Punto azul con la posición del turista y su margen de error en metros (null lo quita). */
  posicion(punto: [number, number] | null, precision?: number): void;
  /** Lleva la cámara a la posición, mirando hacia donde sigue la ruta. */
  seguir(punto: [number, number], rumbo: number): void;
  /** Avisa cuando la persona mueve el mapa con el dedo (para dejar de seguirla). */
  alArrastrar(aviso: (() => void) | null): void;
  cerrar(): void;
}

interface Opciones {
  /** Con un lugar, el mapa muestra su ruta; sin él, el distrito completo. */
  lugar?: Lugar;
  alTocar?: (lugar: Lugar) => void;
  alVerTodo?: () => void;
}

/** Íconos de los edificios que sirven de referencia. */
const REFERENCIAS: Record<string, { color: string; trazo: string }> = {
  municipalidad: { color: '#c24a36', trazo: 'M4 20h16M5 18v-8m4.700 8v-8m4.600 8v-8M19 18v-8M4 8h16l-8-5z' },
  colegio: { color: '#a8641a', trazo: 'M2 10l10-5 10 5-10 5zM6 12.500v5c3 2.700 9 2.700 12 0v-5' },
  comisaria: { color: '#2f6fb3', trazo: 'M12 3l7 3v6c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6z' },
};

async function agregarIconos(mapa: Map) {
  const iconos = { ...REFERENCIAS, ...Object.fromEntries(Object.entries(SERVICIOS).map(([k, v]) => [`s-${k}`, v])) };
  await Promise.all(Object.entries(iconos).map(async ([nombre, { color, trazo }]) => {
    const radio = nombre.startsWith('s-') ? 20 : 12;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 48 48"><rect x="4" y="4" width="40" height="40" rx="${radio}" fill="${color}" stroke="#fffaf0" stroke-width="4"/><path transform="translate(12 12)" d="${trazo}" fill="none" stroke="#fffaf0" stroke-width="2.200" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
    const imagen = new Image(96, 96);
    imagen.src = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
    await imagen.decode();
    if (!mapa.hasImage(nombre)) mapa.addImage(nombre, imagen, { pixelRatio: 2 });
  }));
}

export async function crearMapa(sitio: HTMLElement, guia: Guia, { lugar, alTocar, alVerTodo }: Opciones): Promise<MapaGuia> {
  // Las letras del mapa se dibujan con esta fuente, así que debe estar lista antes.
  await document.fonts.load('16px "Letras del mapa"');
  let ruta: { via: [number, number][]; pie: [number, number][] } | undefined = lugar ? guia.rutas[lugar.slug] : undefined;
  let trazo = ruta ? [...ruta.via, ...ruta.pie.slice(1)] : [];

  let limites = new LngLatBounds();
  if (ruta) trazo.forEach((p) => limites.extend(p));
  else {
    guia.lugares.forEach((l) => limites.extend([l.lon, l.lat]));
    limites.extend(MUNICIPALIDAD);
  }

  const deNoche = oscuro();
  ponerLuz(deNoche);
  const mapa = new Map({
    container: sitio,
    style: idioma === 'en' ? creditosEnIngles(estiloSegun(deNoche)) : estiloSegun(deNoche),
    bounds: limites,
    fitBoundsOptions: { padding: 50 },
    minZoom: 9.5,
    maxZoom: 18,
    maxPitch: 78,
    maxBounds: [[-76.32, -9.44], [-75.74, -8.9]],
    pixelRatio: Math.min(devicePixelRatio, 2),
    attributionControl: { compact: true },
    // Dentro de una ficha, un dedo sigue bajando la página y dos mueven el mapa.
    cooperativeGestures: Boolean(lugar),
    locale: {
      'CooperativeGesturesHandler.WindowsHelpText': t('Usa Ctrl y la rueda para acercar el mapa', 'Use Ctrl and the scroll wheel to zoom the map'),
      'CooperativeGesturesHandler.MacHelpText': t('Usa ⌘ y la rueda para acercar el mapa', 'Use ⌘ and the scroll wheel to zoom the map'),
      'CooperativeGesturesHandler.MobileHelpText': t('Usa dos dedos para mover el mapa', 'Use two fingers to move the map'),
      'AttributionControl.ToggleAttribution': t('Ver créditos del mapa', 'Map credits'),
    },
  });
  mapa.touchZoomRotate.enableRotation();

  const controles = document.createElement('div');
  controles.className = 'controles';
  controles.innerHTML = `
    <div class="vista" role="group" aria-label="${t('Vista del mapa', 'Map view')}">
      <button type="button" data-vista="2d">2D</button><button type="button" data-vista="3d">3D</button>
    </div>
    ${lugar ? '' : `<button type="button" class="suelto">${t('Ver todo', 'Show all')}</button>`}`;
  sitio.parentElement!.append(controles);
  const [boton2D, boton3D] = controles.querySelectorAll<HTMLButtonElement>('.vista button');

  let en3D = true;
  let paseo = 0;
  const viajero = document.createElement('div');
  viajero.className = 'viajero';
  const marcaViajero = new Marker({ element: viajero });

  function detenerPaseo() {
    cancelAnimationFrame(paseo);
    paseo = 0;
    marcaViajero.remove();
  }

  function encuadrar(animar = true) {
    detenerPaseo();
    const { clientWidth: ancho, clientHeight: alto } = sitio;
    const lado = ancho < 500 ? 36 : 60;
    mapa.fitBounds(limites, {
      padding: { top: Math.min(alto * 0.18, 130), right: lado, bottom: Math.min(alto * 0.18, 110), left: lado },
      // En pantallas altas se mira más desde arriba: los pines se separan y sobra menos cielo.
      pitch: !en3D ? 0 : lugar || alto > ancho ? 48 : INCLINACION,
      bearing: en3D ? -18 : 0,
      duration: animar && !sinMovimiento.matches ? 1400 : 0,
    });
  }

  function cambiarVista(tresD: boolean, animar = true) {
    en3D = tresD;
    mapa.setTerrain(tresD ? RELIEVE : null);
    if (tresD) mapa.dragRotate.enable();
    else mapa.dragRotate.disable();
    boton2D.setAttribute('aria-pressed', String(!tresD));
    boton3D.setAttribute('aria-pressed', String(tresD));
    encuadrar(animar);
  }

  function acercar(destino: Lugar) {
    detenerPaseo();
    const { acercar: zoom, rumbo = -18 } = TIPOS[destino.tipo];
    mapa.flyTo({
      center: [destino.lon, destino.lat], zoom,
      pitch: en3D ? INCLINACION : 0,
      bearing: en3D ? rumbo : 0,
      duration: sinMovimiento.matches ? 0 : 2200,
    });
  }

  /** Vuela sobre la ruta, de la Plaza de Armas al lugar, en unos 30 segundos. */
  function recorrer() {
    detenerPaseo();
    if (!ruta || !lugar) return;
    if (sinMovimiento.matches) return acercar(lugar);
    if (!en3D) cambiarVista(true, false);
    const largos = [0];
    for (let i = 1; i < trazo.length; i++) {
      const [a, b] = [trazo[i - 1], trazo[i]];
      largos.push(largos[i - 1] + Math.hypot((a[0] - b[0]) * 109900, (a[1] - b[1]) * 110600));
    }
    const total = largos.at(-1)!;
    const en = (m: number): [number, number] => {
      const i = Math.max(1, largos.findIndex((l) => l >= m));
      const f = (m - largos[i - 1]) / (largos[i] - largos[i - 1] || 1);
      return [0, 1].map((k) => trazo[i - 1][k] + (trazo[i][k] - trazo[i - 1][k]) * f) as [number, number];
    };
    const rumboEn = (m: number) => {
      const a = en(Math.max(0, m - 500)), b = en(Math.min(total, m + 900));
      return (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI;
    };
    let giro = rumboEn(0);
    let previo = 0;
    let avance = 0;
    marcaViajero.setLngLat(trazo[0]).addTo(mapa);
    const paso = (ahora: number) => {
      const dt = Math.min(0.05, previo ? (ahora - previo) / 1000 : 0);
      previo = ahora;
      // Más despacio al llegar, para ver el lugar.
      const ritmo = Math.min(1, 0.12 + (total - avance) / 4000);
      avance = Math.min(total, avance + (total / 26) * ritmo * dt);
      const punto = en(avance);
      giro += (((rumboEn(avance) - giro + 540) % 360) - 180) * Math.min(1, dt * 1.3);
      marcaViajero.setLngLat(punto);
      mapa.jumpTo({ center: punto, bearing: giro, pitch: 62, zoom: 14.2 + 1.6 * Math.max(0, 1 - (total - avance) / 5000) });
      if (avance < total) paseo = requestAnimationFrame(paso);
      else acercar(lugar);
    };
    paseo = requestAnimationFrame(paso);
  }

  boton2D.addEventListener('click', () => cambiarVista(false));
  boton3D.addEventListener('click', () => cambiarVista(true));
  controles.querySelector('.suelto')?.addEventListener('click', () => { alVerTodo?.(); encuadrar(); });
  mapa.on('mousedown', detenerPaseo);
  mapa.on('touchstart', detenerPaseo);
  if (sitio.clientWidth < 500) {
    // En pantallas chicas los créditos empiezan plegados en su botón; el pie de página los muestra completos.
    mapa.once('idle', () => sitio.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
  }
  if (import.meta.env.DEV) Object.assign(window, { mapa, LUZ });

  mapa.once('style.load', () => {
    // Los nombres de servicios y referencias tienen versión en inglés en los datos.
    if (idioma === 'en') {
      for (const capa of ['servicios', 'referencias']) mapa.setLayoutProperty(capa, 'text-field', ['coalesce', ['get', 'en'], ['get', 'es']]);
    }
    agregarIconos(mapa).catch(console.error);
  });
  await new Promise<void>((listo) => mapa.once('load', () => listo()));
  const salida = document.createElement('div');
  salida.className = 'salida';
  const marcaSalida = new Marker({ element: salida, anchor: 'bottom' });
  function dibujarRuta(etiqueta: string) {
    if (!ruta) return;
    const linea = (coordinates: number[][], tramo: string) =>
      ({ type: 'Feature' as const, properties: { tramo }, geometry: { type: 'LineString' as const, coordinates } });
    mapa.getSource<GeoJSONSource>('ruta')!.setData({
      type: 'FeatureCollection', features: [linea(ruta.via, 'via'), linea(ruta.pie, 'pie')],
    });
    salida.textContent = etiqueta;
    marcaSalida.setLngLat(ruta.via[0]).addTo(mapa);
  }
  dibujarRuta('Plaza de Armas');
  agregarDetalles(mapa, 'ruta-borde').catch(console.error);
  agregarMarcadores(mapa, lugar ? [lugar] : guia.lugares, (tocado) => { acercar(tocado); alTocar?.(tocado); });
  cambiarVista(true, false);

  const yo = document.createElement('div');
  yo.className = 'yo';
  const marcaYo = new Marker({ element: yo });
  let alArrastrar: (() => void) | null = null;
  mapa.on('dragstart', () => alArrastrar?.());
  const sinRelleno = { top: 0, bottom: 0, left: 0, right: 0 };

  // El mapa pasa al día o a la noche junto con la página.
  const alCambiarTema = () => {
    ponerLuz(oscuro());
    cambiarTemaMapa(mapa, oscuro());
    mapa.triggerRepaint();
  };
  addEventListener('tema', alCambiarTema);

  return {
    acercar,
    verRuta: () => encuadrar(),
    recorrer,
    cambiarRuta(via, pie, etiqueta, encuadrarla = true) {
      ruta = { via, pie };
      trazo = [...via, ...pie.slice(1)];
      limites = new LngLatBounds();
      trazo.forEach((p) => limites.extend(p));
      dibujarRuta(etiqueta);
      if (encuadrarla) encuadrar();
    },
    navegar(activo) {
      detenerPaseo();
      controles.hidden = activo;
      if (lugar) {
        if (activo) mapa.cooperativeGestures.disable();
        else mapa.cooperativeGestures.enable();
      }
      requestAnimationFrame(() => {
        mapa.resize();
        if (!activo) {
          marcaYo.remove();
          mapa.setPadding(sinRelleno);
          encuadrar(false);
        }
      });
    },
    posicion(punto, precision = 0) {
      if (!punto) return void marcaYo.remove();
      // Metros por píxel con baldosas de 512 px, para dibujar el margen de error a escala.
      const mpp = (40075016.686 * Math.cos((punto[1] * Math.PI) / 180)) / (512 * 2 ** mapa.getZoom());
      yo.style.setProperty('--halo', `${Math.min(160, Math.max(28, (2 * precision) / mpp))}px`);
      marcaYo.setLngLat(punto).addTo(mapa);
    },
    seguir(punto, rumbo) {
      // La posición queda en el tercio de abajo, para ver lo que viene.
      const alto = mapa.getContainer().clientHeight;
      mapa.easeTo({
        center: punto, bearing: rumbo, zoom: 16.3, pitch: en3D ? 55 : 0,
        padding: { ...sinRelleno, top: alto * 0.38 },
        duration: sinMovimiento.matches ? 0 : 900,
      });
    },
    alArrastrar(aviso) { alArrastrar = aviso; },
    cerrar() {
      detenerPaseo();
      removeEventListener('tema', alCambiarTema);
      controles.remove();
      mapa.remove();
    },
  };
}

/** Los créditos del mapa, traducidos (el resto del estilo no tiene texto). */
function creditosEnIngles(base: StyleSpecification): StyleSpecification {
  const sources = Object.fromEntries(Object.entries(base.sources).map(([id, fuente]) => [id, 'attribution' in fuente && fuente.attribution
    ? { ...fuente, attribution: fuente.attribution.replace('· relieve', '· elevation').replace('· suelo', '· land cover').replace('contiene datos Copernicus Sentinel 2026', 'contains Copernicus Sentinel data 2026') }
    : fuente]));
  return { ...base, sources } as StyleSpecification;
}

/** Luz de las casas y los árboles 3D: la del día, o una de luna, fría y baja, para el modo oscuro. */
const LUZ_DIA = { sol: [...LUZ.sol], sombra: [...LUZ.sombra] };
const LUZ_NOCHE = { sol: [0.6, 0.68, 0.86], sombra: [0.22, 0.29, 0.42] };
function ponerLuz(noche: boolean) {
  Object.assign(LUZ, noche ? LUZ_NOCHE : LUZ_DIA);
}
