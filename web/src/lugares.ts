import { t } from './idioma';

export type Tipo = 'laguna' | 'catarata' | 'bosque' | 'cueva';

export interface Lugar {
  codigo: number;
  slug: string;
  nombre: string;
  tipo: Tipo;
  costo: number;
  minutos: number;
  mincetur: boolean;
  lat: number;
  lon: number;
  lema: string;
  descripcion: string[];
  pasos: string[];
  consejos: string[];
  /** Fotos reales, la primera es la principal (herramientas/preparar_fotos.py). */
  fotos: Foto[];
  /** Los mismos textos en inglés (herramientas/textos.json). */
  en?: Pick<Lugar, 'lema' | 'descripcion' | 'pasos' | 'consejos'>;
}

export interface Foto { grande: string; chica: string; ancho: number; alto: number; texto: string; textoEn?: string; autor: string; /** Altura del punto de interés, en %, para recortarla. */ foco: number }

type Punto = [lon: number, lat: number];
export interface Ruta { metros: number; metros_pie: number; aproximado: boolean; pie_sube?: number; pie_baja?: number; via: Punto[]; pie: Punto[] }
export interface Servicio { recurso: number; tipo: string; es: string; en?: string; provisional: boolean }
export interface Guia { lugares: Lugar[]; rutas: Record<string, Ruta>; servicios: Servicio[] }

/**
 * Color e ícono de cada tipo (docs/02-diseno.md, sección 4) y cómo se acerca el mapa: el zoom y,
 * si hace falta verlo de frente, el rumbo que indica herramientas/preparar_detalles.py.
 */
export const TIPOS: Record<Tipo, { nombre: string; en: [string, string]; color: string; acercar: number; rumbo?: number; icono: string }> = {
  laguna: { nombre: 'Laguna', en: ['Lake', 'Lakes'], color: '#197bb6', acercar: 15.8, icono: '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11Z"/>' },
  catarata: { nombre: 'Catarata', en: ['Waterfall', 'Waterfalls'], color: '#0b8375', acercar: 17.6, rumbo: 47, icono: '<path class="trazo" d="M7 3v10M12 3v13M17 3v10M2 20q2.500-2.500 5 0t5 0 5 0 5 0"/>' },
  bosque: { nombre: 'Bosque', en: ['Forest', 'Forests'], color: '#35843f', acercar: 16.2, icono: '<path d="M12 2 5 11h3l-4 6h7v5h2v-5h7l-4-6h3z"/>' },
  cueva: { nombre: 'Cueva', en: ['Cave', 'Caves'], color: '#7c55bd', acercar: 17.6, rumbo: 242, icono: '<path fill-rule="evenodd" d="M2 21 7 8l5-5 6 6 4 12zm6 0h8v-4a4 4 0 0 0-8 0z"/>' },
};

