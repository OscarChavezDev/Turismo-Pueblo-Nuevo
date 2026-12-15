import type { Pagina } from './main';
import type { MapaGuia } from './mapa';
import { costo, distancia, hayWebGL2, SERVICIOS, sinMapa, tiempo, trazoSvg, type Guia, type Lugar } from './lugares';
import { PIE } from './pagina-inicio';
import { etiquetaTipo, fotoReal, imagen, tarjeta } from './tarjeta';

export function paginaLugar(sitio: HTMLElement, guia: Guia, lugar: Lugar): Pagina {
  const ruta = guia.rutas[lugar.slug];
  const servicios = guia.servicios.filter((s) => s.recurso === lugar.codigo && s.tipo !== 'entrada' && s.tipo !== 'basura');
  const otros = guia.lugares.filter((l) => l !== lugar)
    .sort((a, b) => lejania(a, lugar) - lejania(b, lugar)).slice(0, 3);

  sitio.innerHTML = `
    <article>
      <header class="ficha-cabeza">
        ${imagen(lugar, `Ilustración 3D de ${lugar.nombre}`, 'fetchpriority="high"')}
        ${fotoReal(lugar)}
        <div class="ficha-titulo">
          <a class="volver" href="/#lugares">← Todos los lugares</a>
          ${etiquetaTipo(lugar)}
          <h1>${lugar.nombre}</h1>
          <p class="lema">${lugar.lema}</p>
        </div>
      </header>
      <div class="resumen-caja">
        <div class="estado-ficha" data-estado="${lugar.slug}" data-forma="ficha" hidden></div>
        <dl class="resumen">
          <div><dt>Ingreso</dt><dd>${costo(lugar)}</dd></div>
          <div><dt>Desde Tingo María</dt><dd>${tiempo(lugar.minutos)}</dd></div>
          <div><dt>Por carretera</dt><dd>${distancia(ruta.metros)}</dd></div>
          <div><dt>A pie</dt><dd>${distancia(ruta.metros_pie)}</dd></div>
        </dl>
        <a class="boton" href="/lugar/${lugar.slug}#ruta">Ver la ruta</a>
      </div>

      <div class="bloque ficha-cuerpo">
        <section>
          <h2>Cómo es</h2>
          ${lugar.descripcion.map((p) => `<p>${p}</p>`).join('')}
          <p class="registro">${lugar.mincetur ? 'Inventariado por el MINCETUR.' : 'Aún no figura en el inventario del MINCETUR.'} Horario de atención por confirmar.</p>
        </section>
        <section>
          <h2>Ten en cuenta</h2>
          <ul class="consejos">${lugar.consejos.map((c) => `<li>${c}</li>`).join('')}</ul>
        </section>
        ${servicios.length ? `
        <section class="ancho">
          <h2>Qué hay en el lugar</h2>
          <ul class="servicios">${servicios.map((s) => `<li style="--color:${SERVICIOS[s.tipo].color}">${trazoSvg(SERVICIOS[s.tipo].trazo)}${s.es}</li>`).join('')}</ul>
        </section>` : ''}
      </div>

      ${lugar.fotos.length ? `
      <section class="bloque" aria-labelledby="titulo-fotos">
        <h2 id="titulo-fotos">Así se ve</h2>
        <div class="galeria">${lugar.fotos.map((f, i) => `
          <figure>
            <button type="button" data-foto="${i}" aria-label="Ver en grande: ${f.texto}">
              <img src="${f.chica}" alt="${f.texto}" width="${Math.min(640, f.ancho)}" height="${Math.round(f.alto * Math.min(640, f.ancho) / f.ancho)}" style="object-position:50% ${f.foco}%" loading="lazy" />
            </button>
            <figcaption>${f.texto}${f.autor ? `. Foto: ${f.autor}` : ''}</figcaption>
          </figure>`).join('')}
        </div>
        <dialog class="visor" aria-label="Foto en grande">
          <img alt="" />
          <p></p>
          <button type="button" class="cerrar" aria-label="Cerrar">✕</button>
        </dialog>
      </section>` : ''}

      <section class="bloque ruta" id="ruta" aria-labelledby="titulo-ruta">
        <h2 id="titulo-ruta">Cómo llegar</h2>
        <div class="ruta-caja">
          <div class="mapa-marco"><div class="mapa" aria-label="Mapa de la ruta a ${lugar.nombre}"></div></div>
          <div class="ruta-texto">
            <div class="ruta-botones">
              <button class="boton" type="button" data-accion="recorrer">Recorrer la ruta</button>
              <button class="boton claro" type="button" data-accion="ruta">Ruta completa</button>
              <button class="boton claro" type="button" data-accion="llegada">Ver la llegada</button>
              ${'geolocation' in navigator ? '<button class="boton claro" type="button" data-accion="desde-aqui">Desde mi ubicación</button>' : ''}
            </div>
            <div class="ruta-aviso" role="status" hidden></div>
            <ol class="pasos">${lugar.pasos.map((p) => `<li>${p}</li>`).join('')}</ol>
            <ul class="leyenda">
              <li><span class="linea"></span>En vehículo, ${distancia(ruta.metros)}</li>
              <li><span class="linea punteada"></span>A pie, ${distancia(ruta.metros_pie)}${ruta.aproximado ? '. Trazo aproximado: pregunta por el sendero al llegar' : ''}</li>
            </ul>
          </div>
        </div>
      </section>

      <section class="bloque" aria-labelledby="titulo-otros">
        <h2 id="titulo-otros">También cerca</h2>
        <div class="rejilla">${otros.map((l) => tarjeta(l, guia)).join('')}</div>
      </section>
    </article>
    ${PIE}`;

  // Las fotos se ven en grande en una ventana que se cierra con ✕, Esc o tocando fuera.
  const visor = sitio.querySelector<HTMLDialogElement>('.visor');
  if (visor) {
    sitio.querySelectorAll<HTMLButtonElement>('[data-foto]').forEach((b) => b.addEventListener('click', () => {
      const f = lugar.fotos[Number(b.dataset.foto)];
      const img = visor.querySelector('img')!;
      img.src = f.grande;
      img.alt = f.texto;
      visor.querySelector('p')!.textContent = f.texto;
      visor.showModal();
    }));
    visor.addEventListener('click', (e) => { if (e.target === visor || (e.target as HTMLElement).closest('.cerrar')) visor.close(); });
  }

  // El mapa pesa: se carga recién cuando la persona se acerca a esa parte de la página.
  const marco = sitio.querySelector<HTMLElement>('.mapa')!;
  const acciones = sitio.querySelector<HTMLElement>('.ruta-botones')!;
  let mapa: MapaGuia | undefined;
  let cerrada = false;
  const vigia = new IntersectionObserver(async ([entrada]) => {
    if (!entrada.isIntersecting) return;
    vigia.disconnect();
    const fija = { src: `/vistas/ruta-${lugar.slug}.webp`, alt: `Mapa de la ruta desde la Plaza de Armas de Tingo María hasta ${lugar.nombre}` };
    if (!hayWebGL2()) {
      marco.innerHTML = sinMapa(null, 'Sigue los pasos escritos.', fija);
      acciones.hidden = true;
      return;
    }
    try {
      const { crearMapa } = await import('./mapa');
      const nuevo = await crearMapa(marco, guia, { lugar });
      if (cerrada) nuevo.cerrar();
      else mapa = nuevo;
    } catch (error) {
      console.error(error);
      marco.innerHTML = sinMapa(error, 'Mientras tanto, sigue los pasos escritos.', fija);
      acciones.hidden = true;
    }
  }, { rootMargin: '600px' });
  vigia.observe(marco);
  const aviso = sitio.querySelector<HTMLElement>('.ruta-aviso')!;
  const decir = (html: string) => { aviso.hidden = !html; aviso.innerHTML = html; };
  const volver = '<button class="enlace" type="button" data-accion="desde-plaza">Volver a la ruta desde la Plaza de Armas</button>';

  /** Ruta desde donde está la persona; se calcula en el celular y la ubicación no sale de él. */
  async function desdeAqui(boton: HTMLButtonElement) {
    boton.disabled = true;
    try {
      decir('Buscando tu ubicación…');
      const { pedirUbicacion, rutaDesde } = await import('./ubicacion');
      const aqui = await pedirUbicacion();
      decir('Calculando la ruta…');
      const resultado = await rutaDesde(aqui, ruta.via.at(-1)!);
      if (cerrada) return;
      if (resultado.tipo === 'fuera') {
        mapa?.cambiarRuta(ruta.via, ruta.pie, 'Plaza de Armas');
        return decir(`Estás fuera de la zona del mapa (a ${distancia(resultado.distancia)} de la carretera más cercana). Te mostramos la ruta desde la Plaza de Armas de Tingo María.`);
      }
      if (resultado.tipo === 'sin-camino') {
        return decir('No encontramos un camino por carretera desde donde estás. Sigue la ruta desde la Plaza de Armas.');
      }
      const via = resultado.distanciaAVia > 15 ? [aqui, ...resultado.via] : resultado.via;
      mapa?.cambiarRuta(via, ruta.pie, 'Tú');
      decir(`<strong>Desde tu ubicación:</strong> ${distancia(resultado.metros + resultado.distanciaAVia)} por carretera y ${distancia(ruta.metros_pie)} a pie. Los pasos escritos son desde la Plaza de Armas. ${volver}`);
    } catch (error) {
      decir((error as Error).message || 'No se pudo calcular la ruta. Inténtalo de nuevo.');
    } finally {
      boton.disabled = false;
    }
  }

  const alPulsar = (evento: Event) => {
    const boton = (evento.target as HTMLElement).closest<HTMLButtonElement>('[data-accion]');
    const accion = boton?.dataset.accion;
    if (accion === 'recorrer') mapa?.recorrer();
    if (accion === 'ruta') mapa?.verRuta();
    if (accion === 'llegada') mapa?.acercar(lugar);
    if (accion === 'desde-aqui') desdeAqui(boton!);
    if (accion === 'desde-plaza') { mapa?.cambiarRuta(ruta.via, ruta.pie, 'Plaza de Armas'); decir(''); }
  };
  acciones.addEventListener('click', alPulsar);
  aviso.addEventListener('click', alPulsar);

  return {
    titulo: lugar.nombre,
    cerrar() {
      cerrada = true;
      vigia.disconnect();
      mapa?.cerrar();
    },
  };
}

const lejania = (a: Lugar, b: Lugar) => Math.hypot(a.lat - b.lat, a.lon - b.lon);
