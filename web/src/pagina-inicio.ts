import type { Pagina } from './main';
import { t } from './idioma';
import { costo, distancia, iconoSvg, nombreTipo, SERVICIOS, TIPOS, trazoSvg, type Guia, type Lugar, type Tipo } from './lugares';
import { animarPortada, portada } from './portada';
import { imagenChica, tarjeta } from './tarjeta';

const filtros = { tipo: '' as Tipo | '', libre: false }; // se conservan al volver de una ficha

/** Combinaciones que tienen sentido por cercanía. Los costos se suman de los datos. */
type Par = [es: string, en: string];
const tr = ([es, en]: Par) => t(es, en);

const PASEOS: { titulo: Par; lugares: string[]; porque: Par }[] = [
  {
    titulo: ['Dos lagunas vecinas', 'Two neighbouring lakes'], lugares: ['laguna-de-los-milagros', 'laguna-mistica'],
    porque: ['Comparten el mismo humedal y se entra por la misma carretera.', 'They share the same wetland and you reach both by the same road.'],
  },
  {
    titulo: ['Bosque y catarata', 'Forest and waterfall'], lugares: ['bosque-renaco', 'catarata-cachiyacu'],
    porque: ['El desvío a la catarata sale de Santa Lucía, donde está el bosque.', 'The turn-off to the waterfall starts in Santa Lucía, where the forest is.'],
  },
  {
    titulo: ['Bajo tierra y al agua', 'Underground, then into the water'], lugares: ['cueva-del-dios-eros', 'laguna-de-los-milagros'],
    porque: ['Primero la cueva, y después un baño en la laguna.', 'First the cave, then a swim in the lake.'],
  },
];

/** Lo que se registró en campo alrededor de la Laguna de los Milagros. */
const ACTIVIDADES: { tipo: string; titulo: Par; texto: Par }[] = [
  { tipo: 'nado', titulo: ['Nadar', 'Swim'], texto: ['En la zona señalada', 'In the marked area'] },
  { tipo: 'canopy', titulo: ['Lanzarte en canopy', 'Ride the zip line'], texto: ['Junto a la recepción 4', 'Next to reception 4'] },
  { tipo: 'restaurante', titulo: ['Comer en la orilla', 'Eat by the shore'], texto: ['Hay restaurantes junto al muelle', 'There are restaurants by the pier'] },
  { tipo: 'cuatrimotos', titulo: ['Subir a una cuatrimoto', 'Ride a quad bike'], texto: ['Pregunta en recepción', 'Ask at reception'] },
  { tipo: 'artesania', titulo: ['Llevarte artesanía', 'Take home crafts'], texto: ['Al lado de La Jungla', 'Next to La Jungla'] },
  { tipo: 'ninos', titulo: ['Ir con niños', 'Bring the children'], texto: ['Hay una zona para ellos', 'There is an area for them'] },
];

