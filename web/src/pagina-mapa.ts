import type { Pagina } from './main';
import type { MapaGuia } from './mapa';
import { costo, tiempo, type Guia } from './lugares';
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

  import('./mapa')
    .then(({ crearMapa }) => crearMapa(marco, guia, {
      alTocar(lugar) {
        globo.hidden = false;
        globo.innerHTML = `
          ${imagenChica(lugar, '')}
          <div>
            ${etiquetaTipo(lugar)}
            <h2>${lugar.nombre}</h2>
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
      marco.innerHTML = '<p class="sin-mapa">Este equipo no puede mostrar el mapa. <a href="/#lugares">Ver la lista de lugares</a></p>';
    });

  return { titulo: 'Mapa 3D', cerrar() { cerrada = true; mapa?.cerrar(); } };
}
