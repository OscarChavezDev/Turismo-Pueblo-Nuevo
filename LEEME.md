# Guía turística interactiva de Pueblo Nuevo

Sitio web de los cinco recursos turísticos del distrito, con ficha y ruta de cada lugar y un mapa 3D. Funciona también sin señal.

| Carpeta | Contenido |
|---|---|
| `docs/` | Requisitos, diseño, despliegue (`03-despliegue.md`: demostración gratis en Vercel + Render) y plan de pruebas (`05-pruebas.md`). El manual del acceso municipal es `web/public/manual.html` (en la guía: `/manual.html`) |
| `web/` | La página |
| `herramientas/` | Programas que preparan los datos y el mapa |
| `fotos/` | Fotos por lugar y sus condiciones de uso |
| `servidor/` | Servidor propio: sirve la página y guarda estado, avisos y cuentas |

`mapa_pueblo_nuevo.html` es el prototipo inicial; no forma parte del sistema.

## Ver la guía en esta computadora

Se necesita Node.js 22 o posterior.

```
cd web
npm install
npm run build
npm run preview
```

Luego abre http://localhost:4173. Para programar con recarga automática, usa `npm run dev`.

El uso sin señal solo se activa en `localhost` o con HTTPS.

## Actualizar los datos

Los Excel de esta carpeta son la fuente. Se necesita Python con `openpyxl`; para los pasos 4 y 5, además `rasterio`, `numpy` y `pillow`. Los programas se ejecutan en este orden, desde esta carpeta:

| # | Programa | Qué hace |
|---|---|---|
| 1 | `python herramientas/preparar_datos.py` | Lugares, servicios y puntos GPS desde los Excel, con los textos de `herramientas/textos.json` |
| 2 | `python herramientas/preparar_mapa.py` | Recorte de OpenStreetMap y del relieve. Para descargar de nuevo, borra antes `herramientas/cache` |
| 3 | `python herramientas/preparar_rutas.py` | Rutas desde la Plaza de Armas hasta cada lugar, y la red de carreteras (`red.json`) para la ruta desde la ubicación del turista |
| 4 | `python herramientas/preparar_detalles.py` | Suelo, casas, árboles y adornos del mapa 3D |
| 5 | `python herramientas/preparar_fotos.py` | Fotos de `fotos/` (las anotadas en `fotos/fuentes.csv`) en tamaño web |
| 6 | `npm run vistas` (en `web/`) | Vistas 3D de la portada y las fichas, e imágenes fijas de cada ruta para equipos sin 3D. Necesita `npm run dev` abierto en otra ventana y Google Chrome |

Después, `npm run build` en `web/`.

**Antes de publicar**, en `web/`: `npm run build && npm run prueba` (13 pruebas en Chrome contra el servidor real; ver `docs/05-pruebas.md`). Si cambia el acceso municipal, `npm run capturas` rehace las imágenes del manual.

Para cambiar los textos de un lugar (lema, descripción, cómo llegar, consejos), edita `herramientas/textos.json` y repite desde el paso 1.

## Servidor (estado, avisos y acceso municipal)

Se necesita Node.js 24 o posterior. Primero compila la página (`npm run build` en `web/`), luego:

```
cd servidor
npm install
npm run usuario -- crear <nombre> administrador
npm run inicio
```

La guía queda en http://localhost:8787 y el acceso municipal en http://localhost:8787/admin. La base de datos se crea sola en `servidor/datos/guia.db`; para respaldarla basta copiar ese archivo. Al publicar con HTTPS, arranca con `SEGURO=1` (y `PROXY=1` si hay un Nginx o Caddy delante). Pruebas: `npm run prueba`.