export function paginaInicio(sitio: HTMLElement, guia: Guia): Pagina {
  const { lugares, rutas } = guia;
  const tipos = (Object.keys(TIPOS) as Tipo[]).filter((t) => lugares.some((l) => l.tipo === t));
  const porDistancia = [...lugares].sort((a, b) => rutas[a.slug].metros - rutas[b.slug].metros);

  sitio.innerHTML = `
    ${portada(guia)}
    <section class="bloque" id="lugares" aria-labelledby="titulo-lugares">
      <div class="bloque-cabeza">
        <h2 id="titulo-lugares">${t('¿A dónde quieres ir?', 'Where do you want to go?')}</h2>
        <div class="filtros" role="group" aria-label="${t('Filtrar lugares', 'Filter places')}">
          <button type="button" data-tipo="">${t('Todos', 'All')}</button>
          ${tipos.map((tipo) => `<button type="button" data-tipo="${tipo}" style="--color:${TIPOS[tipo].color}">${iconoSvg(tipo)}${nombreTipo(tipo, true)}</button>`).join('')}
          <button type="button" data-libre>${t('Ingreso libre', 'Free entry')}</button>
        </div>
      </div>
      <div class="rejilla" aria-live="polite"></div>
    </section>

    <section class="bloque">
      <div class="franja kilometros">
        <h2>${t('De la Plaza de Armas a cada lugar', 'From the Plaza de Armas to each place')}</h2>
        <p>${t('Distancia por carretera desde Tingo María.', 'Road distance from Tingo María.')}</p>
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
      <h2 id="titulo-paseos">${t('Paseos que combinan bien', 'Trips that go well together')}</h2>
      <div class="paseos">${PASEOS.map((p) => paseo(p, lugares)).join('')}</div>
    </section>

    <section class="bloque actividades" aria-labelledby="titulo-actividades">
      <div class="actividades-cabeza">
        <h2 id="titulo-actividades">${t('Más que mirar la laguna', 'More than looking at the lake')}</h2>
        <p>${t('La Laguna de los Milagros es el lugar con más servicios del distrito.', 'Laguna de los Milagros is the place with the most services in the district.')}</p>
        <a class="boton" href="/lugar/laguna-de-los-milagros">${t('Conocer la laguna', 'See the lake')}</a>
      </div>
      <ul>
        ${ACTIVIDADES.map((a) => `<li style="--color:${SERVICIOS[a.tipo].color}">${trazoSvg(SERVICIOS[a.tipo].trazo)}<h3>${tr(a.titulo)}</h3><p>${tr(a.texto)}</p></li>`).join('')}
      </ul>
    </section>

    <section class="bloque">
      <div class="invitacion">
        <img src="/vistas/mapa.webp" alt="" width="1600" height="900" loading="lazy" />
        <div>
          <h2>${t('Míralo en 3D antes de ir', 'See it in 3D before you go')}</h2>
          <p>${t('Con el relieve, los caminos y las casas del distrito. Acércate, gíralo y vuela sobre la ruta hasta cada lugar.', 'With the hills, roads and houses of the district. Zoom in, turn it and fly along the route to each place.')}</p>
          <a class="boton" href="/mapa">${t('Abrir el mapa 3D', 'Open the 3D map')}</a>
        </div>
      </div>
    </section>

    <section class="bloque" aria-labelledby="titulo-antes">
      <h2 id="titulo-antes">${t('Antes de salir', 'Before you set off')}</h2>
      <ul class="notas">
        <li><h3>${t('Los tiempos', 'Travel times')}</h3><p>${t('Se cuentan desde la Plaza de Armas de Tingo María, en colectivo más la caminata final. Son estimados.', 'They are counted from the Plaza de Armas in Tingo María, by shared taxi (colectivo) plus the final walk. They are estimates.')}</p></li>
        <li><h3>${t('Sin señal', 'No signal')}</h3><p>${t('Después de la primera visita, la guía y el mapa quedan guardados en tu celular y abren sin internet.', 'After your first visit, the guide and the map are saved on your phone and open without internet.')}</p></li>
        <li><h3>${t('Lluvias', 'Rain')}</h3><p>${t('Los caminos y el nivel de las lagunas cambian con las lluvias. Pregunta cómo está la vía antes de partir.', 'Rain changes the roads and the water level of the lakes. Ask about the road before you leave.')}</p></li>
      </ul>
    </section>
    ${pie()}`;

  const rejilla = sitio.querySelector('.rejilla')!;
  const botones = [...sitio.querySelectorAll<HTMLButtonElement>('.filtros button')];
  const pasa = (l: Lugar) => (!filtros.tipo || l.tipo === filtros.tipo) && (!filtros.libre || !l.costo);

  function pintar() {
    const visibles = lugares.filter(pasa);
    rejilla.classList.toggle('completa', visibles.length === lugares.length);
    rejilla.innerHTML = visibles.map((l) => tarjeta(l, guia)).join('')
      || `<p class="vacio">${t('Ningún lugar de ingreso libre es de este tipo. Prueba con otro filtro.', 'No free-entry place is of this type. Try another filter.')}</p>`;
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
  return { titulo: t('Guía turística', 'Tourist guide'), cerrar: animarPortada(sitio, guia) };
}

function paseo({ titulo, lugares: slugs, porque }: (typeof PASEOS)[number], lugares: Lugar[]) {
  const paradas = slugs.map((s) => lugares.find((l) => l.slug === s)!);
  const total = paradas.reduce((suma, l) => suma + l.costo, 0);
  return `
    <article class="paseo">
      <div class="paseo-fotos">${paradas.map((l) => imagenChica(l)).join('')}</div>
      <h3>${tr(titulo)}</h3>
      <p>${tr(porque)}</p>
      <ul>${paradas.map((l) => `<li><a href="/lugar/${l.slug}">${l.nombre}</a><span>${costo(l)}</span></li>`).join('')}</ul>
      <p class="total">${total ? t(`<b>S/ ${total}</b> en ingresos por persona`, `<b>S/ ${total}</b> in entry fees per person`) : t('<b>Sin costo</b> de ingreso', '<b>No</b> entry fee')}</p>
    </article>`;
}

export const pie = () => `
  <footer class="pie">
    <p class="pie-marca">Pueblo Nuevo</p>
    <p><strong>${t('Municipalidad Distrital de Pueblo Nuevo', 'District Municipality of Pueblo Nuevo')}</strong><br />Leoncio Prado, Huánuco, ${t('Perú', 'Peru')}<br /><a class="pie-acceso" href="/admin">${t('Acceso municipal', 'Municipal staff')}</a></p>
    <p>${t('Las vistas de fondo son ilustraciones hechas con el mapa 3D de esta guía; las marcadas «Foto real» son fotos de los lugares.', 'The background views are illustrations made with this guide\'s 3D map; those marked “Real photo” are photos of the places.')} ${t('Mapa', 'Map')} © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>, ${t('suelo', 'land cover')} © <a href="https://esa-worldcover.org" target="_blank" rel="noopener">ESA WorldCover 2021</a>, ${t('relieve de', 'elevation from')} <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Terrain Tiles</a>. ${t('Contiene datos Copernicus Sentinel 2026.', 'Contains Copernicus Sentinel data 2026.')}</p>
  </footer>`;
