import type { Pagina } from './main';
import type { MapaGuia } from './mapa';
import { costo, hayWebGL2, sinMapa, tiempo, type Guia } from './lugares';
import { etiquetaTipo, imagenChica } from './tarjeta';

export function paginaMapa(sitio: HTMLElement, guia: Guia): Pagina {
  sitio.innerHTML = `
    <h1 class="oculto">Mapa 3D de Pueblo Nuevo</h1>
    <div class="mapa-marco"><div class="mapa" aria-label="Mapa de Pueblo Nuevo"></div></div>
    <aside class="globo" hidden></aside>`;
  const globo = sitio.querySelector<HTMLElement>('.globo')!;
  const marco = sitio.querySelector<HTMLElement>('.mapa')!;
  let mapa: MapaGuia | undefined;
  let cerrada = false;

  const fija = { src: '/vistas/mapa-lugares.webp', alta: '/vistas/mapa-lugares-alta.webp', alt: 'Vista general de Pueblo Nuevo con sus cinco lugares turísticos' };
  const lista = '<a href="/#lugares">Ver la lista de lugares</a>';
  if (!hayWebGL2()) {
    marco.innerHTML = sinMapa(null, lista, fija);
    return { titulo: 'Mapa 3D' };
  }

  import('./mapa')
    .then(({ crearMapa }) => crearMapa(marco, guia, {
      alTocar(lugar) {
        globo.hidden = false;
        globo.innerHTML = `
          ${imagenChica(lugar, '')}
          <div>
            ${etiquetaTipo(lugar)}
            <h2>${lugar.nombre}</h2>
            <p class="globo-estado" data-estado="${lugar.slug}" hidden></p>
            <p>${lugar.costo ? costo(lugar) : 'Ingreso libre'} · ${tiempo(lugar.minutos)} desde Tingo María</p>
            <div class="acciones">
              <a class="boton" href="/lugar/${lugar.slug}">Ver el lugar</a>
              <a class="boton claro" href="/lugar/${lugar.slug}#ruta">Ruta</a>
            </div>
          </div>
          <button class="cerrar" type="button" aria-label="Cerrar">×</button>`;
        globo.querySelector('.cerrar')!.addEventListener('click', () => (globo.hidden = true));
      },
      alVerTodo: () => (globo.hidden = true),
    }))
    .then((nuevo) => {
      if (cerrada) nuevo.cerrar();
      else mapa = nuevo;
    })
    .catch((error) => {
      console.error(error);
      marco.innerHTML = sinMapa(error, lista, fija);
    });

  return { titulo: 'Mapa 3D', cerrar() { cerrada = true; mapa?.cerrar(); } };
}
