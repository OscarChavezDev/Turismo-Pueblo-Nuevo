import { t, textos } from './idioma';
import { costo, distancia, tiempo, TIPOS, type Guia } from './lugares';
import { fotoReal, imagen, imagenChica } from './tarjeta';

const SEGUNDOS = 7;

export const portada = ({ lugares }: Guia) => `
  <section class="portada" aria-label="${t('Lugares destacados', 'Featured places')}">
    <div class="escenas">
      ${lugares.map((l, i) => `<div class="escena">${i ? '' : imagen(l, '', 'fetchpriority="high"')}</div>`).join('')}
    </div>
    <div class="portada-texto">
      <h1>${t('Pueblo Nuevo, la selva a 30 minutos de Tingo María', 'Pueblo Nuevo, the rainforest 30 minutes from Tingo María')}</h1>
      <div class="portada-lugar"></div>
    </div>
    <div class="portada-foto"></div>
    <div class="selector" role="group" aria-label="${t('Elegir lugar', 'Choose a place')}">
      ${lugares.map((l) => `
        <button type="button" class="miniatura" style="--color:${TIPOS[l.tipo].color}">
          ${imagenChica(l, '')}
          <span>${l.nombre}</span>
        </button>`).join('')}
      <button type="button" class="pausa"></button>
    </div>
  </section>`;

/** Pasa de un lugar a otro a pantalla completa; se detiene en cuanto la persona elige uno. */
export function animarPortada(sitio: HTMLElement, { lugares, rutas }: Guia) {
  const escenas = [...sitio.querySelectorAll<HTMLElement>('.escena')];
  const texto = sitio.querySelector<HTMLElement>('.portada-lugar')!;
  const selector = sitio.querySelector<HTMLElement>('.selector')!;
  const botones = [...sitio.querySelectorAll<HTMLButtonElement>('.miniatura')];
  const pausa = sitio.querySelector<HTMLButtonElement>('.pausa')!;
  const foto = sitio.querySelector<HTMLElement>('.portada-foto')!;
  selector.style.setProperty('--segundos', `${SEGUNDOS}s`);
  let actual = 0;
  let reloj = 0;

  const preparar = (i: number) => {
    const escena = escenas[i % escenas.length];
    if (!escena.childElementCount) escena.innerHTML = imagen(lugares[i % lugares.length]);
    return escena.querySelector('img')!;
  };

  async function ver(i: number) {
    actual = i;
    await preparar(i).decode().catch(() => {});
    if (actual !== i) return; // mientras cargaba se eligió otro
    const l = lugares[i];
    escenas.forEach((e, k) => e.classList.toggle('activa', k === i));
    botones.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
    if (selector.scrollWidth > selector.clientWidth) selector.scrollTo({ left: botones[i].offsetLeft - 16, behavior: 'smooth' });
    texto.innerHTML = `
      <p class="portada-nombre">${l.nombre}</p>
      <p class="portada-lema">${textos(l).lema}</p>
      <p class="portada-estado" data-estado="${l.slug}" hidden></p>
      <ul class="portada-datos">
        <li>${l.costo ? t(`${costo(l)} por persona`, `${costo(l)} per person`) : t('Ingreso libre', 'Free entry')}</li>
        <li>${t(`${tiempo(l.minutos)} de viaje`, `${tiempo(l.minutos)} trip`)}</li>
        <li>${distancia(rutas[l.slug].metros)}</li>
      </ul>
      <div class="acciones">
        <a class="boton" href="/lugar/${l.slug}">${t('Conocer el lugar', 'See the place')}</a>
        <a class="boton cristal" href="/lugar/${l.slug}#ruta">${t('Cómo llegar', 'How to get there')}</a>
      </div>`;
    foto.innerHTML = fotoReal(l);
    preparar(i + 1);
  }

  function automatico(si: boolean) {
    clearInterval(reloj);
    selector.classList.toggle('andando', si);
    pausa.classList.toggle('detenida', !si);
    pausa.setAttribute('aria-label', si ? t('Pausar el cambio automático', 'Pause the slideshow') : t('Reanudar el cambio automático', 'Resume the slideshow'));
    if (si) {
      reloj = window.setInterval(() => {
        if (!document.hidden && scrollY < innerHeight) ver((actual + 1) % lugares.length);
      }, SEGUNDOS * 1000);
    }
  }

  botones.forEach((b, i) => b.addEventListener('click', () => { automatico(false); ver(i); }));
  pausa.addEventListener('click', () => automatico(pausa.classList.contains('detenida')));
  ver(0);
  automatico(!matchMedia('(prefers-reduced-motion: reduce)').matches);
  return () => clearInterval(reloj);
}
