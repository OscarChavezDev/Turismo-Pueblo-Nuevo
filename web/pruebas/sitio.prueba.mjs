// Pruebas de la guía en Chrome, contra el servidor real con la página compilada (docs/05-pruebas.md).
// Uso: npm run build && npm run prueba      (si Chrome está en otro lugar: CHROME=ruta npm run prueba)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { abrirChrome, arrancarServidor, CELULAR, espera, PC, pestana, recorrer } from './apoyo.mjs';

let servidor;
let chrome;
let lugares;
before(async () => {
  servidor = await arrancarServidor();
  chrome = await abrirChrome();
  lugares = await (await fetch(`${servidor.url}/datos/recursos.json`)).json();
});
after(async () => {
  await chrome?.close();
  await servidor?.cerrar();
});

const rutas = () => ['/', ...lugares.map((l) => `/lugar/${l.slug}`), '/mapa', '/admin', '/qr'];

test('el manual abre con todas sus capturas', async () => {
  const { pagina, contexto, errores } = await pestana(chrome, { pantalla: CELULAR, tema: 'oscuro' });
  await pagina.goto(`${servidor.url}/manual.html`, { waitUntil: 'load' });
  await recorrer(pagina);
  const imagenes = await pagina.$$eval('img', (lista) => Promise.all(lista.map(async (i) => { await i.decode().catch(() => {}); return i.naturalWidth; })));
  const contraste = await pagina.evaluate(revisarContraste);
  const desborde = await pagina.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await contexto.close();
  assert.deepEqual(errores, []);
  assert.ok(imagenes.length >= 7 && imagenes.every((ancho) => ancho > 0), String(imagenes));
  assert.deepEqual(contraste, []);
  assert.equal(desborde, 0);
});
const COMBINACIONES = [
  { idioma: 'es', tema: 'claro' },
  { idioma: 'en', tema: 'oscuro' },
];

test('todas las páginas abren sin errores ni desbordes, en celular y PC, en ambos idiomas y modos', async () => {
  const problemas = [];
  for (const pantalla of [PC, CELULAR]) {
    for (const { idioma, tema } of COMBINACIONES) {
      const { pagina, contexto, errores } = await pestana(chrome, { pantalla, idioma, tema });
      for (const ruta of rutas()) {
        errores.length = 0;
        await pagina.goto(servidor.url + ruta, { waitUntil: 'load' });
        await pagina.waitForSelector('h1', { timeout: 15000 });
        await espera(ruta === '/mapa' ? 2500 : 400);
        const r = await pagina.evaluate(() => ({
          desborde: document.documentElement.scrollWidth - innerWidth,
          lang: document.documentElement.lang,
          tema: document.documentElement.dataset.tema,
        }));
        const donde = `${pantalla.width}px ${idioma}/${tema} ${ruta}`;
        if (r.desborde > 0) problemas.push(`${donde}: desborda ${r.desborde}px`);
        if (r.lang !== idioma || r.tema !== tema) problemas.push(`${donde}: lang=${r.lang} tema=${r.tema}`);
        for (const e of errores) problemas.push(`${donde}: ${e}`);
      }
      await contexto.close();
    }
  }
  assert.deepEqual(problemas, []);
});

test('en inglés no quedan textos de la interfaz en español', async () => {
  // Frases propias de la interfaz; los nombres de los lugares sí van en español.
  const FRASES = ['Cómo llegar', 'Ingreso libre', 'Ver la ruta', 'Ten en cuenta', 'Todos los lugares', 'Desde Tingo María',
    'Por carretera', 'A pie', 'Libre', 'Antes de salir', 'Ver todo', 'Sin conexión', 'Confirmado por', 'Recorrer', 'Guía con GPS',
    'Qué hay', 'Así se ve', 'También cerca', 'Lugares', 'Foto real', 'por persona', 'de viaje'];
  const { pagina, contexto } = await pestana(chrome, { pantalla: CELULAR, idioma: 'en' });
  const encontrados = [];
  for (const ruta of rutas().filter((r) => r !== '/admin' && r !== '/qr')) {
    await pagina.goto(servidor.url + ruta, { waitUntil: 'load' });
    await pagina.waitForSelector('h1');
    await recorrer(pagina);
    const texto = await pagina.evaluate(() => document.body.innerText);
    for (const f of FRASES) if (new RegExp(`(^|[^\\p{L}])${f}([^\\p{L}]|$)`, 'u').test(texto)) encontrados.push(`${ruta}: «${f}»`);
  }
  await contexto.close();
  assert.deepEqual(encontrados, []);
});

