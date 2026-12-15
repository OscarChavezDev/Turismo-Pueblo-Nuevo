import type { Pagina } from './main';
import type { MapaGuia } from './mapa';
import { t, textoFoto, textos } from './idioma';
import { costo, distancia, hayWebGL2, nombreServicio, SERVICIOS, sinMapa, tiempo, trazoSvg, type Guia, type Lugar } from './lugares';
import { pie } from './pagina-inicio';
import type { hojaDeRuta, Llegada } from './hoja';
import type { Pieza } from './ubicacion';
import { etiquetaTipo, fotoReal, imagen, tarjeta } from './tarjeta';

const svg = (d: string, relleno = false) => `<svg viewBox="0 0 24 24" aria-hidden="true" ${relleno ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"'}>${d}</svg>`;
const ICONO_RUTA = {
  ir: svg('<path d="M12 2.5 4.8 20.2a.6.6 0 0 0 .85.75L12 17.6l6.35 3.35a.6.6 0 0 0 .85-.75z"/>', true),
  recorrer: svg('<path d="M5 18.5c5 0 3-7 7-7s2-7 7-7"/><circle cx="5" cy="18.5" r="1.8"/><circle cx="19" cy="4.5" r="1.8"/>'),
  ruta: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  llegada: svg('<path d="M6 21V4M6 4h11l-2.5 4.5L17 13H6"/>'),
  aqui: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v3.5M12 18v3.5M2.5 12H6M18 12h3.5"/>'),
};