/** Trazos de 24×24 para los servicios, en el mapa y en las fichas. */
export const SERVICIOS: Record<string, { color: string; trazo: string }> = {
  recepcion: { color: '#ae612a', trazo: 'M4 18h16M6 18a6 6 0 0 1 12 0M12 12V9M10 8h4' },
  entrada: { color: '#4f7a3a', trazo: 'M5 20V8l7-4 7 4v12M10 20v-6h4v6' },
  restaurante: { color: '#c24a36', trazo: 'M7 4v16M4 4v5a3 3 0 0 0 6 0V4M17 20V4c-3 1-4 5-3 9h3' },
  bano: { color: '#3b6fa8', trazo: 'M2 8l2.500 8L7 10l2.500 6L12 8M21.500 9.500a4 4 0 1 0 0 5' },
  muelle: { color: '#197bb6', trazo: 'M12 8v12M5 13a7 7 0 0 0 14 0M9 11h6M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4' },
  nado: { color: '#197bb6', trazo: 'M3 18q2.250-2 4.500 0t4.500 0 4.500 0 4.500 0M5 14l5-5 4 4M16 9a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3' },
  ninos: { color: '#b6518c', trazo: 'M6 4v14M6 5l11 12h3M3 18h6M3 9h6' },
  canopy: { color: '#7c55bd', trazo: 'M3 5l18 5M12 8v4M12 12l-3 4 3 4M12 12l3 4' },
  cuatrimotos: { color: '#a8571f', trazo: 'M6 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6M18 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6M6 12l4-3h5l3 4M14 6l1 3' },
  piscigranja: { color: '#0b8375', trazo: 'M3 12c4-6 10-6 14 0-4 6-10 6-14 0M17 12l4-4v8zM7 11v.500' },
  recreo: { color: '#4f7a3a', trazo: 'M3 11l9-6 9 6M6 10v9M18 10v9M6 15h12' },
  artesania: { color: '#ae612a', trazo: 'M9 4h6M10 4c0 4-4 5-4 10a6 6 0 0 0 12 0c0-5-4-6-4-10M6 13h12' },
  basura: { color: '#5d6b62', trazo: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13' },
};

/** «Laguna» o «Lagunas», en el idioma elegido. */
export const nombreTipo = (tipo: Tipo, varios = false) =>
  t(TIPOS[tipo].nombre + (varios ? 's' : ''), TIPOS[tipo].en[varios ? 1 : 0]);
export const nombreServicio = (s: Servicio) => t(s.es, s.en ?? s.es);

export const trazoSvg = (trazo: string) => `<svg class="trazo" viewBox="0 0 24 24" aria-hidden="true"><path d="${trazo}"/></svg>`;
export const iconoSvg = (tipo: Tipo) => `<svg viewBox="0 0 24 24" aria-hidden="true">${TIPOS[tipo].icono}</svg>`;

export const costo = (l: Lugar) => (l.costo ? `S/ ${l.costo}` : t('Libre', 'Free'));
export const tiempo = (min: number) =>
  [Math.floor(min / 60) && `${Math.floor(min / 60)} h`, min % 60 && `${min % 60} min`].filter(Boolean).join(' ');
export const distancia = (m: number) => (m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1)} km`);

async function leer<T>(archivo: string): Promise<T> {
  const respuesta = await fetch(`/datos/${archivo}`);
  if (!respuesta.ok) throw new Error(`No se pudo leer ${archivo} (${respuesta.status})`);
  return respuesta.json();
}

let webgl2: boolean | undefined;
/** El mapa necesita WebGL2. Algunos equipos antiguos o navegadores con el 3D apagado no lo tienen. */
export function hayWebGL2() {
  if (webgl2 === undefined) {
    try {
      const contexto = document.createElement('canvas').getContext('webgl2');
      webgl2 = Boolean(contexto);
      contexto?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      webgl2 = false;
    }
  }
  return webgl2;
}

/**
 * Lo que se ve en lugar del mapa: una imagen fija (dibujada de antemano con el mismo mapa) y por qué.
 * Sin «error», el equipo no tiene WebGL2; con «error», el mapa falló y va el motivo en letra chica.
 */
export function sinMapa(error: unknown, siguiente: string, imagen?: { src: string; alt: string; alta?: string }) {
  const motivo = error ? String((error as Error)?.message ?? error).slice(0, 160).replace(/[&<>"']/g, '') : '';
  const texto = !error
    ? t('Este equipo no puede mostrar el mapa interactivo, así que lo ves en imagen.', 'This device cannot show the interactive map, so you see it as a picture.')
    : /webgl/i.test(motivo)
      ? t('Este navegador tiene apagado el 3D (WebGL). Actualiza Chrome o activa la aceleración por hardware.', '3D (WebGL) is turned off in this browser. Update Chrome or turn on hardware acceleration.')
      : t('No se pudo cargar el mapa. Revisa tu conexión y recarga la página.', 'The map could not be loaded. Check your connection and reload the page.');
  return `
    <div class="sin-mapa ${imagen ? 'con-imagen' : ''}">
      ${imagen ? `<picture>${imagen.alta ? `<source media="(max-aspect-ratio: 4/5)" srcset="${imagen.alta}" />` : ''}<img src="${imagen.src}" alt="${imagen.alt}" /></picture>` : ''}
      <p>${texto} ${siguiente}${motivo ? `<small>${t('Detalle', 'Details')}: ${motivo}</small>` : ''}</p>
    </div>`;
}

export async function cargarGuia(): Promise<Guia> {
  const [lugares, rutas, servicios, fotos] = await Promise.all([
    leer<Lugar[]>('recursos.json'),
    leer<Record<string, Ruta>>('rutas.json'),
    leer<{ features: { properties: Servicio }[] }>('servicios.geojson'),
    leer<Record<string, Foto[]>>('fotos.json'),
  ]);
  for (const l of lugares) l.fotos = fotos[l.slug] ?? [];
  return { lugares, rutas, servicios: servicios.features.map((f) => f.properties) };
}