/** Revisa en la página abierta el contraste de cada texto con su fondo (WCAG 2.2, nivel AA). */
function revisarContraste() {
  const leer = (c) => {
    const v = (c.match(/[\d.]+/g) ?? []).map(Number);
    if (c.startsWith('color(srgb')) return [v[0] * 255, v[1] * 255, v[2] * 255, v[3] ?? 1];
    return [v[0] ?? 0, v[1] ?? 0, v[2] ?? 0, v[3] ?? (c.startsWith('rgba') ? 0 : 1)];
  };
  const sobre = (arriba, abajo) => [0, 1, 2].map((i) => arriba[i] * arriba[3] + abajo[i] * (1 - arriba[3])).concat(1);
  const luz = ([r, g, b]) => [r, g, b].map((c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; })
    .reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  // Textos sobre fotos o el mapa: llevan su propio degradado oscuro y se revisan a ojo.
  const SOBRE_IMAGEN = '.tarjeta, .portada, .ficha-cabeza, .invitacion, .miniatura, .mapa-marco, .sin-mapa, .visor, .oculto, svg'
    + (document.body.classList.contains('con-portada') && !document.body.classList.contains('abajo') ? ', .cabecera' : '');
  const fondo = (el) => {
    const capas = [];
    for (let e = el; e; e = e.parentElement) {
      const estilo = getComputedStyle(e);
      if (estilo.backgroundImage !== 'none') return null;
      const c = leer(estilo.backgroundColor);
      if (c[3] > 0) capas.push(c);
      if (c[3] >= 1) break;
    }
    return capas.reverse().reduce((abajo, arriba) => sobre(arriba, abajo), [255, 255, 255, 1]);
  };
  const fallas = [];
  for (const el of document.querySelectorAll('body *')) {
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    if (el.closest(SOBRE_IMAGEN) || el.closest('[disabled]')) continue;
    const caja = el.getBoundingClientRect();
    const estilo = getComputedStyle(el);
    if (!caja.width || !caja.height || estilo.visibility === 'hidden') continue;
    const f = fondo(el);
    if (!f) continue;
    let opacidad = 1;
    for (let e = el; e; e = e.parentElement) opacidad *= Number(getComputedStyle(e).opacity);
    const t = leer(estilo.color);
    const tinta = sobre([t[0], t[1], t[2], t[3] * opacidad], f);
    const [a, b] = [luz(tinta), luz(f)].sort((x, y) => y - x);
    const contraste = (a + 0.05) / (b + 0.05);
    const tamano = parseFloat(estilo.fontSize);
    const grande = tamano >= 24 || (tamano >= 18.66 && Number(estilo.fontWeight) >= 700);
    const minimo = grande ? 3 : 4.5;
    if (contraste < minimo) {
      fallas.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} «${el.textContent.trim().slice(0, 30)}» ${contraste.toFixed(2)} < ${minimo}`);
    }
  }
  return fallas;
}

test('contraste suficiente de todos los textos en modo claro y oscuro (WCAG AA)', async () => {
  const fallas = [];
  for (const tema of ['claro', 'oscuro']) {
    for (const pantalla of [PC, CELULAR]) {
      const { pagina, contexto } = await pestana(chrome, { pantalla, tema, idioma: 'es' });
      for (const ruta of ['/', '/lugar/laguna-de-los-milagros', '/lugar/laguna-mistica', '/admin', '/qr']) {
        await pagina.goto(servidor.url + ruta, { waitUntil: 'load' });
        await pagina.waitForSelector('h1');
        await recorrer(pagina);
        await pagina.evaluate(() => scrollTo({ top: 300, behavior: 'instant' }));
        await espera(200);
        for (const f of await pagina.evaluate(revisarContraste)) fallas.push(`${tema} ${pantalla.width}px ${ruta}: ${f}`);
      }
      await contexto.close();
    }
  }
  assert.deepEqual([...new Set(fallas)], []);
});

test('el idioma y el modo elegidos se recuerdan al volver', async () => {
  const { pagina, contexto } = await pestana(chrome, { pantalla: CELULAR });
  await pagina.goto(`${servidor.url}/lugar/bosque-renaco`, { waitUntil: 'load' });
  await pagina.waitForSelector('h1');
  const antes = await pagina.evaluate(() => document.documentElement.dataset.tema);
  await pagina.click('#cambiar-idioma');
  await pagina.click('#cambiar-tema');
  await pagina.reload({ waitUntil: 'load' });
  await pagina.waitForSelector('h1');
  const despues = await pagina.evaluate(() => ({
    lang: document.documentElement.lang,
    tema: document.documentElement.dataset.tema,
    barra: document.querySelector('meta[name="theme-color"]').content,
    ruta: document.querySelector('#titulo-ruta').textContent,
  }));
  await contexto.close();
  assert.equal(despues.lang, 'en');
  assert.notEqual(despues.tema, antes);
  assert.equal(despues.barra, despues.tema === 'oscuro' ? '#0c1613' : '#083328');
  assert.equal(despues.ruta, 'How to get there');
});

test('el mapa abre y pasa a la noche con el modo oscuro', async () => {
  const { pagina, contexto, errores } = await pestana(chrome, { pantalla: PC, tema: 'claro' });
  await pagina.goto(`${servidor.url}/mapa`, { waitUntil: 'load' });
  await pagina.waitForSelector('.maplibregl-canvas');
  await pagina.waitForSelector('.lugar');
  await espera(4000);
  /** Brillo medio de lo que se ve del mapa, de 0 a 255. */
  const brillo = async () => {
    const png = await pagina.screenshot({ encoding: 'base64', clip: { x: 0, y: 200, width: 1366, height: 400 } });
    return pagina.evaluate(async (png) => {
      const img = new Image();
      img.src = `data:image/png;base64,${png}`;
      await img.decode();
      const lienzo = new OffscreenCanvas(img.width, img.height);
      const ctx = lienzo.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const { data } = ctx.getImageData(0, 0, img.width, img.height);
      let suma = 0;
      for (let i = 0; i < data.length; i += 4) suma += (data[i] + data[i + 1] + data[i + 2]) / 3;
      return suma / (data.length / 4);
    }, png);
  };
  const dia = await brillo();
  await pagina.click('#cambiar-tema');
  await espera(1500);
  const noche = await brillo();
  await contexto.close();
  assert.deepEqual(errores, []);
  assert.ok(noche < dia * 0.75, `de día ${dia.toFixed(0)}, de noche ${noche.toFixed(0)}`);
});

test('sin WebGL2 se ve el mapa en imagen y no se descarga el mapa interactivo', async () => {
  const { pagina, contexto } = await pestana(chrome, { pantalla: CELULAR, sinWebGL2: true });
  const pedidos = [];
  pagina.on('request', (r) => pedidos.push(r.url()));
  await pagina.goto(`${servidor.url}/mapa`, { waitUntil: 'load' });
  await pagina.waitForSelector('.sin-mapa.con-imagen img');
  const general = await pagina.$eval('.sin-mapa img', async (img) => { await img.decode(); return img.naturalWidth; });
  await pagina.goto(`${servidor.url}/lugar/catarata-cachiyacu#ruta`, { waitUntil: 'load' });
  await pagina.waitForSelector('.sin-mapa.con-imagen img');
  const ruta = await pagina.$eval('.sin-mapa img', async (img) => { await img.decode(); return img.naturalWidth; });
  await contexto.close();
  assert.ok(general > 0 && ruta > 0);
  assert.ok(!pedidos.some((u) => /\/assets\/mapa-/.test(u)), 'se descargó el mapa interactivo');
});