export function paginaLugar(sitio: HTMLElement, guia: Guia, lugar: Lugar): Pagina {
  const ruta = guia.rutas[lugar.slug];
  const servicios = guia.servicios.filter((s) => s.recurso === lugar.codigo && s.tipo !== 'entrada' && s.tipo !== 'basura');
  const otros = guia.lugares.filter((l) => l !== lugar)
    .sort((a, b) => lejania(a, lugar) - lejania(b, lugar)).slice(0, 3);
  const texto = textos(lugar);
  const gps = 'geolocation' in navigator;

  sitio.innerHTML = `
    <article>
      <header class="ficha-cabeza">
        ${imagen(lugar, t(`Ilustración 3D de ${lugar.nombre}`, `3D illustration of ${lugar.nombre}`), 'fetchpriority="high"')}
        ${fotoReal(lugar)}
        <div class="ficha-titulo">
          <a class="volver" href="/#lugares">← ${t('Todos los lugares', 'All places')}</a>
          ${etiquetaTipo(lugar)}
          <h1>${lugar.nombre}</h1>
          <p class="lema">${texto.lema}</p>
        </div>
      </header>
      <div class="resumen-caja">
        <div class="estado-ficha" data-estado="${lugar.slug}" data-forma="ficha" hidden></div>
        <dl class="resumen">
          <div><dt>${t('Ingreso', 'Entry')}</dt><dd>${costo(lugar)}</dd></div>
          <div><dt>${t('Desde Tingo María', 'From Tingo María')}</dt><dd>${tiempo(lugar.minutos)}</dd></div>
          <div><dt>${t('Por carretera', 'By road')}</dt><dd>${distancia(ruta.metros)}</dd></div>
          <div><dt>${t('A pie', 'On foot')}</dt><dd>${distancia(ruta.metros_pie)}</dd></div>
        </dl>
        <a class="boton" href="/lugar/${lugar.slug}#ruta">${t('Ver la ruta', 'See the route')}</a>
      </div>

      <div class="bloque ficha-cuerpo">
        <section>
          <h2>${t('Cómo es', 'What it is like')}</h2>
          ${texto.descripcion.map((p) => `<p>${p}</p>`).join('')}
          <p class="registro">${lugar.mincetur ? t('Inventariado por el MINCETUR.', 'Listed in the MINCETUR inventory.') : t('Aún no figura en el inventario del MINCETUR.', 'Not yet in the MINCETUR inventory.')} ${t('Horario de atención por confirmar.', 'Opening hours to be confirmed.')}</p>
        </section>
        <section>
          <h2>${t('Ten en cuenta', 'Good to know')}</h2>
          <ul class="consejos">${texto.consejos.map((c) => `<li>${c}</li>`).join('')}</ul>
        </section>
        ${servicios.length ? `
        <section class="ancho">
          <h2>${t('Qué hay en el lugar', 'What you will find')}</h2>
          <ul class="servicios">${servicios.map((s) => `<li style="--color:${SERVICIOS[s.tipo].color}">${trazoSvg(SERVICIOS[s.tipo].trazo)}${nombreServicio(s)}</li>`).join('')}</ul>
        </section>` : ''}
      </div>

      ${lugar.fotos.length ? `
      <section class="bloque" aria-labelledby="titulo-fotos">
        <h2 id="titulo-fotos">${t('Así se ve', 'What it looks like')}</h2>
        <div class="galeria">${lugar.fotos.map((f, i) => `
          <figure>
            <button type="button" data-foto="${i}" aria-label="${t('Ver en grande', 'View larger')}: ${textoFoto(f)}">
              <img src="${f.chica}" alt="${textoFoto(f)}" width="${Math.min(640, f.ancho)}" height="${Math.round(f.alto * Math.min(640, f.ancho) / f.ancho)}" style="object-position:50% ${f.foco}%" loading="lazy" />
            </button>
            <figcaption>${textoFoto(f)}${f.autor ? `. ${t('Foto', 'Photo')}: ${f.autor}` : ''}</figcaption>
          </figure>`).join('')}
        </div>
        <dialog class="visor" aria-label="${t('Foto en grande', 'Larger photo')}">
          <img alt="" />
          <p></p>
          <button type="button" class="cerrar" aria-label="${t('Cerrar', 'Close')}">✕</button>
        </dialog>
      </section>` : ''}

      <section class="bloque ruta" id="ruta" aria-labelledby="titulo-ruta">
        <h2 id="titulo-ruta">${t('Cómo llegar', 'How to get there')}</h2>
        <div class="ruta-caja">
          <div class="mapa-marco"><div class="mapa" aria-label="${t(`Mapa de la ruta a ${lugar.nombre}`, `Map of the route to ${lugar.nombre}`)}"></div></div>
          <div class="ruta-texto">
            <div class="ruta-botones">
              ${gps ? `<button class="boton ir" type="button" data-accion="ir">${ICONO_RUTA.ir}<span>${t('Ir ahora', 'Start')}<small>${t('Guía con GPS, también sin señal', 'GPS guidance, works offline')}</small></span></button>` : ''}
              <div class="ruta-vistas" role="group" aria-label="${t('Ver en el mapa', 'Show on the map')}">
                <button type="button" data-accion="recorrer">${ICONO_RUTA.recorrer}<span>${t('Recorrer', 'Fly over')}</span></button>
                <button type="button" data-accion="ruta">${ICONO_RUTA.ruta}<span>${t('Completa', 'Whole route')}</span></button>
                <button type="button" data-accion="llegada">${ICONO_RUTA.llegada}<span>${t('Llegada', 'Arrival')}</span></button>
                ${gps ? `<button type="button" data-accion="desde-aqui">${ICONO_RUTA.aqui}<span>${t('Desde aquí', 'From here')}</span></button>` : ''}
              </div>
            </div>
            <div class="ruta-aviso" role="status" hidden></div>
            <ol class="pasos">${texto.pasos.map((p) => `<li>${p}</li>`).join('')}</ol>
            <details class="hoja" hidden>
              <summary><span class="hoja-titulo">${t('Paso a paso', 'Turn by turn')}</span> <span class="hoja-desde"></span></summary>
              <ol class="hoja-lista"></ol>
            </details>
            <ul class="leyenda">
              <li><span class="linea"></span>${t('En vehículo', 'By vehicle')}, ${distancia(ruta.metros)}</li>
              <li><span class="linea punteada"></span>${t('A pie', 'On foot')}, ${distancia(ruta.metros_pie)}${ruta.aproximado ? t('. Trazo aproximado: pregunta por el sendero al llegar', '. Approximate line: ask about the trail when you arrive') : ''}</li>
            </ul>
          </div>
        </div>
      </section>

      <section class="bloque" aria-labelledby="titulo-otros">
        <h2 id="titulo-otros">${t('También cerca', 'Also nearby')}</h2>
        <div class="rejilla">${otros.map((l) => tarjeta(l, guia)).join('')}</div>
      </section>
    </article>
    ${pie()}`;

  // Las fotos se ven en grande en una ventana que se cierra con ✕, Esc o tocando fuera.
  const visor = sitio.querySelector<HTMLDialogElement>('.visor');
  if (visor) {
    sitio.querySelectorAll<HTMLButtonElement>('[data-foto]').forEach((b) => b.addEventListener('click', () => {
      const f = lugar.fotos[Number(b.dataset.foto)];
      const img = visor.querySelector('img')!;
      img.src = f.grande;
      img.alt = textoFoto(f);
      visor.querySelector('p')!.textContent = textoFoto(f);
      visor.showModal();
    }));
    visor.addEventListener('click', (e) => { if (e.target === visor || (e.target as HTMLElement).closest('.cerrar')) visor.close(); });
  }

  // El mapa pesa: se carga recién cuando la persona se acerca a esa parte de la página.
  const marco = sitio.querySelector<HTMLElement>('.mapa')!;
  const acciones = sitio.querySelector<HTMLElement>('.ruta-botones')!;
  let mapa: MapaGuia | undefined;
  let cerrada = false;
  // Para quien pulsa «Ir ahora» antes de que el mapa termine de cargar.
  let mapaCargado = () => {};
  const mapaListo = new Promise<void>((listo) => { mapaCargado = listo; });
  const vigia = new IntersectionObserver(async ([entrada]) => {
    if (!entrada.isIntersecting) return;
    vigia.disconnect();
    const fija = { src: `/vistas/ruta-${lugar.slug}.webp`, alt: t(`Mapa de la ruta desde la Plaza de Armas de Tingo María hasta ${lugar.nombre}`, `Map of the route from the Plaza de Armas in Tingo María to ${lugar.nombre}`) };
    if (!hayWebGL2()) {
      marco.innerHTML = sinMapa(null, t('Sigue los pasos escritos.', 'Follow the written steps.'), fija);
      acciones.hidden = true;
      mapaCargado();
      return;
    }
    try {
      const { crearMapa } = await import('./mapa');
      const nuevo = await crearMapa(marco, guia, { lugar });
      if (cerrada) nuevo.cerrar();
      else mapa = nuevo;
    } catch (error) {
      console.error(error);
      marco.innerHTML = sinMapa(error, t('Mientras tanto, sigue los pasos escritos.', 'Meanwhile, follow the written steps.'), fija);
      acciones.hidden = true;
    }
    mapaCargado();
  }, { rootMargin: '600px' });
  vigia.observe(marco);

  // Paso a paso: se escribe con la red de carreteras, que se descarga al acercarse a la ruta.
  const hoja = sitio.querySelector<HTMLDetailsElement>('.hoja')!;
  const llegada = (): Llegada => ({ lugar: lugar.nombre, pie: ruta.pie, metrosPie: ruta.metros_pie, sube: ruta.pie_sube ?? 0, aproximado: ruta.aproximado });
  async function escribirHoja(piezas: Pieza[], desde: string, opciones: Parameters<typeof hojaDeRuta>[2]) {
    const { hojaDeRuta, hojaHtml } = await import('./hoja');
    const lista = await hojaDeRuta(piezas, llegada(), opciones);
    if (cerrada) return;
    hoja.querySelector('.hoja-lista')!.innerHTML = hojaHtml(lista);
    hoja.querySelector('.hoja-desde')!.textContent = `${desde} · ${t(`${lista.filter((i) => i.giro !== 'pasa').length} indicaciones`, `${lista.filter((i) => i.giro !== 'pasa').length} directions`)}`;
    hoja.hidden = false;
  }
  // Sin la red (por ejemplo, sin señal en la primera visita) quedan los pasos escritos.
  const hojaDesdePlaza = () => import('./ubicacion')
    .then(({ rutaDesde }) => rutaDesde(ruta.via[0], ruta.via.at(-1)!))
    .then((r) => { if (r.tipo === 'ruta') return escribirHoja(r.piezas, t('desde la Plaza de Armas', 'from the Plaza de Armas'), { desdePlaza: true }); })
    .catch(console.error);
  const vigiaHoja = new IntersectionObserver(([entrada]) => {
    if (!entrada.isIntersecting) return;
    vigiaHoja.disconnect();
    hojaDesdePlaza();
  }, { rootMargin: '600px' });
  vigiaHoja.observe(hoja.parentElement!);
  const aviso = sitio.querySelector<HTMLElement>('.ruta-aviso')!;
  const decir = (html: string) => { aviso.hidden = !html; aviso.innerHTML = html; };
  const volver = `<button class="enlace" type="button" data-accion="desde-plaza">${t('Volver a la ruta desde la Plaza de Armas', 'Back to the route from the Plaza de Armas')}</button>`;

  /** Ruta desde donde está la persona; se calcula en el celular y la ubicación no sale de él. */
  async function desdeAqui(boton: HTMLButtonElement) {
    boton.disabled = true;
    try {
      decir(t('Buscando tu ubicación…', 'Finding your location…'));
      const { pedirUbicacion, rutaDesde } = await import('./ubicacion');
      const aqui = await pedirUbicacion();
      decir(t('Calculando la ruta…', 'Working out the route…'));
      const resultado = await rutaDesde(aqui, ruta.via.at(-1)!);
      if (cerrada) return;
      if (resultado.tipo === 'fuera') {
        mapa?.cambiarRuta(ruta.via, ruta.pie, 'Plaza de Armas');
        return decir(t(
          `Estás fuera de la zona del mapa (a ${distancia(resultado.distancia)} de la carretera más cercana). Te mostramos la ruta desde la Plaza de Armas de Tingo María.`,
          `You are outside the map area (${distancia(resultado.distancia)} from the nearest road). Here is the route from the Plaza de Armas in Tingo María.`,
        ));
      }
      if (resultado.tipo === 'sin-camino') {
        return decir(t('No encontramos un camino por carretera desde donde estás. Sigue la ruta desde la Plaza de Armas.', 'We could not find a road from where you are. Follow the route from the Plaza de Armas.'));
      }
      const via = resultado.distanciaAVia > 15 ? [aqui, ...resultado.via] : resultado.via;
      mapa?.cambiarRuta(via, ruta.pie, t('Tú', 'You'));
      await escribirHoja(resultado.piezas, t('desde tu ubicación', 'from where you are'), { caminarAntes: resultado.distanciaAVia });
      hoja.open = true;
      const total = distancia(resultado.metros + resultado.distanciaAVia);
      decir(t(
        `<strong>Desde tu ubicación:</strong> ${total} por carretera y ${distancia(ruta.metros_pie)} a pie. El paso a paso ya es desde donde estás. ${volver}`,
        `<strong>From where you are:</strong> ${total} by road and ${distancia(ruta.metros_pie)} on foot. The turn-by-turn list now starts where you are. ${volver}`,
      ));
    } catch (error) {
      decir((error as Error).message || t('No se pudo calcular la ruta. Inténtalo de nuevo.', 'The route could not be worked out. Please try again.'));
    } finally {
      boton.disabled = false;
    }
  }

  /** Modo «Ir»: el mapa a pantalla completa sigue al turista con el GPS hasta el lugar. */
  let navegacion: { salir(): void } | undefined;
  let arrancando = false;
  async function irAhora() {
    if (navegacion || arrancando) return;
    arrancando = true;
    const [{ iniciarIr }] = await Promise.all([import('./ir'), mapaListo]).finally(() => { arrancando = false; });
    if (!mapa || cerrada || navegacion) return;
    navegacion = iniciarIr({
      marco: marco.parentElement!, mapa, lugar, ruta,
      alSalir: () => {
        navegacion = undefined;
        mapa?.cambiarRuta(ruta.via, ruta.pie, 'Plaza de Armas');
        sitio.querySelector('#ruta')?.scrollIntoView({ behavior: 'instant' });
      },
    });
  }

  const alPulsar = (evento: Event) => {
    const boton = (evento.target as HTMLElement).closest<HTMLButtonElement>('[data-accion]');
    const accion = boton?.dataset.accion;
    if (accion === 'recorrer') mapa?.recorrer();
    if (accion === 'ruta') mapa?.verRuta();
    if (accion === 'llegada') mapa?.acercar(lugar);
    if (accion === 'desde-aqui') desdeAqui(boton!);
    if (accion === 'desde-plaza') {
      mapa?.cambiarRuta(ruta.via, ruta.pie, 'Plaza de Armas');
      decir('');
      hojaDesdePlaza();
    }
    if (accion === 'ir') irAhora();
  };
  acciones.addEventListener('click', alPulsar);
  aviso.addEventListener('click', alPulsar);

  return {
    titulo: lugar.nombre,
    cerrar() {
      cerrada = true;
      vigia.disconnect();
      vigiaHoja.disconnect();
      navegacion?.salir();
      mapa?.cerrar();
    },
  };
}

const lejania = (a: Lugar, b: Lugar) => Math.hypot(a.lat - b.lat, a.lon - b.lon);
