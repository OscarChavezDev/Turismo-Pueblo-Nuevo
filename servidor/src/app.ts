// El servidor de la guía: sirve la página y la API de estado, avisos y sesión
// (docs/02-diseno.md, sección 5). Los permisos se revisan aquí, no en la pantalla.
import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import fastifyCookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { NIVELES, type Base, type Nivel, type Rol } from './base.ts';
import { CLAVE_FALSA, comprobar } from './claves.ts';

export interface Opciones {
  base: Base;
  /** Códigos (slug) de los lugares publicados. */
  recursos: string[];
  /** Carpeta de la página ya compilada (web/dist). Sin ella, solo responde la API. */
  sitio?: string;
  /** Con HTTPS, la cookie de sesión solo viaja cifrada. */
  seguro?: boolean;
  /** Reloj, para las pruebas. */
  ahora?: () => Date;
  registro?: boolean;
  /** Detrás de un proxy (Nginx, Caddy…), la dirección del visitante llega en X-Forwarded-For. */
  proxy?: boolean;
}

export const PLAZO_DIAS = 3; // regla RN-02
const DURACION_SESION_H = 12;
const INTENTOS = { maximo: 5, ventanaMin: 15 };
const DIA = 24 * 60 * 60 * 1000;

interface Usuario { id: number; nombre: string; rol: Rol }
declare module 'fastify' {
  interface FastifyRequest { usuario?: Usuario }
}

const huella = (token: string) => createHash('sha256').update(token).digest('hex');