test('acceso municipal: contraseña errada, aviso en dos idiomas sin HTML, confirmar y retirar', async () => {
  const { pagina, contexto, errores } = await pestana(chrome, { pantalla: CELULAR, idioma: 'es' });
  const entrar = async (clave) => {
    await pagina.goto(`${servidor.url}/admin`, { waitUntil: 'load' });
    await pagina.waitForSelector('input[name=nombre]');
    await pagina.type('input[name=nombre]', servidor.cuenta.nombre);
    await pagina.type('input[name=clave]', clave);
    await pagina.click('.admin-entrar button');
  };
  await entrar('no-es-la-clave');
  await pagina.waitForFunction(() => document.querySelector('.admin-entrar .mensaje')?.textContent.length > 0);
  assert.match(await pagina.$eval('.admin-entrar .mensaje', (e) => e.textContent), /incorrectos/);

  await entrar(servidor.cuenta.clave);
  await pagina.waitForSelector('[data-nuevo="laguna-mistica"]');
  await pagina.click('[data-nuevo="laguna-mistica"]');
  const form = '.admin-form[data-lugar="laguna-mistica"]';
  await pagina.select(`${form} select`, 'cerrado');
  await pagina.type(`${form} textarea[name=texto]`, '<b>Camino</b> cerrado por derrumbe');
  await pagina.type(`${form} textarea[name=textoEn]`, 'Road closed by a landslide');
  await pagina.click(`${form} [type=submit]`);
  await pagina.waitForFunction(() => /publicado/.test(document.querySelector('.admin .mensaje[role=status]')?.textContent));

  await pagina.goto(`${servidor.url}/lugar/laguna-mistica`, { waitUntil: 'load' });
  await pagina.waitForSelector('.estado-ficha .aviso');
  const es = await pagina.$eval('.estado-ficha', (e) => ({ texto: e.innerText, negrita: !!e.querySelector('.aviso b'), sello: e.querySelector('.sello').className }));
  assert.match(es.texto, /<b>Camino<\/b> cerrado por derrumbe/);
  assert.equal(es.negrita, false);
  assert.match(es.sello, /sello-cerrado/);
  await pagina.click('#cambiar-idioma');
  await pagina.waitForFunction(() => /Road closed/.test(document.querySelector('.estado-ficha')?.innerText));
  await pagina.click('#cambiar-idioma');

  await pagina.goto(`${servidor.url}/admin`, { waitUntil: 'load' });
  await pagina.waitForSelector('[data-retirar]');
  pagina.once('dialog', (d) => d.accept());
  await pagina.click('[data-retirar]');
  await pagina.waitForFunction(() => /retirado/.test(document.querySelector('.admin .mensaje[role=status]')?.textContent));
  await pagina.click('[data-accion="todo"]');
  await pagina.waitForFunction(() => /confirmados/.test(document.querySelector('.admin .mensaje[role=status]')?.textContent));
  const estado = await (await fetch(`${servidor.url}/api/estado`)).json();
  await contexto.close();
  assert.deepEqual(estado.lugares['laguna-mistica'].avisos, []);
  assert.ok(Object.values(estado.lugares).every((l) => l.estado === 'apto'));
  // El 401 de la contraseña errada es a propósito.
  assert.deepEqual(errores.filter((e) => !/^401 .*\/api\/sesion$|status of 401/.test(e)), []);
});

