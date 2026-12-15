import { t, textoFoto, textos } from './idioma';
import { costo, distancia, iconoSvg, nombreTipo, tiempo, TIPOS, type Guia, type Lugar } from './lugares';

/** Imagen chica del lugar: su foto real o, si aún no hay, la ilustración. */
export const imagenChica = (l: Lugar, extra = 'loading="lazy"') => {
  const f = l.fotos[0];
  return f
    ? `<img src="${f.chica}" alt="" width="${Math.min(640, f.ancho)}" height="${Math.round(f.alto * Math.min(640, f.ancho) / f.ancho)}" style="object-position:50% ${f.foco}%" ${extra} />`
    : `<img src="/vistas/${l.slug}.webp" alt="" width="1920" height="1080" ${extra} />`;
};

/** Foto real enmarcada sobre la ilustración, en la portada y en la cabecera de la ficha. */
export const fotoReal = (l: Lugar) => {
  const f = l.fotos[0];
  return f ? `
  <figure class="foto-real">
    <img src="${f.chica}" alt="${textoFoto(f)}" width="${f.ancho}" height="${f.alto}" style="object-position:50% ${f.foco}%" />
    <figcaption>${t('Foto real', 'Real photo')}</figcaption>
  </figure>` : '';
};

export const etiquetaTipo = (l: Lugar) =>
  `<span class="tipo" style="--color:${TIPOS[l.tipo].color}">${iconoSvg(l.tipo)}${nombreTipo(l.tipo)}</span>`;

/** Imagen de un lugar: horizontal en pantallas anchas y vertical en celulares. */
export const imagen = (l: Lugar, alt = '', extra = '') => `
  <picture>
    <source media="(max-aspect-ratio: 4/5)" srcset="/vistas/${l.slug}-alta.webp" />
    <img src="/vistas/${l.slug}.webp" alt="${alt}" ${extra} />
  </picture>`;

export const tarjeta = (l: Lugar, guia: Guia) => `
  <a class="tarjeta" href="/lugar/${l.slug}">
    ${imagenChica(l)}
    ${etiquetaTipo(l)}
    <span class="chip-estado" data-estado="${l.slug}" hidden></span>
    <div class="tarjeta-texto">
      <h3>${l.nombre}</h3>
      <p>${textos(l).lema}</p>
      <ul class="datos">
        <li>${costo(l)}</li>
        <li>${tiempo(l.minutos)}</li>
        <li>${distancia(guia.rutas[l.slug].metros)}</li>
      </ul>
    </div>
  </a>`;
