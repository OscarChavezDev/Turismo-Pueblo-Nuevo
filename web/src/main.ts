import '@fontsource/figtree/latin-400.css';
import '@fontsource/figtree/latin-700.css';
import '@fontsource/gabarito/latin-600.css';
import '@fontsource/gabarito/latin-800.css';
import '@fontsource/gabarito/latin-900.css';
import './estilos.css';

import { cargarGuia, type Guia } from './lugares';
import { paginaInicio } from './pagina-inicio';
import { paginaLugar } from './pagina-lugar';
import { paginaMapa } from './pagina-mapa';
import { paginaAdmin } from './pagina-admin';
import { paginaQr } from './pagina-qr';
import { vigilarEstado } from './estado';

/** Lo que devuelve cada página: su título y, si hace falta, cómo cerrarla. */
export interface Pagina { titulo: string; cerrar?: () => void }

const contenido = document.getElementById('contenido')!;
const estado = document.getElementById('estado')!;
let actual: Pagina | undefined;

export function avisar(texto: string, segundos = 0) {
  estado.textContent = texto;
  estado.hidden = false;
  if (segundos) setTimeout(() => (estado.hidden = true), segundos * 1000);
}

function mostrar(guia: Guia) {
  actual?.cerrar?.();
  contenido.replaceChildren();
  const [, seccion, slug] = location.pathname.split('/');
  const lugar = seccion === 'lugar' && guia.lugares.find((l) => l.slug === slug);
  document.body.classList.toggle('con-mapa', seccion === 'mapa');
  document.body.classList.toggle('con-portada', !['mapa', 'admin', 'qr'].includes(seccion)); // la cabecera va sobre la imagen
  actual = lugar ? paginaLugar(contenido, guia, lugar)
    : seccion === 'mapa' ? paginaMapa(contenido, guia)
      : seccion === 'admin' ? paginaAdmin(contenido, guia)
        : seccion === 'qr' ? paginaQr(contenido, guia)
      : paginaInicio(contenido, guia);
  document.title = `${actual.titulo} · Pueblo Nuevo`;
}

function navegacion(guia: Guia) {
  const alBajar = () => document.body.classList.toggle('abajo', scrollY > 40);
  addEventListener('scroll', alBajar, { passive: true });
  const conTransicion = (cambio: () => void) =>
    'startViewTransition' in document && !matchMedia('(prefers-reduced-motion: reduce)').matches
      ? document.startViewTransition(cambio)
      : cambio();
  const bajarA = (ancla: string) => {
    if (ancla) document.getElementById(ancla.slice(1))?.scrollIntoView();
    else scrollTo(0, 0);
  };

  let ruta = location.pathname;
  document.addEventListener('click', (evento) => {
    const enlace = (evento.target as Element).closest<HTMLAnchorElement>('a[href^="/"]');
    if (!enlace || evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.button) return;
    evento.preventDefault();
    const destino = new URL(enlace.href);
    history.replaceState({ alto: scrollY }, '');
    history.pushState({}, '', destino);
    if (destino.pathname === ruta) return bajarA(destino.hash);
    ruta = destino.pathname;
    conTransicion(() => {
      mostrar(guia);
      contenido.focus({ preventScroll: true });
      bajarA(destino.hash);
    });
  });
  addEventListener('popstate', (evento) => {
    if (location.pathname === ruta) return;
    ruta = location.pathname;
    conTransicion(() => {
      mostrar(guia);
      scrollTo(0, evento.state?.alto ?? 0);
    });
  });
  history.scrollRestoration = 'manual';
  mostrar(guia);
  if (location.hash) bajarA(location.hash);
}

async function guardarParaSinSenal() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const yaGuardada = Boolean(navigator.serviceWorker.controller);
  const registro = await navigator.serviceWorker.register('/sw.js');
  // Si ya había una versión nueva descargada, se pasa a ella al abrir la página.
  if (yaGuardada && registro.waiting) {
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    registro.waiting.postMessage('activar');
    return;
  }
  await navigator.serviceWorker.ready;
  if (!yaGuardada) return avisar('Guía guardada: ya puedes usarla sin señal.', 6);
}

// Tras publicar una versión nueva, una página abierta con la anterior puede pedir un archivo
// que ya no existe (por ejemplo, el del mapa): se recarga una vez para tomar la versión nueva.
addEventListener('vite:preloadError', (evento) => {
  const ultima = Number(sessionStorage.getItem('recarga') ?? 0);
  if (Date.now() - ultima < 60_000) return; // ya se intentó hace poco: no entrar en un ciclo
  sessionStorage.setItem('recarga', String(Date.now()));
  evento.preventDefault();
  location.reload();
});

vigilarEstado(contenido);
cargarGuia().then(navegacion).catch((error) => {
  console.error(error);
  avisar('No se pudo cargar la guía. Revisa tu conexión y vuelve a intentarlo.');
});
guardarParaSinSenal().catch(console.error);
