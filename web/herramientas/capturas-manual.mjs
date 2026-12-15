// Capturas del acceso municipal para el manual (public/manual.html), con el servidor real,
// una base vacía y una cuenta temporal. Uso: npm run build && npm run capturas
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { abrirChrome, arrancarServidor, espera, pestana } from '../pruebas/apoyo.mjs';

const DESTINO = join(import.meta.dirname, '..', 'public', 'manual');
const PANTALLA = { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

const servidor = await arrancarServidor();
const chrome = await abrirChrome();
try {
  await mkdir(DESTINO, { recursive: true });
  const { pagina } = await pestana(chrome, { pantalla: PANTALLA, idioma: 'es', tema: 'claro' });
  const foto = async (nombre, alto = 844) => {
    await espera(500);
    await pagina.screenshot({ path: join(DESTINO, `${nombre}.webp`), type: 'webp', quality: 78, clip: { x: 0, y: 0, width: 390, height: alto } });
  };
  const mensaje = (texto) => pagina.waitForFunction((t) => document.querySelector('.admin .mensaje[role=status]')?.textContent.includes(t), {}, texto);
  // El aviso de «guía guardada» tapa parte de la pantalla: no se muestra en las capturas.
  await pagina.evaluateOnNewDocument(() => addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style');
    s.textContent = '#estado { display: none !important }';
    document.head.append(s);
  }));

  await pagina.goto(`${servidor.url}/admin`, { waitUntil: 'load' });
  await pagina.waitForSelector('input[name=nombre]');
  await pagina.type('input[name=nombre]', servidor.cuenta.nombre);
  await foto('entrar', 620);

  await pagina.type('input[name=clave]', servidor.cuenta.clave);
  await pagina.click('.admin-entrar button');
  await pagina.waitForSelector('[data-accion="todo"]');
  await foto('panel');

  await pagina.click('[data-nuevo="laguna-mistica"]');
  const form = '.admin-form[data-lugar="laguna-mistica"]';
  await pagina.type(`${form} textarea[name=texto]`, 'La laguna está seca por la temporada. Se puede visitar el humedal.');
  await pagina.type(`${form} textarea[name=textoEn]`, 'The lake is dry this season. You can still visit the wetland.');
  await pagina.$eval(form, (f) => f.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await espera(300);
  await pagina.screenshot({ path: join(DESTINO, 'aviso.webp'), type: 'webp', quality: 78 });

  await pagina.click(`${form} [type=submit]`);
  await mensaje('publicado');
  await pagina.$eval('[data-retirar]', (b) => b.closest('.admin-lugar').scrollIntoView({ block: 'center', behavior: 'instant' }));
  await espera(300);
  await pagina.screenshot({ path: join(DESTINO, 'retirar.webp'), type: 'webp', quality: 78 });

  await pagina.goto(`${servidor.url}/lugar/laguna-mistica`, { waitUntil: 'load' });
  await pagina.waitForSelector('.estado-ficha .aviso');
  await pagina.$eval('.resumen-caja', (e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await espera(600);
  await pagina.screenshot({ path: join(DESTINO, 'turista.webp'), type: 'webp', quality: 78 });

  await pagina.goto(`${servidor.url}/qr`, { waitUntil: 'load' });
  // Solo el primer cartel: arriba la página muestra la dirección local de la prueba.
  await (await pagina.waitForSelector('.cartel')).screenshot({ path: join(DESTINO, 'cartel.webp'), type: 'webp', quality: 78 });
  console.log('Capturas guardadas en public/manual/');
} finally {
  await chrome.close();
  await servidor.cerrar();
}
