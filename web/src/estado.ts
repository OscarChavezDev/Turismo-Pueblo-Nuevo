// Estado de cada lugar (apto, con aviso, sin confirmar), según docs/02-diseno.md, sección 5.
// Se pide al servidor y se guarda una copia: sin señal, la guía muestra la última con su fecha.

import { idioma, regional, t } from './idioma';

export type Nivel = 'info' | 'precaucion' | 'cerrado';
export interface Aviso { id: number; nivel: Nivel; texto: string; textoEn: string | null; inicio: string; fin: string | null }
export interface EstadoLugar { estado: 'apto' | 'aviso' | 'sin-confirmar'; confirmado: string | null; avisos: Aviso[] }
export interface Estado { revisado: string; plazoDias: number; lugares: Record<string, EstadoLugar> }

const COPIA = 'guia-estado';
const DIA = 24 * 3600_000;
const ZONA = 'America/Lima';

let actual: { datos: Estado; copia: boolean } | null = (() => {
  try {
    const texto = localStorage.getItem(COPIA);
    return texto ? { datos: JSON.parse(texto) as Estado, copia: true } : null;
  } catch {
    return null;
  }
})();
let version = 0;

export const NIVELES: Record<Nivel, string> = { info: 'Aviso', precaucion: 'Precaución', cerrado: 'Cerrado por ahora' };
const NIVELES_EN: Record<Nivel, string> = { info: 'Notice', precaucion: 'Caution', cerrado: 'Closed for now' };

/** Guarda un estado recién llegado del servidor y vuelve a dibujar lo que está en pantalla. */
export function guardarEstado(datos: Estado) {
  actual = { datos, copia: false };
  version++;
  try { localStorage.setItem(COPIA, JSON.stringify(datos)); } catch { /* sin espacio: se usa solo en memoria */ }
  pintarEstado(document);
}

export async function pedirEstado() {
  try {
    // Render gratis puede tardar en despertar: se espera, pero mientras tanto se ve la copia.
    const respuesta = await fetch('/api/estado', { cache: 'no-store', signal: AbortSignal.timeout(70_000) });
    if (!respuesta.ok) throw new Error(String(respuesta.status));
    guardarEstado(await respuesta.json());
  } catch {
    // Sin conexión o servidor caído: se queda la última copia.
  }
}

/**
 * El estado tal como corresponde ahora. Si la copia es vieja, lo que ya venció cuenta como
 * vencido: avisos con fecha de fin pasada y confirmaciones de hace más de 3 días.
 */
export function estadoDe(slug: string): EstadoLugar | undefined {
  const e = actual?.datos.lugares[slug];
  if (!e) return undefined;
  const ahora = Date.now();
  const avisos = e.avisos.filter((a) => !a.fin || Date.parse(a.fin) > ahora);
  const vigente = e.confirmado !== null && ahora - Date.parse(e.confirmado) <= actual!.datos.plazoDias * DIA;
  return { ...e, avisos, estado: avisos.length ? 'aviso' : vigente ? 'apto' : 'sin-confirmar' };
}

const fecha = (iso: string, conHora = false) => new Intl.DateTimeFormat(regional(), {
  timeZone: ZONA, day: 'numeric', month: 'long', ...(conHora ? { hour: 'numeric', minute: '2-digit' } : {}),
}).format(new Date(iso));

/** «hoy», «ayer» o «hace 3 días», contando días de calendario en Perú. */
export function haceCuanto(iso: string) {
  const dia = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(d);
  const dias = Math.round((Date.parse(dia(new Date())) - Date.parse(dia(new Date(iso)))) / DIA);
  return dias <= 0 ? t('hoy', 'today') : dias === 1 ? t('ayer', 'yesterday') : t(`hace ${dias} días`, `${dias} days ago`);
}

export const escapar = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Etiqueta corta para tarjetas, portada y mapa. */
export function etiquetaEstado(e: EstadoLugar) {
  const peor = e.avisos.some((a) => a.nivel === 'cerrado') ? 'cerrado' : e.avisos.length ? 'aviso' : e.estado;
  const texto = (idioma === 'en'
    ? { apto: 'Open', aviso: 'Notice', cerrado: 'Closed for now', 'sin-confirmar': 'Not confirmed' }
    : { apto: 'Apto', aviso: 'Con aviso', cerrado: 'Cerrado por ahora', 'sin-confirmar': 'Sin confirmar' })[peor];
  return `<span class="sello sello-${peor}">${texto}</span>`;
}

export function avisoHtml(a: Aviso) {
  return `
    <div class="aviso aviso-${a.nivel}" role="note">
      <strong>${idioma === 'en' ? NIVELES_EN[a.nivel] : NIVELES[a.nivel]}</strong>
      <p>${escapar(idioma === 'en' && a.textoEn ? a.textoEn : a.texto)}</p>
      <small>${t(`Publicado el ${fecha(a.inicio)}`, `Posted ${fecha(a.inicio)}`)}${a.fin ? t(` · hasta el ${fecha(a.fin)}`, ` · until ${fecha(a.fin)}`) : ''}</small>
    </div>`;
}

/** Bloque completo de la ficha: estado, fecha de confirmación y avisos (antes del botón de ruta). */
function fichaHtml(e: EstadoLugar) {
  const linea = e.estado === 'sin-confirmar'
    ? t(`Sin confirmar${e.confirmado ? ` desde el ${fecha(e.confirmado)}` : ''}. Consulta antes de viajar.`,
      `Not confirmed${e.confirmado ? ` since ${fecha(e.confirmado)}` : ''}. Ask before you travel.`)
    : t(`Confirmado por la municipalidad ${haceCuanto(e.confirmado!)}.`, `Confirmed by the municipality ${haceCuanto(e.confirmado!)}.`);
  const guardado = actual?.copia ? fecha(actual.datos.revisado, true) : '';
  const copia = guardado ? `<p class="estado-copia">${t(`Sin conexión. Estado guardado el ${guardado}`, `Offline. Status saved on ${guardado}`)}</p>` : '';
  return `<p class="estado-linea">${etiquetaEstado(e)} ${linea}</p>${e.avisos.map(avisoHtml).join('')}${copia}`;
}

/** Rellena los elementos marcados con data-estado="slug" (data-forma="ficha" para el bloque completo). */
export function pintarEstado(raiz: ParentNode) {
  for (const el of raiz.querySelectorAll<HTMLElement>('[data-estado]')) {
    if (el.dataset.pintado === String(version)) continue;
    el.dataset.pintado = String(version);
    const e = estadoDe(el.dataset.estado!);
    el.hidden = !e;
    el.innerHTML = e ? (el.dataset.forma === 'ficha' ? fichaHtml(e) : etiquetaEstado(e)) : '';
  }
}

/** Dibuja el estado en todo lo que aparezca dentro de «raiz» y lo mantiene al día. */
export function vigilarEstado(raiz: HTMLElement) {
  let pendiente = false;
  new MutationObserver(() => {
    if (pendiente) return;
    pendiente = true;
    queueMicrotask(() => { pendiente = false; pintarEstado(raiz); });
  }).observe(raiz, { childList: true, subtree: true });
  pintarEstado(raiz);
  pedirEstado();
  // Se renueva cada 5 minutos con la página a la vista, y al recuperar la señal.
  setInterval(() => { if (!document.hidden) pedirEstado(); }, 5 * 60_000);
  addEventListener('online', () => pedirEstado());
  // Al volver a la página, lo que venció mientras tanto se muestra vencido.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { version++; pintarEstado(raiz); } });
}
