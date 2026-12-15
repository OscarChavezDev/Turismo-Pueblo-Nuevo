import type { Pagina } from './main';
import { costo, distancia, iconoSvg, SERVICIOS, TIPOS, trazoSvg, type Guia, type Lugar, type Tipo } from './lugares';
import { animarPortada, portada } from './portada';
import { imagenChica, tarjeta } from './tarjeta';

const filtros = { tipo: '' as Tipo | '', libre: false }; // se conservan al volver de una ficha

/** Combinaciones que tienen sentido por cercanía. Los costos se suman de los datos. */
const PASEOS = [
  { titulo: 'Dos lagunas vecinas', lugares: ['laguna-de-los-milagros', 'laguna-mistica'], porque: 'Comparten el mismo humedal y se entra por la misma carretera.' },
  { titulo: 'Bosque y catarata', lugares: ['bosque-renaco', 'catarata-cachiyacu'], porque: 'El desvío a la catarata sale de Santa Lucía, donde está el bosque.' },
  { titulo: 'Bajo tierra y al agua', lugares: ['cueva-del-dios-eros', 'laguna-de-los-milagros'], porque: 'Primero la cueva, y después un baño en la laguna.' },
];

/** Lo que se registró en campo alrededor de la Laguna de los Milagros. */
const ACTIVIDADES = [
  { tipo: 'nado', titulo: 'Nadar', texto: 'En la zona señalada' },
  { tipo: 'canopy', titulo: 'Lanzarte en canopy', texto: 'Junto a la recepción 4' },
  { tipo: 'restaurante', titulo: 'Comer en la orilla', texto: 'Hay restaurantes junto al muelle' },
  { tipo: 'cuatrimotos', titulo: 'Subir a una cuatrimoto', texto: 'Pregunta en recepción' },
  { tipo: 'artesania', titulo: 'Llevarte artesanía', texto: 'Al lado de La Jungla' },
  { tipo: 'ninos', titulo: 'Ir con niños', texto: 'Hay una zona para ellos' },
];

