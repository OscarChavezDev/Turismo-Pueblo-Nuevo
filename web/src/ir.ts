// Modo «Ir»: el mapa a pantalla completa sigue al turista con el GPS hasta el lugar.
// Todo se calcula en el celular: funciona sin señal (el GPS no usa datos) y la ubicación no sale del equipo.
import { hojaDeRuta, iconoGiro, minutosModelo, via as viaDe, type Indicacion } from './hoja';
import { regional, t } from './idioma';
import { distancia, type Lugar, type Ruta } from './lugares';
import type { MapaGuia } from './mapa';
import { metros, rutaDesde, type Punto } from './ubicacion';

interface Opciones { marco: HTMLElement; mapa: MapaGuia; lugar: Lugar; ruta: Ruta; alSalir(): void }

/** Más lejos que esto de la ruta (o del margen de error del GPS) se considera que la persona se salió. */
const FUERA_M = 45;
const rumbo = (a: Punto, b: Punto) => (Math.atan2((b[0] - a[0]) * 109900, (b[1] - a[1]) * 110600) * 180) / Math.PI;

/** Una línea con la distancia acumulada de cada punto, para ubicar sobre ella. */
function medir(linea: Punto[]) {
  const largos = [0];
  for (let i = 1; i < linea.length; i++) largos.push(largos[i - 1] + metros(linea[i - 1], linea[i]));
  return { linea, largos, total: largos.at(-1)! };
}
type Medida = ReturnType<typeof medir>;

/** El punto de la línea más cercano a «p»: cuántos metros lleva recorridos y a qué distancia está. */
function proyectar({ linea, largos }: Medida, p: Punto) {
  let mejor = { en: 0, lateral: Infinity, punto: linea[0] };
  for (let i = 1; i < linea.length; i++) {
    const [u, v] = [linea[i - 1], linea[i]];
    const dx = (v[0] - u[0]) * 109900, dy = (v[1] - u[1]) * 110600;
    const largo2 = dx * dx + dy * dy || 1;
    const f = Math.max(0, Math.min(1, (((p[0] - u[0]) * 109900) * dx + ((p[1] - u[1]) * 110600) * dy) / largo2));
    const q: Punto = [u[0] + (v[0] - u[0]) * f, u[1] + (v[1] - u[1]) * f];
    const lateral = metros(p, q);
    if (lateral < mejor.lateral) mejor = { en: largos[i - 1] + Math.sqrt(largo2) * f, lateral, punto: q };
  }
  return mejor;
}
function puntoEn({ linea, largos }: Medida, m: number): Punto {
  const i = Math.max(1, largos.findIndex((l) => l >= m));
  if (i < 0 || m >= largos.at(-1)!) return linea.at(-1)!;
  const f = (m - largos[i - 1]) / (largos[i] - largos[i - 1] || 1);
  return [linea[i - 1][0] + (linea[i][0] - linea[i - 1][0]) * f, linea[i - 1][1] + (linea[i][1] - linea[i - 1][1]) * f];
}

let modeloPlaza: Promise<number> | undefined;