test('ruta desde mi ubicación: desde la Plaza coincide con la ruta guardada y desde Lima avisa', async () => {
  const rutas = await (await fetch(`${servidor.url}/datos/rutas.json`)).json();
  // Cada ubicación en una pestaña nueva: el navegador guarda la última posición un minuto.
  const desde = async ([lon, lat]) => {
    const { pagina, contexto } = await pestana(chrome, { pantalla: PC, idioma: 'es' });
    await contexto.overridePermissions(servidor.url, ['geolocation']);
    await pagina.setGeolocation({ latitude: lat, longitude: lon, accuracy: 10 });
    await pagina.goto(`${servidor.url}/lugar/laguna-de-los-milagros#ruta`, { waitUntil: 'load' });
    await pagina.waitForSelector('.maplibregl-canvas');
    await pagina.click('[data-accion="desde-aqui"]');
    await pagina.waitForFunction(() => /carretera/.test(document.querySelector('.ruta-aviso')?.textContent), { timeout: 30000 });
    const texto = await pagina.$eval('.ruta-aviso', (e) => e.textContent);
    await contexto.close();
    return texto;
  };
  const plaza = await desde(rutas['laguna-de-los-milagros'].via[0]);
  const lima = await desde([-77.0428, -12.0464]);
  const km = Number(plaza.match(/([\d.]+) km por carretera/)[1]);
  assert.ok(Math.abs(km - rutas['laguna-de-los-milagros'].metros / 1000) <= 0.2, plaza);
  assert.match(lima, /fuera de la zona/);
});

