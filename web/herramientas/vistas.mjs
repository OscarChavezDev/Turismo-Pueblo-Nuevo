// Dibuja las ilustraciones de la página (public/vistas) con el propio mapa 3D.
// Uso: con `npm run dev` abierto en otra ventana, `npm run vistas -- [nombre…]`
import { mkdir, readFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';

const SITIO = process.env.SITIO ?? 'http://localhost:5173';
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';

// Cada ambiente es una hora del día: luz de los objetos, cielo, agua y un velo de color encima.
const AMBIENTES = {
  dia: {
    sol: [1.12, 1.06, 0.9], sombra: [0.5, 0.64, 0.76], rumbo: [-0.62, -0.28, 0.72],
    cielo: ['#3f9fe6', '#e2f3fb', '#cbe8f2'], agua: '#1fb0cb',
    velo: 'radial-gradient(90% 70% at 15% 0%, rgb(255 240 190 / .35), transparent)', mezcla: 'soft-light',
  },
  atardecer: {
    sol: [1.32, 0.98, 0.62], sombra: [0.5, 0.6, 0.72], rumbo: [-0.8, -0.1, 0.5],
    cielo: ['#3d78c9', '#ffc46b', '#ffb27a'], agua: '#1d9dba',
    velo: 'linear-gradient(105deg, rgb(255 150 60 / .75), rgb(255 190 110 / .35) 45%, rgb(40 60 140 / .5))', mezcla: 'soft-light',
    brillo: 'radial-gradient(55% 60% at 12% 6%, rgb(255 206 120 / .8), rgb(255 140 70 / .25) 45%, transparent 75%)',
  },
  manana: {
    sol: [1.16, 1.14, 0.94], sombra: [0.42, 0.62, 0.74], rumbo: [0.6, -0.3, 0.6],
    cielo: ['#2f9bea', '#d9f4ff', '#c4ecf5'], agua: '#17b6c9',
    velo: 'linear-gradient(200deg, rgb(190 250 255 / .55), transparent 50%, rgb(0 80 110 / .45))', mezcla: 'soft-light',
    brillo: 'radial-gradient(50% 45% at 85% 0%, rgb(210 250 255 / .4), transparent 75%)',
  },
  selva: {
    sol: [1.2, 1.16, 0.66], sombra: [0.3, 0.55, 0.52], rumbo: [-0.7, 0.2, 0.55],
    cielo: ['#3aa0d8', '#f5f3bd', '#cfeccb'], agua: '#1fa9b5',
    velo: 'linear-gradient(120deg, rgb(255 236 120 / .6), transparent 50%, rgb(0 70 60 / .6))', mezcla: 'soft-light',
    brillo: 'radial-gradient(50% 50% at 10% 0%, rgb(255 244 170 / .5), transparent 75%)',
  },
  bruma: {
    sol: [1.16, 0.9, 0.92], sombra: [0.36, 0.42, 0.74], rumbo: [0.8, 0.1, 0.45],
    cielo: ['#5a62c9', '#ffc2c4', '#d9b9e0'], agua: '#3aa6d8',
    velo: 'linear-gradient(240deg, rgb(255 150 170 / .6), transparent 45%, rgb(50 40 150 / .65))', mezcla: 'soft-light',
    brillo: 'linear-gradient(rgb(255 190 205 / .45), rgb(190 170 255 / .22) 35%, transparent 62%)',
  },
  ocaso: {
    sol: [1.2, 0.96, 0.8], sombra: [0.42, 0.44, 0.74], rumbo: [0.7, 0.5, 0.5],
    cielo: ['#35308f', '#ff9a76', '#c98bb0'], agua: '#2b86bd',
    velo: 'linear-gradient(160deg, rgb(255 120 80 / .55), transparent 45%, rgb(50 20 120 / .75))', mezcla: 'soft-light',
    brillo: 'radial-gradient(60% 45% at 20% 0%, rgb(255 150 110 / .45), transparent 75%)',
  },
};

// [lon, lat, zoom, rumbo, inclinación, margen de abajo (0.3 si falta)]; «alta» es la toma vertical para celulares.
const PORTADAS = {
  'laguna-de-los-milagros': ['atardecer', [-75.99485, -9.1453, 17.6, -14, 80, 0.16], [-75.9948, -9.1449, 16.9, -14, 76]],
  'catarata-cachiyacu': ['manana', [-75.97035, -9.0797, 19.7, 44, 77], [-75.97045, -9.07975, 19.3, 44, 75]],
  'bosque-renaco': ['selva', [-76.0243, -9.1353, 18.1, 15, 78], [-76.0245, -9.1352, 17.7, 15, 76]],
  'laguna-mistica': ['bruma', [-76.0001, -9.1362, 17.6, -38, 80, 0.16], [-75.9999, -9.136, 17.1, -38, 76]],
  'cueva-del-dios-eros': ['ocaso', [-76.00095, -9.1212, 19.35, 240, 72, 0.12], [-76.00095, -9.12125, 19.2, 240, 68]],
};
const tomas = [['mapa', 'dia', [-76.01, -9.108, 12.35, -18, 60], 1600, 900]];
for (const [nombre, [ambiente, ancha, alta]] of Object.entries(PORTADAS)) {
  tomas.push([nombre, ambiente, ancha, 1920, 1080], [`${nombre}-alta`, ambiente, alta, 840, 1400]);
}

const pedidas = process.argv.slice(2);
const navegador = await puppeteer.launch({
  executablePath: CHROME, headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
});
const pagina = await navegador.newPage();
await mkdir('public/vistas', { recursive: true });
for (const [nombre, ambiente, camara, width, height] of tomas) {
  if (pedidas.length && !pedidas.some((p) => nombre.startsWith(p))) continue;
  await pagina.setViewport({ width, height });
  await pagina.goto(`${SITIO}/mapa`, { waitUntil: 'load' });
  await pagina.waitForSelector('.lugar');
  await pagina.addStyleTag({ content: '.cabecera,.controles,.maplibregl-control-container,.lugar{display:none!important}#contenido{height:100dvh!important;padding:0!important}.velo{position:fixed;inset:0;z-index:9;pointer-events:none}' });
  await pagina.evaluate((a, [lon, lat, zoom, bearing, pitch, margen = 0.3], esMapa) => {
    const { mapa, LUZ } = window;
    Object.assign(LUZ, { sol: a.sol, sombra: a.sombra, rumbo: a.rumbo });
    mapa.resize();
    if (!esMapa) mapa.setLayoutProperty('exterior', 'visibility', 'none');
    for (const capa of ['limite', 'limite-halo', 'referencias', 'servicios', 'caserios', 'poblados', 'senderos']) mapa.setLayoutProperty(capa, 'visibility', 'none');
    mapa.setPaintProperty('agua', 'fill-color', a.agua);
    mapa.setSky({
      'sky-color': a.cielo[0], 'horizon-color': a.cielo[1], 'fog-color': a.cielo[2],
      'sky-horizon-blend': 0.75, 'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.45,
    });
    mapa.setMaxZoom(20);
    // El lugar queda en la mitad de arriba: abajo van el nombre y los botones.
    mapa.jumpTo({ center: [lon, lat], zoom, bearing, pitch, padding: { top: 0, left: 0, right: 0, bottom: esMapa ? 0 : innerHeight * margen } });
    for (const [fondo, mezcla] of [[a.velo, a.mezcla], [a.brillo, 'screen']]) {
      if (!fondo) continue;
      const capa = document.createElement('div');
      capa.className = 'velo';
      capa.style.cssText = `background:${fondo};mix-blend-mode:${mezcla}`;
      document.body.append(capa);
    }
  }, AMBIENTES[ambiente], camara, nombre === 'mapa');
  await new Promise((r) => setTimeout(r, 4500));
  await pagina.screenshot({ path: `public/vistas/${nombre}.webp`, type: 'webp', quality: 80 });
  console.log(nombre);
}
// Vista general con los cinco lugares, para la página del mapa en equipos sin WebGL2.
for (const [nombre, width, height] of [['mapa-lugares', 1440, 900], ['mapa-lugares-alta', 460, 960]]) {
  if (pedidas.length && !pedidas.some((p) => nombre.startsWith(p))) continue;
  await pagina.setViewport({ width, height, deviceScaleFactor: 2 });
  await pagina.goto(`${SITIO}/mapa`, { waitUntil: 'load' });
  await pagina.waitForSelector('.lugar');
  await pagina.addStyleTag({ content: '.cabecera,.controles,.maplibregl-control-container{display:none!important}#contenido{height:100dvh!important}' });
  await pagina.evaluate(() => window.mapa.resize());
  await pagina.evaluate(() => document.querySelector('.suelto')?.click());
  await new Promise((r) => setTimeout(r, 6000));
  await pagina.screenshot({ path: `public/vistas/${nombre}.webp`, type: 'webp', quality: 76 });
  console.log(nombre);
}

// Imagen fija de cada ruta, para equipos sin 3D (WebGL2): se muestra en lugar del mapa.
const RECURSOS = JSON.parse(await readFile('public/datos/recursos.json', 'utf8'));
for (const { slug } of RECURSOS) {
  const nombre = `ruta-${slug}`;
  if (pedidas.length && !pedidas.some((p) => nombre.startsWith(p))) continue;
  await pagina.setViewport({ width: 1100, height: 1000, deviceScaleFactor: 2 });
  await pagina.goto(`${SITIO}/lugar/${slug}`, { waitUntil: 'load' });
  await pagina.waitForSelector('#ruta');
  await pagina.evaluate(() => document.querySelector('#ruta').scrollIntoView({ behavior: 'instant' }));
  await pagina.waitForSelector('.mapa .maplibregl-canvas');
  await pagina.addStyleTag({ content: '.controles,.maplibregl-ctrl-bottom-right,.maplibregl-ctrl-bottom-left{display:none!important}' });
  await new Promise((r) => setTimeout(r, 3000));
  await pagina.click('[data-accion="ruta"]');
  await new Promise((r) => setTimeout(r, 5000));
  const marco = await pagina.$('.mapa-marco');
  await marco.screenshot({ path: `public/vistas/${nombre}.webp`, type: 'webp', quality: 78 });
  console.log(nombre);
}
await navegador.close();
