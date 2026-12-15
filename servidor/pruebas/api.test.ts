// Pruebas de la API con una base en memoria y un reloj que se puede adelantar.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { crearApp } from '../src/app.ts';
import { abrirBase } from '../src/base.ts';
import { cifrar } from '../src/claves.ts';

const RECURSOS = ['laguna-de-los-milagros', 'catarata-cachiyacu', 'bosque-renaco', 'laguna-mistica', 'cueva-del-dios-eros'];
const DIA = 24 * 3600_000;
const CLAVE = randomBytes(12).toString('base64url'); // solo para esta prueba
const SITIO = resolve(import.meta.dirname, '..', '..', 'web', 'dist');

async function preparar() {
  let reloj = Date.parse('2026-12-14T15:00:00Z');
  const base = abrirBase(':memory:', RECURSOS, new Date(reloj));
  base.prepare("INSERT INTO usuario (nombre, clave, rol, creado) VALUES ('editora', ?, 'editor', 'x')").run(await cifrar(CLAVE));
  const app = crearApp({ base, recursos: RECURSOS, ahora: () => new Date(reloj), sitio: existsSync(join(SITIO, 'index.html')) ? SITIO : undefined });
  const adelantar = (dias: number) => { reloj += dias * DIA; };
  const entrar = async (clave = CLAVE, ip = '10.0.0.1') => app.inject({
    method: 'POST', url: '/api/sesion', remoteAddress: ip, headers: { 'x-guia': '1' }, payload: { nombre: 'editora', clave },
  });
  return { app, base, adelantar, entrar };
}

const estadoDe = async (app: Awaited<ReturnType<typeof preparar>>['app']) =>
  (await app.inject({ method: 'GET', url: '/api/estado' })).json().lugares;

test('al empezar, los cinco lugares están aptos y pasan a «sin confirmar» después de 3 días', async () => {
  const { app, adelantar } = await preparar();
  for (const r of RECURSOS) assert.equal((await estadoDe(app))[r].estado, 'apto');
  adelantar(2.9);
  assert.equal((await estadoDe(app))['laguna-mistica'].estado, 'apto');
  adelantar(0.2);
  assert.equal((await estadoDe(app))['laguna-mistica'].estado, 'sin-confirmar');
});

test('la dirección de salud responde, también a HEAD', async () => {
  const { app } = await preparar();
  assert.deepEqual((await app.inject({ method: 'GET', url: '/api/salud' })).json(), { ok: true });
  assert.equal((await app.inject({ method: 'HEAD', url: '/api/salud' })).statusCode, 200);
});

test('nadie escribe sin sesión ni desde otra página', async () => {
  const { app, entrar } = await preparar();
  let r = await app.inject({ method: 'POST', url: '/api/confirmaciones', headers: { 'x-guia': '1' }, payload: {} });
  assert.equal(r.statusCode, 401);
  const cookie = (await entrar()).cookies[0];
  r = await app.inject({ method: 'POST', url: '/api/confirmaciones', cookies: { sesion: cookie.value }, payload: {} });
  assert.equal(r.statusCode, 403, 'sin la cabecera propia de la guía');
  r = await app.inject({ method: 'POST', url: '/api/sesion', payload: { nombre: 'editora', clave: CLAVE } });
  assert.equal(r.statusCode, 403);
});

test('la cookie de sesión es HttpOnly y SameSite=Strict, y salir la anula', async () => {
  const { app, entrar } = await preparar();
  const r = await entrar();
  assert.equal(r.statusCode, 200);
  assert.deepEqual(r.json(), { nombre: 'editora', rol: 'editor' });
  const c = r.cookies[0];
  assert.equal(c.httpOnly, true);
  assert.equal(c.sameSite, 'Strict');
  const sesion = { sesion: c.value };
  assert.equal((await app.inject({ method: 'GET', url: '/api/sesion', cookies: sesion })).statusCode, 200);
  assert.equal((await app.inject({ method: 'DELETE', url: '/api/sesion', cookies: sesion, headers: { 'x-guia': '1' } })).statusCode, 200);
  assert.equal((await app.inject({ method: 'GET', url: '/api/sesion', cookies: sesion })).statusCode, 401);
});

test('la sesión vence a las 12 horas', async () => {
  const { app, entrar, adelantar } = await preparar();
  const sesion = { sesion: (await entrar()).cookies[0].value };
  adelantar(0.49);
  assert.equal((await app.inject({ method: 'GET', url: '/api/sesion', cookies: sesion })).statusCode, 200);
  adelantar(0.02);
  assert.equal((await app.inject({ method: 'GET', url: '/api/sesion', cookies: sesion })).statusCode, 401);
});