test('paso a paso de las 5 rutas, en español e inglés (km crecientes, salida y llegada)', async () => {
  for (const idioma of ['es', 'en']) {
    const { pagina, contexto, errores } = await pestana(chrome, { pantalla: CELULAR, idioma });
    for (const lugar of lugares) {
      await pagina.goto(`${servidor.url}/lugar/${lugar.slug}#ruta`, { waitUntil: 'load' });
      await pagina.waitForSelector('.hoja:not([hidden])', { timeout: 30000 });
      const pasos = await pagina.$$eval('.hoja-lista li', (lista) => lista.map((li) => ({
        giro: li.dataset.giro, km: li.querySelector('.hoja-km').textContent, texto: li.textContent.trim().replace(/\s+/g, ' '),
      })));
      const metros = pasos.map((p) => (p.km.startsWith('km') ? Number(p.km.slice(3)) * 1000 : Number.parseFloat(p.km)));
      const detalle = `${idioma} ${lugar.slug}: ${pasos.map((p) => p.texto).join(' / ')}`;
      assert.equal(pasos[0].giro, 'salida', detalle);
      assert.match(pasos[0].texto, /Plaza de Armas/, detalle);
      assert.ok(['fin', 'pie'].includes(pasos.at(-1).giro), detalle);
      assert.ok(pasos.at(-1).texto.includes(lugar.nombre), detalle);
      assert.ok(metros.every((m, i) => i === 0 || m >= metros[i - 1]), detalle);
      assert.ok(metros.at(-1) > 20000, detalle);
      assert.ok(pasos.filter((p) => p.giro !== 'pasa').length <= 12, detalle);
      assert.doesNotMatch(detalle, /undefined|null|NaN/);
      if (idioma === 'en') assert.doesNotMatch(detalle, /\b(Gira|Sigue|Pasas|Llegas|Camina|Mantente|Sal de)\b/, detalle);
    }
    await contexto.close();
    assert.deepEqual(errores, []);
  }
});

