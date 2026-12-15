// Lo que comparten las pruebas en navegador y las capturas del manual: el servidor de verdad
// (con la página compilada, sus cabeceras de seguridad y una base vacía) y Chrome.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import puppeteer from 'puppeteer-core';

const RAIZ = resolve(import.meta.dirname, '..', '..');
export const espera = (ms) => new Promise((listo) => setTimeout(listo, ms));

/**
 * Arranca servidor/ en un puerto libre con una base temporal y una cuenta que solo existe
 * mientras dura la prueba. La contraseña se genera aquí y no se muestra ni se guarda.
 */
export async function arrancarServidor() {
  if (!existsSync(join(RAIZ, 'web', 'dist', 'index.html'))) throw new Error('Primero compila la página: npm run build');
  const carpeta = await mkdtemp(join(tmpdir(), 'guia-prueba-'));
  const puerto = 8800 + Math.floor(Math.random() * 900);
  const cuenta = { nombre: 'prueba', clave: randomBytes(18).toString('base64url') };
  const proceso = spawn(process.execPath, ['src/principal.ts'], {
    cwd: join(RAIZ, 'servidor'),
    env: { ...process.env, BASE: join(carpeta, 'guia.db'), PUERTO: String(puerto), HOST: '127.0.0.1', SEGURO: '0', ADMIN_USUARIO: cuenta.nombre, ADMIN_CLAVE: cuenta.clave },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let errores = '';
  proceso.stderr.on('data', (d) => { errores += d; });
  const url = `http://127.0.0.1:${puerto}`;
  for (let i = 0; ; i++) {
    if (proceso.exitCode !== null) throw new Error(`El servidor no arrancó:\n${errores}`);
    try {
      if ((await fetch(`${url}/api/salud`)).ok) break;
    } catch { /* todavía no escucha */ }
    if (i > 100) throw new Error('El servidor no respondió en 10 s');
    await espera(100);
  }
  return {
    url,
    cuenta,
    async cerrar() {
      proceso.kill();
      await new Promise((listo) => (proceso.exitCode !== null ? listo() : proceso.once('exit', listo)));
      await rm(carpeta, { recursive: true, force: true });
    },
  };
}

const CHROME = process.env.CHROME ?? [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find((ruta) => existsSync(ruta));

export async function abrirChrome() {
  if (!CHROME) throw new Error('No se encontró Chrome: indica su ruta en la variable CHROME');
  return puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
}

export const PC = { width: 1366, height: 768, isMobile: false, hasTouch: false, deviceScaleFactor: 1 };
export const CELULAR = { width: 360, height: 760, isMobile: true, hasTouch: true, deviceScaleFactor: 1 };

/**
 * Una pestaña nueva, sin nada guardado, con el idioma y el tema indicados.
 * Junta en «errores» lo que salga mal en la consola o en la red.
 */
export async function pestana(chrome, { pantalla = PC, idioma, tema, sinWebGL2 = false } = {}) {
  const contexto = await chrome.createBrowserContext();
  const pagina = await contexto.newPage();
  const errores = [];
  pagina.on('pageerror', (e) => errores.push(`error: ${String(e).slice(0, 200)}`));
  // Sin sesión, /api/sesion responde 401: es lo esperado al abrir /admin y no cuenta como error.
  const esperado = (url, codigo) => codigo === 401 && url.endsWith('/api/sesion');
  pagina.on('console', (m) => {
    if (m.type() === 'error' && !(/status of 401/.test(m.text()) && esperado(m.location()?.url ?? '', 401))) errores.push(`consola: ${m.text().slice(0, 200)}`);
  });
  pagina.on('response', (r) => { if (r.status() >= 400 && !esperado(r.url(), r.status())) errores.push(`${r.status()} ${r.url()}`); });
  await pagina.evaluateOnNewDocument((idioma, tema, sinWebGL2) => {
    try {
      if (idioma) localStorage.setItem('guia-idioma', idioma);
      if (tema) localStorage.setItem('guia-tema', tema);
    } catch { /* páginas sin almacenamiento, como about:blank */ }
    if (sinWebGL2) {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (tipo, ...resto) {
        return tipo === 'webgl2' ? null : original.call(this, tipo, ...resto);
      };
    }
  }, idioma ?? null, tema ?? null, sinWebGL2);
  await pagina.setViewport(pantalla);
  return { pagina, contexto, errores };
}

/** Baja por toda la página para que carguen las imágenes diferidas, y vuelve arriba. */
export async function recorrer(pagina) {
  const alto = await pagina.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < alto; y += 600) {
    await pagina.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y);
    await espera(80);
  }
  await pagina.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await espera(300);
}
