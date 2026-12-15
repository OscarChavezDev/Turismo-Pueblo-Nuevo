// Dónde está cada cosa. Todo se puede cambiar con variables de entorno al publicar.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const raiz = resolve(import.meta.dirname, '..', '..');
export const SITIO = resolve(process.env.SITIO ?? join(raiz, 'web', 'dist'));
export const BASE = resolve(process.env.BASE ?? join(raiz, 'servidor', 'datos', 'guia.db'));
// Render y otros alojamientos indican el puerto en PORT.
export const PUERTO = Number(process.env.PUERTO ?? process.env.PORT ?? 8787);
export const HOST = process.env.HOST ?? '127.0.0.1';
/** Pon SEGURO=1 cuando la guía se sirva con HTTPS. */
export const SEGURO = process.env.SEGURO === '1';
/** Pon PROXY=1 si un Nginx o Caddy recibe las visitas y se las pasa a este programa. */
export const PROXY = process.env.PROXY === '1';

/** Los lugares publicados salen de los mismos datos de la página. */
export function leerRecursos(): string[] {
  const archivo = [join(SITIO, 'datos', 'recursos.json'), join(raiz, 'web', 'public', 'datos', 'recursos.json')]
    .find((r) => { try { readFileSync(r); return true; } catch { return false; } });
  if (!archivo) throw new Error('No se encontró recursos.json: compila la página o ejecuta herramientas/preparar_datos.py');
  return (JSON.parse(readFileSync(archivo, 'utf8')) as { slug: string }[]).map((r) => r.slug);
}