test('modo «Ir»: sigue el GPS, avisa giros, recalcula al salirse, llega y sale con «Salir» o «atrás»', async () => {
  const ruta = (await (await fetch(`${servidor.url}/datos/rutas.json`)).json())['laguna-de-los-milagros'];
  const linea = [...ruta.via, ...ruta.pie.slice(1)];
  const largo = (a, b) => Math.hypot((a[0] - b[0]) * 109900, (a[1] - b[1]) * 110600);
  const largos = [0];
  for (let i = 1; i < linea.length; i++) largos.push(largos[i - 1] + largo(linea[i - 1], linea[i]));
  const en = (m) => {
    const i = Math.max(1, largos.findIndex((l) => l >= m));
    if (m >= largos.at(-1)) return linea.at(-1);
    const f = (m - largos[i - 1]) / (largos[i] - largos[i - 1]);
    return [linea[i - 1][0] + (linea[i][0] - linea[i - 1][0]) * f, linea[i - 1][1] + (linea[i][1] - linea[i - 1][1]) * f];
  };
  const { pagina, contexto, errores } = await pestana(chrome, { pantalla: CELULAR, tema: 'oscuro' });
  await contexto.overridePermissions(servidor.url, ['geolocation']);
  const ir = async ([lon, lat]) => { await pagina.setGeolocation({ latitude: lat, longitude: lon, accuracy: 8 }); await espera(1300); };
  const leer = () => pagina.evaluate(() => Object.fromEntries(['dist', 'texto', 'luego', 'falta'].map((k) => [k, document.querySelector(`.ir-${k}`)?.textContent ?? ''])));
  const km = (falta) => Number.parseFloat(falta.replace(/^\D+/, '')) * (/ km/.test(falta) ? 1000 : 1);
  await ir(linea[0]);
  await pagina.goto(`${servidor.url}/lugar/laguna-de-los-milagros#ruta`, { waitUntil: 'load' });
  const ficha = pagina.url();
  // Se pulsa apenas aparece el botón, sin esperar al mapa: debe arrancar igual.
  await pagina.waitForSelector('[data-accion="ir"]');
  await pagina.click('[data-accion="ir"]');
  await pagina.waitForFunction(() => document.querySelector('.ir-falta')?.textContent, { timeout: 30000 });

  await ir(en(300));
  await ir(en(310));
  const giro = await leer();
  assert.match(giro.texto, /derecha.*PE-18A/, JSON.stringify(giro));
  assert.match(giro.dist, /^En 1\d0 m$/, JSON.stringify(giro));
  const enPantalla = await pagina.$$eval('.ir-cartel, .ir-barra', (cajas) => cajas.every((c) => {
    const r = c.getBoundingClientRect();
    return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
  }));
  assert.ok(enPantalla);

  await ir(en(4000));
  await ir(en(4010));
  const lejos = await leer();
  assert.match(lejos.texto, /^Sigue por .*PE-18A/, JSON.stringify(lejos));
  assert.ok(km(lejos.falta) < km(giro.falta), `${lejos.falta} / ${giro.falta}`);

  // 400 m al costado de la carretera, varias lecturas: se busca otro camino desde ahí.
  const sobre = await (async () => { await ir(en(8000)); await ir(en(8010)); return leer(); })();
  const [lon, lat] = en(8000);
  await espera(10000);
  for (let k = 0; k < 6; k++) await ir([lon + 0.0036 + k * 0.00002, lat]);
  await pagina.waitForFunction((antes) => document.querySelector('.ir-falta').textContent !== antes, { timeout: 20000 }, sobre.falta);
  assert.ok(km((await leer()).falta) > km(sobre.falta), 'tras recalcular, desde el costado falta más');

  await ir(linea.at(-1));
  await ir(linea.at(-1));
  assert.match((await leer()).texto, /Llegaste a Laguna de los Milagros/);

  await pagina.click('.ir-salir');
  await espera(800);
  const fuera = await pagina.evaluate(() => [document.body.classList.contains('navegando'), !!document.querySelector('.ir-cartel'), location.href]);
  assert.deepEqual(fuera, [false, false, ficha]);

  // El botón «atrás» del celular sale del modo, no de la página.
  await pagina.click('[data-accion="ir"]');
  await pagina.waitForSelector('.ir-cartel');
  await pagina.goBack();
  await espera(800);
  const atras = await pagina.evaluate(() => [document.body.classList.contains('navegando'), !!document.querySelector('.ir-cartel'), location.href]);
  assert.deepEqual(atras, [false, false, ficha]);
  await contexto.close();
  assert.deepEqual(errores, []);
});

test('sin señal: después de la primera visita la guía y el mapa abren sin internet', async () => {
  const { pagina, contexto } = await pestana(chrome, { pantalla: CELULAR });
  await pagina.goto(`${servidor.url}/`, { waitUntil: 'load' });
  await pagina.waitForSelector('.tarjeta');
  await pagina.evaluate(() => navigator.serviceWorker.ready);
  await pagina.waitForFunction(async () => {
    let n = 0;
    for (const k of await caches.keys()) n += (await (await caches.open(k)).keys()).length;
    return n > 100;
  }, { timeout: 60000, polling: 1000 });
  await pagina.setOfflineMode(true);
  for (const trabajador of chrome.targets().filter((t) => t.type() === 'service_worker')) {
    const sesion = await trabajador.createCDPSession();
    await sesion.send('Network.enable').catch(() => {});
    await sesion.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 }).catch(() => {});
  }
  const resultado = {};
  for (const ruta of ['/lugar/cueva-del-dios-eros', '/mapa', '/']) {
    await pagina.goto(servidor.url + ruta, { waitUntil: 'load' });
    await espera(3000);
    resultado[ruta] = await pagina.evaluate(() => ({ h1: !!document.querySelector('h1'), mapa: !!document.querySelector('.maplibregl-canvas'), tarjetas: document.querySelectorAll('.tarjeta').length }));
  }
  await contexto.close();
  assert.ok(resultado['/lugar/cueva-del-dios-eros'].h1);
  assert.ok(resultado['/mapa'].mapa);
  assert.equal(resultado['/'].tarjetas, lugares.length);
});