export function iniciarIr({ marco, mapa, lugar, ruta, alSalir }: Opciones) {
  document.body.classList.add('navegando');
  marco.insertAdjacentHTML('beforeend', `
    <div class="ir-cartel" role="status" aria-live="polite">
      <span class="ir-flecha"></span>
      <div><b class="ir-dist" aria-hidden="true"></b><p class="ir-texto">${t('Buscando tu ubicación…', 'Finding your location…')}</p><small class="ir-luego"></small></div>
    </div>
    <div class="ir-barra">
      <p><b class="ir-falta"></b> <span class="ir-eta"></span></p>
      <div class="ir-botones">
        <button class="boton claro ir-centrar" type="button" hidden>${t('Centrar', 'Re-centre')}</button>
        <button class="boton ir-salir" type="button">${t('Salir', 'Exit')}</button>
      </div>
    </div>`);
  const $ = <T extends HTMLElement>(s: string) => marco.querySelector<T>(s)!;
  const [cartel, flecha, dist, texto, luego, falta, eta, centrar] =
    ['.ir-cartel', '.ir-flecha', '.ir-dist', '.ir-texto', '.ir-luego', '.ir-falta', '.ir-eta', '.ir-centrar'].map((s) => $(s));
  mapa.navegar(true);

  // El botón «atrás» del celular sale de este modo en vez de salir de la página.
  history.pushState({ ...history.state, ir: true }, '');
  const alVolverAtras = () => salir(false);
  addEventListener('popstate', alVolverAtras);

  // La pantalla queda encendida mientras se navega.
  let pantalla: WakeLockSentinel | null = null;
  const pedirPantalla = () => navigator.wakeLock?.request('screen').then((s) => { pantalla = s; }).catch(() => {});
  const alVolver = () => { if (!document.hidden) pedirPantalla(); };
  document.addEventListener('visibilitychange', alVolver);
  pedirPantalla();

  let activo = true;
  let siguiendo = true;
  let camino: Medida | undefined; // vía + tramo a pie
  let finVia = 0; // dónde se deja el vehículo, en metros sobre «camino»
  let escala = 1; // de metros del trazo a metros reales de la red
  let indicaciones: (Indicacion & { sobre: number })[] = [];
  let minutosTotales = 0;
  let tramosVia: { hasta: number; nombre: string }[] = [];
  const viaEn = (m: number) => (m < finVia ? tramosVia.find((x) => x.hasta >= m)?.nombre ?? '' : '');
  let fueraSeguidas = 0;
  let calculando = false;
  let ultimoCalculo = -Infinity;
  let avisadas = new Set<number>();
  let llego = false;
  let ultimaSenal = Date.now();

  const decir = (principal: string, detalle = '', giro?: Indicacion['giro'], metrosA?: number) => {
    flecha.innerHTML = giro ? iconoGiro(giro) : '';
    flecha.dataset.giro = giro ?? '';
    dist.textContent = metrosA === undefined ? '' : metrosA < 30 ? t('Ahora', 'Now') : t(`En ${distancia(Math.round(metrosA / 10) * 10)}`, `In ${distancia(Math.round(metrosA / 10) * 10)}`);
    if (texto.textContent !== principal) texto.textContent = principal;
    luego.textContent = detalle;
  };

  /** Calcula la ruta desde «aqui» y la deja lista para seguirla. */
  async function calcular(aqui: Punto) {
    calculando = true;
    ultimoCalculo = Date.now();
    try {
      const resultado = await rutaDesde(aqui, ruta.via.at(-1)!);
      if (!activo) return;
      if (resultado.tipo === 'fuera') {
        return decir(t(`Estás a ${distancia(resultado.distancia)} de la zona del mapa`, `You are ${distancia(resultado.distancia)} from the map area`),
          t('El modo «Ir» funciona desde Tingo María o Pueblo Nuevo.', 'Start mode works from Tingo María or Pueblo Nuevo.'));
      }
      if (resultado.tipo === 'sin-camino') return decir(t('No encontramos un camino desde aquí', 'No road found from here'));
      const via = resultado.distanciaAVia > 15 ? [aqui, ...resultado.via] : resultado.via;
      const lineaVia = medir(via);
      camino = medir([...via, ...ruta.pie.slice(1)]);
      // Por qué vía se va en cada tramo, para decir «Sigue por …» lejos de los giros.
      let hasta = 0;
      tramosVia = resultado.piezas.map((pieza) => ({ hasta: (hasta += pieza.metros), nombre: viaDe(pieza) }));
      const factor = lineaVia.total / (hasta || 1);
      tramosVia.forEach((x) => { x.hasta *= factor; });
      finVia = lineaVia.total;
      escala = (resultado.metros + resultado.distanciaAVia) / (lineaVia.total || 1);
      const lista = await hojaDeRuta(resultado.piezas, {
        lugar: lugar.nombre, pie: ruta.pie, metrosPie: ruta.metros_pie, sube: ruta.pie_sube ?? 0, aproximado: ruta.aproximado,
      }, { caminarAntes: resultado.distanciaAVia, juntarFinal: false });
      indicaciones = lista.map((i) => ({ ...i, sobre: i.giro === 'pie' || i.giro === 'fin' ? camino!.total : proyectar(camino!, i.punto).en }));
      avisadas = new Set();
      // Tiempo: la velocidad típica por clase de vía, ajustada para que desde la Plaza dé el tiempo del registro.
      modeloPlaza ??= rutaDesde(ruta.via[0], ruta.via.at(-1)!).then((r) => (r.tipo === 'ruta' ? minutosModelo(r.piezas, ruta.metros_pie) : 0));
      const plaza = await modeloPlaza;
      const propio = minutosModelo(resultado.piezas, ruta.metros_pie) + ((resultado.distanciaAVia / 1000) / 3) * 60;
      minutosTotales = plaza ? (propio * lugar.minutos) / plaza : propio;
      mapa.cambiarRuta(via, ruta.pie, t('Tú', 'You'), false);
    } finally {
      calculando = false;
    }
  }

  function actualizar(aqui: Punto, precision: number) {
    if (!activo) return;
    ultimaSenal = Date.now();
    mapa.posicion(aqui, precision);
    if (!camino) {
      // Si se está fuera de la zona, se vuelve a probar cada 10 s, no con cada lectura del GPS.
      if (!calculando && Date.now() - ultimoCalculo > 10_000) calcular(aqui).then(() => camino && actualizar(aqui, precision));
      return;
    }
    const sobre = proyectar(camino, aqui);
    const enLaVia = sobre.en < finVia - 20;

    // ¿Se salió? Solo en la carretera: el tramo a pie puede ser aproximado.
    if (enLaVia && sobre.lateral > Math.max(FUERA_M, Math.min(precision, 100))) fueraSeguidas++;
    else fueraSeguidas = 0;
    if (fueraSeguidas >= 3 && !calculando && Date.now() - ultimoCalculo > 10_000) {
      decir(t('Te saliste de la ruta', 'You left the route'), t('Buscando otro camino…', 'Finding another way…'));
      calcular(aqui).then(() => { fueraSeguidas = 0; });
      return;
    }

    const restante = Math.max(0, camino.total - sobre.en) * (enLaVia ? escala : 1);
    const destino = ruta.pie.at(-1)!;
    if (!llego && (camino.total - sobre.en < 25 || metros(aqui, destino) < 25)) {
      llego = true;
      navigator.vibrate?.([200, 100, 200]);
    }
    if (llego) {
      decir(t(`¡Llegaste a ${lugar.nombre}!`, `You have arrived at ${lugar.nombre}!`), '', 'fin');
      falta.textContent = t('Disfruta la visita', 'Enjoy your visit');
      eta.textContent = '';
    } else {
      const actual = viaEn(sobre.en);
      const proxima = indicaciones.find((i) => i.giro !== 'pasa' && i.giro !== 'salida' && i.sobre > sobre.en + 5);
      const referencia = indicaciones.find((i) => i.giro === 'pasa' && i.sobre > sobre.en + 50);
      if (proxima) {
        const metrosA = (proxima.sobre - sobre.en) * (enLaVia ? escala : 1);
        // Un aviso con vibración al acercarse a cada giro.
        if (metrosA < 200 && !avisadas.has(proxima.sobre)) { avisadas.add(proxima.sobre); navigator.vibrate?.(150); }
        const despues = referencia && referencia.sobre < proxima.sobre ? referencia.texto : '';
        if (metrosA > 2000 && actual) {
          // Lejos del próximo giro, lo útil es saber por dónde se va; el giro queda como «luego».
          const luegoTexto = t(`Luego: ${proxima.texto[0].toLowerCase()}${proxima.texto.slice(1)}`, `Then: ${proxima.texto[0].toLowerCase()}${proxima.texto.slice(1)}`);
          decir(t(`Sigue por ${actual}`, `Continue on ${actual}`), despues || luegoTexto, 'recto', metrosA);
        } else if (proxima.giro === 'pie' && !enLaVia) {
          // Ya caminando, la indicación larga («Camina 580 m…») se vuelve la distancia que queda.
          decir(t(`A pie hasta ${lugar.nombre}`, `On foot to ${lugar.nombre}`),
            ruta.aproximado ? t('Sendero aproximado: pregunta en el lugar', 'Approximate trail: ask locally') : '', 'pie', metrosA);
        } else decir(proxima.texto, despues, proxima.giro, metrosA);
      }
      const minutos = Math.max(1, Math.round((minutosTotales * restante) / (camino.total * escala || 1)));
      const hora = new Intl.DateTimeFormat(regional(), { hour: 'numeric', minute: '2-digit' }).format(Date.now() + minutos * 60_000);
      falta.textContent = t(`Faltan ${distancia(Math.round(restante / 10) * 10)}`, `${distancia(Math.round(restante / 10) * 10)} to go`);
      eta.textContent = t(`· ≈ ${minutos} min · llegas ${hora}`, `· ≈ ${minutos} min · arrive ${hora}`);
    }
    if (siguiendo) {
      const adelante = puntoEn(camino, sobre.en + 80);
      mapa.seguir(sobre.lateral < 60 ? sobre.punto : aqui, rumbo(sobre.punto, adelante));
    }
  }

  // GPS. Si deja de llegar señal, se avisa sin borrar lo que se estaba mostrando.
  const vigia = navigator.geolocation.watchPosition(
    (p) => actualizar([p.coords.longitude, p.coords.latitude], p.coords.accuracy),
    (e) => {
      if (e.code === e.PERMISSION_DENIED) {
        decir(t('Sin permiso para usar tu ubicación', 'No permission to use your location'),
          t('Actívalo en la configuración del navegador.', 'Turn it on in the browser settings.'));
      }
    },
    { enableHighAccuracy: true, maximumAge: 2000, timeout: 30_000 },
  );
  const reloj = setInterval(() => {
    if (camino && !llego && Date.now() - ultimaSenal > 20_000) luego.textContent = t('Buscando señal GPS…', 'Looking for GPS signal…');
  }, 5000);

  mapa.alArrastrar(() => { siguiendo = false; centrar.hidden = false; });
  centrar.addEventListener('click', () => { siguiendo = true; centrar.hidden = true; });
  $('.ir-salir').addEventListener('click', () => salir(true));

  function salir(desdeBoton: boolean) {
    if (!activo) return;
    activo = false;
    navigator.geolocation.clearWatch(vigia);
    clearInterval(reloj);
    removeEventListener('popstate', alVolverAtras);
    document.removeEventListener('visibilitychange', alVolver);
    pantalla?.release().catch(() => {});
    mapa.alArrastrar(null);
    cartel.remove();
    $('.ir-barra').remove();
    document.body.classList.remove('navegando');
    mapa.navegar(false);
    if (desdeBoton && history.state?.ir) history.back();
    alSalir();
  }
  return { salir: () => salir(false) };
}
