// Guarda la guía completa en el celular. Cada archivo se guarda con la huella de su
// contenido: al publicar una versión nueva solo se descarga lo que cambió.
const ARCHIVOS = __ARCHIVOS__;
const CACHE = 'guia-pueblo-nuevo';
const clave = (ruta) => `${ruta}?v=${ARCHIVOS[ruta]}`;

self.addEventListener('install', (evento) => {
  evento.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const pendientes = [];
    for (const ruta of Object.keys(ARCHIVOS)) {
      if (!(await cache.match(clave(ruta)))) pendientes.push(ruta);
    }
    // De ocho en ocho, para no saturar una conexión lenta.
    while (pendientes.length) {
      await Promise.all(pendientes.splice(0, 8).map(async (ruta) => {
        const respuesta = await fetch(ruta, { cache: 'no-cache' });
        if (!respuesta.ok) throw new Error(`${ruta}: ${respuesta.status}`);
        await cache.put(clave(ruta), respuesta);
      }));
    }
  })());
});

// La página avisa cuándo pasar a la versión nueva, para no cambiar archivos a mitad de una visita.
self.addEventListener('message', (evento) => {
  if (evento.data === 'activar') self.skipWaiting();
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const vigentes = new Set(Object.keys(ARCHIVOS).map(clave));
    for (const pedido of await cache.keys()) {
      const url = new URL(pedido.url);
      if (!vigentes.has(url.pathname + url.search)) await cache.delete(pedido);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (evento) => {
  const url = new URL(evento.request.url);
  if (evento.request.method !== 'GET' || url.origin !== location.origin) return;
  const ruta = evento.request.mode === 'navigate' && !url.pathname.startsWith('/api/')
    ? '/index.html'
    : url.pathname;
  if (!(ruta in ARCHIVOS)) return;
  evento.respondWith((async () => {
    const guardado = await (await caches.open(CACHE)).match(clave(ruta));
    return guardado ?? fetch(evento.request);
  })());
});