test('carga en un celular lento (CPU ×4, 4G lenta): la portada se ve en menos de 5 s', async () => {
  const { pagina, contexto } = await pestana(chrome, { pantalla: CELULAR });
  const cdp = await pagina.createCDPSession();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Network.enable');
  // 4G lenta: 1,6 Mbit/s de bajada y 150 ms de demora.
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 90_000 });
  const inicio = Date.now();
  await pagina.goto(`${servidor.url}/`, { waitUntil: 'domcontentloaded' });
  await pagina.waitForSelector('.portada-nombre');
  await pagina.waitForFunction(() => [...document.querySelectorAll('.escena.activa img')].some((i) => i.complete && i.naturalWidth));
  const segundos = (Date.now() - inicio) / 1000;
  const bytes = await pagina.evaluate(() => performance.getEntriesByType('resource').reduce((s, r) => s + r.transferSize, 0)
    + performance.getEntriesByType('navigation')[0].transferSize);
  await contexto.close();
  console.log(`  portada visible en ${segundos.toFixed(1)} s, ${(bytes / 1024).toFixed(0)} KB descargados`);
  assert.ok(segundos < 5, `${segundos} s`);
});

test('filtros por tipo y por ingreso libre (RF-03, RN-05)', async () => {
  const { pagina, contexto } = await pestana(chrome, { pantalla: CELULAR, idioma: 'es' });
  await pagina.goto(`${servidor.url}/`, { waitUntil: 'load' });
  await pagina.waitForSelector('.tarjeta');
  const nombres = () => pagina.$$eval('.rejilla .tarjeta h3', (h) => h.map((e) => e.textContent));
  await pagina.click('.filtros [data-tipo="laguna"]');
  const lagunas = await nombres();
  await pagina.click('.filtros [data-tipo=""]');
  await pagina.click('.filtros [data-libre]');
  const libres = await nombres();
  const precios = await pagina.$$eval('.rejilla .tarjeta .datos li:first-child', (l) => l.map((e) => e.textContent));
  await pagina.click('.filtros [data-tipo="cueva"]');
  const vacio = await pagina.$eval('.rejilla', (e) => e.textContent.trim());
  await contexto.close();
  assert.deepEqual(lagunas.sort(), lugares.filter((l) => l.tipo === 'laguna').map((l) => l.nombre).sort());
  assert.deepEqual(libres.sort(), lugares.filter((l) => !l.costo).map((l) => l.nombre).sort());
  assert.ok(precios.every((p) => p === 'Libre'), String(precios));
  assert.match(vacio, /Prueba con otro filtro/);
});

test('cada cartel QR lleva a la ficha de su lugar (RF-11)', async () => {
  const { pagina, contexto } = await pestana(chrome, { pantalla: PC });
  await pagina.goto(`${servidor.url}/qr`, { waitUntil: 'load' });
  await pagina.waitForSelector('.cartel-qr svg');
  const enlaces = await pagina.$$eval('.cartel-qr', (c) => c.map((e) => e.getAttribute('aria-label').replace('Código QR que abre ', '')));
  await contexto.close();
  assert.deepEqual(enlaces, lugares.map((l) => `${servidor.url}/lugar/${l.slug}?desde=qr`));
  for (const enlace of enlaces) assert.equal((await fetch(enlace)).status, 200);
});
