// Idioma de la guía (RF-12): español o inglés. Los nombres de los lugares no se traducen.
// Se recuerda la elección; la primera vez se usa inglés solo si el navegador está en inglés.
import type { Foto, Lugar } from './lugares';

export type Idioma = 'es' | 'en';
const GUARDADO = 'guia-idioma';

function inicial(): Idioma {
  try {
    const guardado = localStorage.getItem(GUARDADO);
    if (guardado === 'es' || guardado === 'en') return guardado;
  } catch { /* sin almacenamiento: se decide por el navegador */ }
  return /^en\b/i.test(navigator.language) ? 'en' : 'es';
}

export let idioma: Idioma = inicial();

/** El texto en el idioma elegido. */
export const t = (es: string, en: string) => (idioma === 'en' ? en : es);
/** Formato de fechas y números. */
export const regional = () => (idioma === 'en' ? 'en-US' : 'es-PE');

/** Lema, descripción, pasos y consejos del lugar; si falta la traducción, en español. */
export const textos = (l: Lugar) => (idioma === 'en' && l.en ? l.en : l);
export const textoFoto = (f: Foto) => (idioma === 'en' && f.textoEn ? f.textoEn : f.texto);

/** Cambia el texto fijo de la página (el que lleva data-en) y avisa para volver a dibujar el resto. */
export function aplicarIdioma() {
  document.documentElement.lang = idioma;
  for (const el of document.querySelectorAll<HTMLElement>('[data-en]')) {
    el.dataset.es ??= el.textContent ?? '';
    el.textContent = idioma === 'en' ? el.dataset.en! : el.dataset.es;
  }
}

export function cambiarIdioma(nuevo: Idioma) {
  idioma = nuevo;
  try { localStorage.setItem(GUARDADO, nuevo); } catch { /* se usa solo en esta visita */ }
  aplicarIdioma();
  dispatchEvent(new Event('idioma'));
}