export function paginaInicio(sitio: HTMLElement, guia: Guia): Pagina {
  const { lugares, rutas } = guia;
  const tipos = (Object.keys(TIPOS) as Tipo[]).filter((t) => lugares.some((l) => l.tipo === t));
  const porDistancia = [...lugares].sort((a, b) => rutas[a.slug].metros - rutas[b.slug].metros);

  sitio.innerHTML = `
    ${portada(guia)}
    <section class="bloque" id="lugares" aria-labelledby="titulo-lugares">
      <div class="bloque-cabeza">
        <h2 id="titulo-lugares">¿A dónde quieres ir?</h2>
        <div class="filtros" role="group" aria-label="Filtrar lugares">
          <button type="button" data-tipo="">Todos</button>
          ${tipos.map((t) => `<button type="button" data-tipo="${t}" style="--color:${TIPOS[t].color}">${iconoSvg(t)}${TIPOS[t].nombre}s</button>`).join('')}
          <button type="button" data-libre>Ingreso libre</button>
        </div>
      </div>
      <div class="rejilla" aria-live="polite"></div>
    </section>

    <section class="bloque">
      <div class="franja kilometros">
        <h2>De la Plaza de Armas a cada lugar</h2>
        <p>Distancia por carretera desde Tingo María.</p>
        <ol>
          <li class="partida"><b>0 km</b><span>Plaza de Armas</span></li>
          ${porDistancia.map((l) => `
            <li style="--color:${TIPOS[l.tipo].color}">
              <a href="/lugar/${l.slug}#ruta"><i>${iconoSvg(l.tipo)}</i><b>${distancia(rutas[l.slug].metros)}</b><span>${l.nombre}</span></a>
            </li>`).join('')}
        </ol>
      </div>
    </section>

    <section class="bloque" aria-labelledby="titulo-paseos">
      <h2 id="titulo-paseos">Paseos que combinan bien</h2>
      <div class="paseos">${PASEOS.map((p) => paseo(p, lugares)).join('')}</div>
    </section>

    <section class="bloque actividades" aria-labelledby="titulo-actividades">
      <div class="actividades-cabeza">
        <h2 id="titulo-actividades">Más que mirar la laguna</h2>
        <p>La Laguna de los Milagros es el lugar con más servicios del distrito.</p>
        <a class="boton" href="/lugar/laguna-de-los-milagros">Conocer la laguna</a>
      </div>
      <ul>
        ${ACTIVIDADES.map((a) => `<li style="--color:${SERVICIOS[a.tipo].color}">${trazoSvg(SERVICIOS[a.tipo].trazo)}<h3>${a.titulo}</h3><p>${a.texto}</p></li>`).join('')}
      </ul>
    </section>

    <section class="bloque">
      <div class="invitacion">
        <img src="/vistas/mapa.webp" alt="" width="1600" height="900" loading="lazy" />
        <div>
          <h2>Míralo en 3D antes de ir</h2>
          <p>Con el relieve, los caminos y las casas del distrito. Acércate, gíralo y vuela sobre la ruta hasta cada lugar.</p>
          <a class="boton" href="/mapa">Abrir el mapa 3D</a>
        </div>
      </div>
    </section>

    <section class="bloque" aria-labelledby="titulo-antes">
      <h2 id="titulo-antes">Antes de salir</h2>
      <ul class="notas">
        <li><h3>Los tiempos</h3><p>Se cuentan desde la Plaza de Armas de Tingo María, en colectivo más la caminata final. Son estimados.</p></li>
        <li><h3>Sin señal</h3><p>Después de la primera visita, la guía y el mapa quedan guardados en tu celular y abren sin internet.</p></li>
        <li><h3>Lluvias</h3><p>Los caminos y el nivel de las lagunas cambian con las lluvias. Pregunta cómo está la vía antes de partir.</p></li>
      </ul>
    </section>
    ${PIE}`;

  const rejilla = sitio.querySelector('.rejilla')!;
  const botones = [...sitio.querySelectorAll<HTMLButtonElement>('.filtros button')];
  const pasa = (l: Lugar) => (!filtros.tipo || l.tipo === filtros.tipo) && (!filtros.libre || !l.costo);

  function pintar() {
    const visibles = lugares.filter(pasa);
    rejilla.classList.toggle('completa', visibles.length === lugares.length);
    rejilla.innerHTML = visibles.map((l) => tarjeta(l, guia)).join('')
      || '<p class="vacio">Ningún lugar de ingreso libre es de este tipo. Prueba con otro filtro.</p>';
    for (const b of botones) {
      b.setAttribute('aria-pressed', String('libre' in b.dataset ? filtros.libre : b.dataset.tipo === filtros.tipo));
    }
  }
  for (const b of botones) {
    b.addEventListener('click', () => {
      if ('libre' in b.dataset) filtros.libre = !filtros.libre;
      else {
        filtros.tipo = b.dataset.tipo as Tipo | '';
        if (!filtros.tipo) filtros.libre = false;
      }
      pintar();
    });
  }
  pintar();
  return { titulo: 'Guía turística', cerrar: animarPortada(sitio, guia) };
}

function paseo({ titulo, lugares: slugs, porque }: (typeof PASEOS)[number], lugares: Lugar[]) {
  const paradas = slugs.map((s) => lugares.find((l) => l.slug === s)!);
  const total = paradas.reduce((suma, l) => suma + l.costo, 0);
  return `
    <article class="paseo">
      <div class="paseo-fotos">${paradas.map((l) => imagenChica(l)).join('')}</div>
      <h3>${titulo}</h3>
      <p>${porque}</p>
      <ul>${paradas.map((l) => `<li><a href="/lugar/${l.slug}">${l.nombre}</a><span>${costo(l)}</span></li>`).join('')}</ul>
      <p class="total">${total ? `<b>S/ ${total}</b> en ingresos por persona` : '<b>Sin costo</b> de ingreso'}</p>
    </article>`;
}

export const PIE = `
  <footer class="pie">
    <p class="pie-marca">Pueblo Nuevo</p>
    <p><strong>Municipalidad Distrital de Pueblo Nuevo</strong><br />Leoncio Prado, Huánuco, Perú<br /><a class="pie-acceso" href="/admin">Acceso municipal</a></p>
    <p>Las vistas de fondo son ilustraciones hechas con el mapa 3D de esta guía; las marcadas «Foto real» son fotos de los lugares. Mapa © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>, suelo © <a href="https://esa-worldcover.org" target="_blank" rel="noopener">ESA WorldCover 2021</a>, relieve de <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Terrain Tiles</a>. Contiene datos Copernicus Sentinel 2026.</p>
  </footer>`;