test('tras 5 intentos fallidos se bloquea 15 minutos, solo para esa dirección', async () => {
  const { entrar, adelantar } = await preparar();
  for (let i = 0; i < 5; i++) assert.equal((await entrar('mala-clave-123')).statusCode, 401);
  assert.equal((await entrar()).statusCode, 429, 'ni con la clave buena');
  assert.equal((await entrar(CLAVE, '10.0.0.2')).statusCode, 200, 'otra dirección sí entra');
  adelantar(16 / 1440);
  assert.equal((await entrar()).statusCode, 200);
});

test('confirmar todo o un lugar renueva el plazo', async () => {
  const { app, entrar, adelantar } = await preparar();
  adelantar(4);
  const sesion = { sesion: (await entrar()).cookies[0].value };
  const cabeza = { 'x-guia': '1' };
  let r = await app.inject({ method: 'POST', url: '/api/confirmaciones', cookies: sesion, headers: cabeza, payload: { lugares: ['bosque-renaco'] } });
  assert.equal(r.json().lugares['bosque-renaco'].estado, 'apto');
  assert.equal(r.json().lugares['catarata-cachiyacu'].estado, 'sin-confirmar');
  r = await app.inject({ method: 'POST', url: '/api/confirmaciones', cookies: sesion, headers: cabeza, payload: {} });
  for (const l of Object.values(r.json().lugares) as { estado: string }[]) assert.equal(l.estado, 'apto');
  r = await app.inject({ method: 'POST', url: '/api/confirmaciones', cookies: sesion, headers: cabeza, payload: { lugares: ["x' OR 1=1 --"] } });
  assert.equal(r.statusCode, 400);
});

test('un aviso se publica, se ve antes que «apto», vence solo y se puede retirar', async () => {
  const { app, entrar, adelantar } = await preparar();
  let sesion = { sesion: (await entrar()).cookies[0].value };
  const publicar = (payload: object) => app.inject({ method: 'POST', url: '/api/avisos', cookies: sesion, headers: { 'x-guia': '1' }, payload });
  assert.equal((await publicar({ lugar: 'nada', nivel: 'info', texto: 'Texto válido' })).statusCode, 400);
  assert.equal((await publicar({ lugar: 'laguna-mistica', nivel: 'grave', texto: 'Texto válido' })).statusCode, 400);
  assert.equal((await publicar({ lugar: 'laguna-mistica', nivel: 'info', texto: 'abc' })).statusCode, 400);
  assert.equal((await publicar({ lugar: 'laguna-mistica', nivel: 'info', texto: 'Texto válido', fin: '2020-01-01' })).statusCode, 400);

  let r = await publicar({ lugar: 'laguna-mistica', nivel: 'precaucion', texto: '  Laguna   sin agua por la sequía  ', fin: '2026-12-16T15:00:00Z' });
  assert.equal(r.statusCode, 201);
  const mistica = r.json().lugares['laguna-mistica'];
  assert.equal(mistica.estado, 'aviso');
  assert.equal(mistica.avisos[0].texto, 'Laguna sin agua por la sequía');
  adelantar(2.1);
  assert.equal((await estadoDe(app))['laguna-mistica'].estado, 'apto', 'el aviso venció');
  sesion = { sesion: (await entrar()).cookies[0].value }; // la sesión anterior ya venció

  r = await publicar({ lugar: 'cueva-del-dios-eros', nivel: 'cerrado', texto: 'Cerrada por lluvias' });
  const id = r.json().lugares['cueva-del-dios-eros'].avisos[0].id;
  const retirar = () => app.inject({ method: 'DELETE', url: `/api/avisos/${id}`, cookies: sesion, headers: { 'x-guia': '1' } });
  assert.equal((await retirar()).json().lugares['cueva-del-dios-eros'].estado, 'apto');
  assert.equal((await retirar()).statusCode, 404);
});

test('cabeceras de seguridad y direcciones de la página', { skip: !existsSync(join(SITIO, 'index.html')) && 'falta compilar la página' }, async () => {
  const { app } = await preparar();
  const r = await app.inject({ method: 'GET', url: '/lugar/laguna-mistica' });
  assert.equal(r.statusCode, 200);
  assert.match(r.headers['content-type'] as string, /text\/html/);
  assert.match(r.headers['content-security-policy'] as string, /frame-ancestors 'none'/);
  assert.equal(r.headers['x-content-type-options'], 'nosniff');
  assert.equal((await app.inject({ method: 'GET', url: '/api/nada' })).statusCode, 404);
  assert.equal((await app.inject({ method: 'GET', url: '/no-existe.png' })).statusCode, 404);
  assert.equal((await app.inject({ method: 'GET', url: '/datos/recursos.json' })).statusCode, 200);
});