export function crearApp({ base, recursos, sitio, seguro = false, ahora = () => new Date(), registro = false, proxy = false }: Opciones) {
  const app = Fastify({ logger: registro, bodyLimit: 16 * 1024, trustProxy: proxy });
  app.register(fastifyCookie);
  const existe = new Set(recursos);

  // Cabeceras de seguridad para todo lo que sale.
  app.addHook('onSend', async (_pedido, respuesta) => {
    respuesta.header('X-Content-Type-Options', 'nosniff');
    respuesta.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    respuesta.header('X-Frame-Options', 'DENY');
    respuesta.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
    respuesta.header('Content-Security-Policy', [
      "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
      "font-src 'self'", "connect-src 'self'", "worker-src 'self' blob:", "child-src 'self' blob:",
      "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "object-src 'none'",
    ].join('; '));
    if (seguro) respuesta.header('Strict-Transport-Security', 'max-age=31536000');
  });

  // ---------- Sesión ----------

  const buscarSesion = base.prepare(`
    SELECT u.id, u.nombre, u.rol FROM sesion s JOIN usuario u ON u.id = s.usuario
    WHERE s.huella = ? AND s.vence > ?`);

  app.addHook('onRequest', async (pedido) => {
    const token = pedido.cookies.sesion;
    if (token) pedido.usuario = buscarSesion.get(huella(token), ahora().toISOString()) as Usuario | undefined;
  });

  /** Solo cuentas municipales, y solo desde la propia página (cabecera que otro sitio no puede poner). */
  const soloPersonal = async (pedido: FastifyRequest, respuesta: FastifyReply) => {
    if (pedido.method !== 'GET' && pedido.headers['x-guia'] !== '1') {
      return respuesta.code(403).send({ error: 'Pedido no permitido.' });
    }
    if (!pedido.usuario) return respuesta.code(401).send({ error: 'Inicia sesión para continuar.' });
  };

  const fallos = new Map<string, { veces: number; desde: number }>();
  const cookie = { path: '/', httpOnly: true, sameSite: 'strict' as const, secure: seguro };

  app.post<{ Body: { nombre?: unknown; clave?: unknown } }>('/api/sesion', async (pedido, respuesta) => {
    if (pedido.headers['x-guia'] !== '1') return respuesta.code(403).send({ error: 'Pedido no permitido.' });
    const momento = ahora().getTime();
    const previo = fallos.get(pedido.ip);
    if (previo && momento - previo.desde > INTENTOS.ventanaMin * 60_000) fallos.delete(pedido.ip);
    if ((fallos.get(pedido.ip)?.veces ?? 0) >= INTENTOS.maximo) {
      return respuesta.code(429).send({ error: `Demasiados intentos. Espera ${INTENTOS.ventanaMin} minutos.` });
    }
    const { nombre, clave } = pedido.body ?? {};
    if (typeof nombre !== 'string' || typeof clave !== 'string' || !nombre || !clave || clave.length > 200) {
      return respuesta.code(400).send({ error: 'Escribe tu usuario y tu contraseña.' });
    }
    const fila = base.prepare('SELECT id, nombre, rol, clave FROM usuario WHERE nombre = ?').get(nombre.trim()) as
      (Usuario & { clave: string }) | undefined;
    const valida = await comprobar(clave, fila?.clave ?? CLAVE_FALSA);
    if (!fila || !valida) {
      const f = fallos.get(pedido.ip) ?? { veces: 0, desde: momento };
      fallos.set(pedido.ip, { ...f, veces: f.veces + 1 });
      return respuesta.code(401).send({ error: 'Usuario o contraseña incorrectos.' });
    }
    fallos.delete(pedido.ip);
    const token = randomBytes(32).toString('base64url');
    base.prepare('DELETE FROM sesion WHERE vence <= ?').run(ahora().toISOString());
    base.prepare('INSERT INTO sesion (huella, usuario, vence) VALUES (?, ?, ?)')
      .run(huella(token), fila.id, new Date(momento + DURACION_SESION_H * 3600_000).toISOString());
    respuesta.setCookie('sesion', token, { ...cookie, maxAge: DURACION_SESION_H * 3600 });
    return { nombre: fila.nombre, rol: fila.rol };
  });

  app.get('/api/sesion', async (pedido, respuesta) => {
    respuesta.header('Cache-Control', 'no-store');
    if (!pedido.usuario) return respuesta.code(401).send({ error: 'Sin sesión.' });
    return { nombre: pedido.usuario.nombre, rol: pedido.usuario.rol };
  });

  app.delete('/api/sesion', { preHandler: soloPersonal }, async (pedido, respuesta) => {
    base.prepare('DELETE FROM sesion WHERE huella = ?').run(huella(pedido.cookies.sesion!));
    respuesta.clearCookie('sesion', cookie);
    return { ok: true };
  });

  // ---------- Estado ----------

  const ultimaConfirmacion = base.prepare('SELECT max(fecha) AS fecha FROM confirmacion WHERE recurso = ?');
  const avisosActivos = base.prepare(`
    SELECT id, nivel, texto_es AS texto, texto_en AS textoEn, inicio, fin FROM aviso
    WHERE recurso = $recurso AND inicio <= $ahora AND (fin IS NULL OR fin > $ahora) ORDER BY inicio DESC`);

  /** El estado que ve el turista, en el orden del diseño: aviso, sin confirmar, apto. */
  function estado() {
    const momento = ahora();
    const iso = momento.toISOString();
    const lugares = Object.fromEntries(recursos.map((r) => {
      const { fecha } = ultimaConfirmacion.get(r) as { fecha: string | null };
      const avisos = avisosActivos.all({ recurso: r, ahora: iso }) as { id: number; nivel: Nivel; texto: string; textoEn: string | null; inicio: string; fin: string | null }[];
      const vigente = fecha !== null && momento.getTime() - Date.parse(fecha) <= PLAZO_DIAS * DIA;
      return [r, { estado: avisos.length ? 'aviso' : vigente ? 'apto' : 'sin-confirmar', confirmado: fecha, avisos }];
    }));
    return { revisado: iso, plazoDias: PLAZO_DIAS, lugares };
  }

  // Respuesta mínima para quien vigila que el servidor siga despierto (no toca la base).
  app.get('/api/salud', async (_pedido, respuesta) => {
    respuesta.header('Cache-Control', 'no-store');
    return { ok: true };
  });

  app.get('/api/estado', async (_pedido, respuesta) => {
    respuesta.header('Cache-Control', 'no-store');
    return estado();
  });

  app.post<{ Body: { lugares?: unknown } }>('/api/confirmaciones', { preHandler: soloPersonal }, async (pedido, respuesta) => {
    const pedidos = pedido.body?.lugares;
    const lista = pedidos === undefined ? recursos : pedidos;
    if (!Array.isArray(lista) || !lista.length || !lista.every((r) => typeof r === 'string' && existe.has(r))) {
      return respuesta.code(400).send({ error: 'Lugar desconocido.' });
    }
    const poner = base.prepare('INSERT INTO confirmacion (recurso, fecha, usuario) VALUES (?, ?, ?)');
    const iso = ahora().toISOString();
    for (const r of new Set(lista as string[])) poner.run(r, iso, pedido.usuario!.id);
    return estado();
  });

  app.post<{ Body: { lugar?: unknown; nivel?: unknown; texto?: unknown; textoEn?: unknown; fin?: unknown } }>(
    '/api/avisos', { preHandler: soloPersonal }, async (pedido, respuesta) => {
      const { lugar, nivel, texto, textoEn, fin } = pedido.body ?? {};
      if (typeof lugar !== 'string' || !existe.has(lugar)) return respuesta.code(400).send({ error: 'Lugar desconocido.' });
      if (typeof nivel !== 'string' || !NIVELES.includes(nivel as Nivel)) return respuesta.code(400).send({ error: 'Nivel desconocido.' });
      const limpio = typeof texto === 'string' ? texto.trim().replace(/\s+/g, ' ') : '';
      if (limpio.length < 5 || limpio.length > 280) return respuesta.code(400).send({ error: 'El aviso debe tener entre 5 y 280 caracteres.' });
      const ingles = typeof textoEn === 'string' && textoEn.trim() ? textoEn.trim().replace(/\s+/g, ' ').slice(0, 280) : null;
      const momento = ahora();
      let hasta: string | null = null;
      if (fin !== undefined && fin !== null && fin !== '') {
        const t = typeof fin === 'string' ? Date.parse(fin) : NaN;
        if (Number.isNaN(t) || t <= momento.getTime()) return respuesta.code(400).send({ error: 'La fecha de fin debe ser futura.' });
        hasta = new Date(t).toISOString();
      }
      base.prepare('INSERT INTO aviso (recurso, nivel, texto_es, texto_en, inicio, fin, usuario) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(lugar, nivel, limpio, ingles, momento.toISOString(), hasta, pedido.usuario!.id);
      return respuesta.code(201).send(estado());
    });

  app.delete<{ Params: { id: string } }>('/api/avisos/:id', { preHandler: soloPersonal }, async (pedido, respuesta) => {
    const id = Number(pedido.params.id);
    const iso = ahora().toISOString();
    const { changes } = base.prepare('UPDATE aviso SET fin = ? WHERE id = ? AND (fin IS NULL OR fin > ?)').run(iso, id, iso);
    if (!changes) return respuesta.code(404).send({ error: 'Ese aviso no está activo.' });
    return estado();
  });

  // ---------- Página ----------

  if (sitio && existsSync(join(sitio, 'index.html'))) {
    app.register(fastifyStatic, {
      root: sitio,
      wildcard: true, // busca el archivo en cada pedido: sirve también lo compilado después de arrancar
      setHeaders(respuesta, ruta) {
        // Los archivos con huella en el nombre no cambian nunca; el resto se revisa en cada visita.
        const fijo = /[\\/]assets[\\/]/.test(ruta);
        respuesta.header('Cache-Control', fijo ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    });
    // Las direcciones de la guía (/lugar/…, /mapa, /admin) las resuelve la propia página.
    app.setNotFoundHandler((pedido, respuesta) => {
      if (pedido.method === 'GET' && !pedido.url.startsWith('/api/') && !/\.[a-z0-9]+$/i.test(pedido.url.split('?')[0])) {
        return respuesta.header('Cache-Control', 'no-cache').sendFile('index.html');
      }
      return respuesta.code(404).send({ error: 'No existe.' });
    });
  }

  return app;
}
