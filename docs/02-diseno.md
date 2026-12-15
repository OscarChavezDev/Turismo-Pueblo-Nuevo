# Guía turística interactiva de Pueblo Nuevo: diseño del sistema

| | |
|---|---|
| Versión | 1.2: inglés y modo oscuro; fase 1 completa (14-dic-2026) |
| Fecha | 14 de diciembre de 2026 |
| Etapa | 2 de 5: diseño |
| Parte de | [01-requisitos.md](01-requisitos.md), versión 1.0 |

## 1. Idea general

La guía es una página web que se abre desde un enlace o un QR, sin instalar nada. Los datos del mapa y las fichas viajan con la página, así que sigue funcionando sin señal tras la primera visita. Solo lo que cambia a diario (estado, avisos) se consulta en línea.

```
 Celular del turista                        Internet
┌──────────────────────────┐      ┌───────────────────────────────┐
│ Guía web                 │◄─────┤ Alojamiento web (estático)    │
│  · mapa 2D/3D            │      │  página, mapa, fichas, fotos  │
│  · copia sin conexión    │      └───────────────────────────────┘
│                          │      ┌───────────────────────────────┐
│                          │◄─────┤ Servidor propio               │
└──────────────────────────┘      │  estado, avisos, cuentas      │
 Administrador municipal ────────►│                               │
                                  └───────────────────────────────┘
```

Si el servidor no responde, la guía muestra la última copia con su fecha.

## 2. Tecnología

| Parte | Decisión | Por qué |
|---|---|---|
| Mapa | MapLibre GL JS | Gratuito y de código abierto; el mismo mapa sirve en 2D y en 3D con relieve real |
| Datos del mapa | Recorte propio de OpenStreetMap (GeoJSON) y de un modelo de elevación (imágenes) | Sin claves ni cobro por visita; unos 7 MB que se guardan en el celular |
| Página | TypeScript + Vite, instalable como PWA | Ligera en celulares modestos |
| Servidor | Propio: Node.js + Fastify, en TypeScript | Mismo lenguaje que la página; un solo programa sirve la página, los datos y el panel |
| Base de datos | SQLite, en un solo archivo | Sin instalar ni administrar otro servicio; la copia de seguridad es copiar un archivo |
| Fotos | Carpeta del servidor, reducidas al subirlas | Sin servicios externos |
| Cuentas | Contraseñas cifradas con scrypt y sesión en cookie segura | Sin depender de terceros |
| Publicación | Se decide más adelante | El sistema solo necesita un equipo con Node.js y HTTPS |

**Para tener en cuenta al publicar:** el uso sin señal y la ubicación del turista solo funcionan con HTTPS. El alojamiento debe conservar los archivos entre reinicios, porque ahí viven la base de datos y las fotos; algunos planes gratuitos no lo hacen.

## 3. Pantallas de la fase 1

La guía es primero un sitio web: se recorren los lugares y, dentro de cada uno, su ruta. El mapa 3D completo es una página aparte. Cada página tiene su propia dirección, para compartirla o abrirla desde un QR.

| Dirección | Página |
|---|---|
| `/` | Inicio |
| `/lugar/{nombre}` | Ficha de un lugar |
| `/lugar/{nombre}#ruta` | Ficha abierta en su ruta |
| `/mapa` | Mapa 3D de todo el distrito |

### Inicio

```
┌─────────────────────────┐
│ ▲ Pueblo Nuevo  Lugares │
│                 Mapa 3D │
│ [ vista 3D del lugar,   │  portada a pantalla completa;
│   pantalla completa ]   │  cambia sola cada 7 s
│ LAGUNA DE LOS MILAGROS  │
│ S/ 5 · 40 min · 22.8 km │
│ [Conocer] [Cómo llegar] │
│ [mini][mini][mini] ▶    │  elegir lugar o pausar
├─────────────────────────┤
│ ¿A dónde quieres ir?    │  filtros por tipo y tarjetas
│ Distancias desde la Plaza│
│ Paseos que combinan bien│
│ Qué hacer · Mapa 3D     │
│ Antes de salir · Pie    │
└─────────────────────────┘
```

### Ficha

```
┌─────────────────────────┐
│ [   vista del lugar   ] │
│ LAGUNA DE LOS MILAGROS  │
│ ● Apto · confirmado ayer│  (paso 4)
│ ⚠ (aviso, si hay)       │  (paso 4)
│ S/ 5 │ 40 min* │ 22.8 km│
│ Qué es · Qué hacer      │
│ Cómo llegar, paso a paso│
│ [ mapa de la ruta ]     │  recorrer la ruta / ruta completa /
│                         │  ver la llegada
│ Consejos · Otros lugares│
│ * colectivo + caminata  │
└─────────────────────────┘
```

### Ruta

El mapa de la ficha enmarca el recorrido desde la Plaza de Armas. Línea continua para la carretera y punteada para el tramo a pie. El botón «Recorrer la ruta» sobrevuela el camino hasta el lugar. Para no atrapar el desplazamiento de la página en el celular, el mapa se mueve con dos dedos.

### Sin mapa interactivo

Si el equipo no tiene WebGL2 (celulares muy antiguos, o el 3D apagado en el navegador), no se descarga el mapa: la ficha muestra una imagen fija de la ruta (`/vistas/ruta-{lugar}.webp`) con los pasos escritos, y la página del mapa una vista general con los cinco lugares. Si el mapa falla por otro motivo, se ve la misma imagen con el detalle del error en letra chica.

### Acceso municipal (`/admin`)

Entrar con usuario y contraseña; «Todo sigue igual» confirma los cinco lugares; cada lugar tiene «Confirmar» y «Publicar aviso» (tipo, texto de hasta 280 caracteres y fecha de fin opcional); los avisos activos se retiran con «Retirar». Se resalta lo que vence en menos de un día.

### Mapa 3D

El distrito entero con relieve, casas, árboles y los cinco lugares. Al tocar un lugar, la cámara vuela hacia él y muestra un resumen con enlace a su ficha. Se carga solo al abrirlo, para que el inicio sea liviano.

### Acceso del administrador

```
┌─────────────────────────┐
│ Estado de los lugares   │
│ Última revisión: hace 2d│
│ [ TODO SIGUE IGUAL ]    │
│ Milagros   ● [Aviso]    │
│ Mística    ● [Aviso]    │
│ …                       │
└─────────────────────────┘
```

En una computadora, la lista queda fija a la izquierda y la ficha a la derecha.

## 4. Estilo visual

- **Ambiente:** moderno e inmersivo, con colores intensos de selva. Nada de neón ni aire de videojuego.
- **Portada:** vistas 3D del propio mapa a pantalla completa, cada lugar con su hora del día (atardecer, mañana, bruma…), y encima la foto real del lugar en un marco blanco con la etiqueta «Foto real». Las tarjetas y miniaturas usan la foto real; la ficha tiene además la galería «Así se ve», que amplía cada foto.
- **Contraste:** los textos sobre imagen llevan un degradado oscuro debajo, para que se lean al sol.
- **Colores:** selva `#083328`, hoja `#0d5c45`, mango `#ffb627` (botones y datos), ruta `#e0316f`, fondo `#f2f7f4`, texto `#0c2b23`.
- **Modo oscuro:** sigue el del celular o la computadora; el botón de luna o sol de la cabecera lo cambia y la guía lo recuerda. Fondos verde noche, mismos colores de acento. El mapa, las fotos y los carteles QR no cambian.
- **Idioma:** botón «EN / ES» en la cabecera; la primera vez se elige según el idioma del navegador y luego se recuerda. Se traducen la interfaz, las fichas (lema, descripción, pasos y consejos, en `herramientas/textos.json`), los servicios del mapa, las fotos y los avisos que tengan texto en inglés. Los nombres de los lugares no se traducen. El acceso municipal queda en español.
- **Tipos de lugar:** cada uno tiene color e ícono, para no depender solo del color.

| Tipo | Color | Ícono |
|---|---|---|
| Laguna | Azul `#1a7fbb` | Gota |
| Catarata | Turquesa `#0b8577` | Caída de agua |
| Bosque | Verde `#35843f` | Árbol |
| Cueva | Violeta `#7c55bd` | Entrada de cueva |
| Ruta | Rosa `#e0316f` | Línea |

- **Mapa 3D:** casas con techo de color según su tamaño, árboles por tipo de suelo (ESA WorldCover) con su sombra, agua turquesa, luz cálida de un lado y fría del otro. Pueblo Nuevo con todo su color; Tingo María en tonos apagados.
- **Letras:** Gabarito para títulos y Figtree para textos. Ambas de licencia libre y guardadas con la guía.
- **Originalidad:** íconos, letras y textos propios o de licencia libre.

## 5. Modelo de datos

| Tabla | Campos principales | Fase |
|---|---|---|
| `recurso` | código, nombre, categoría, tipo, subtipo, costo, tiempo, MINCETUR, horario, estado de vía, ubicación, descripción y cómo llegar (ES y EN) | 1 |
| `servicio` | recurso, tipo, nombre (ES y EN), ubicación | 1 |
| `ruta` | recurso, tramo (vehículo o a pie), trazo, distancia | 1 |
| `foto` | recurso, archivo, autor, licencia, permiso confirmado, orden | 1 |
| `confirmacion` | recurso, fecha, usuario | 1 |
| `aviso` | recurso, nivel, texto (ES y EN), inicio, fin, usuario | 1 |
| `usuario` | nombre, rol (administrador o editor) | 1 |
| `negocio` | tipo (hospedaje, restaurante, transporte, guía), contacto, precio, ubicación | 2 |
| `historial` | usuario, cambio, fecha | 2 |
| `resena` | recurso, alias, calificación, comentario, estado | 3 |
| `visita_diaria` | recurso, fecha, cantidad, usuario | 3 |

**Estado que ve el turista**, en este orden:
1. Con un aviso activo: "Con aviso", más el texto.
2. Sin confirmar en los últimos 3 días: "Sin confirmar desde [fecha]".
3. En otro caso: "Apto".

**Permisos:** cualquiera lee lo publicado; solo las cuentas municipales escriben. Lo verifica el servidor, no la pantalla. Una foto sin permiso confirmado no se puede publicar.

### Servicio de datos (API)

| Ruta | Quién | Para qué |
|---|---|---|
| `GET /api/estado` | Todos | Estado, última confirmación y avisos de los lugares |
| `POST /api/sesion`, `DELETE /api/sesion` | Personal municipal | Entrar y salir |
| `POST /api/confirmaciones` | Administrador y editor | "Todo sigue igual", o confirmar un lugar |
| `POST /api/avisos`, `DELETE /api/avisos/:id` | Administrador y editor | Publicar o retirar un aviso |

Las fases 2 y 3 añaden las suyas con el mismo esquema.

## 6. Rutas

- Las rutas desde la Plaza de Armas se calculan una sola vez con la red de OpenStreetMap, se revisan contra los puntos de control y se guardan.
- La ruta desde la ubicación del turista se calcula en el propio celular con esa misma red, sin enviar su ubicación a nadie. Fuera de la zona cubierta, se ofrece la ruta desde la Plaza de Armas.

## 7. Orden de desarrollo de la fase 1

Cada paso termina con algo que se puede abrir y probar.

1. Datos limpios y mapa base 2D/3D. **Hecho.** Funciona con la señal cortada; falta probar la fluidez en un celular real.
2. Lugares, filtros y fichas. **Hecho.**
3. Rutas y servicios. **Hecho**, salvo la ruta desde la ubicación del turista, que pasa al paso 5.
4. Estado, avisos y acceso del administrador. **Hecho**: servidor propio (`servidor/`), estado en tarjetas, portada, ficha y mapa, copia del estado para usar sin señal y página `/admin`.
5. Inglés, QR, ruta desde la ubicación del turista y uso sin conexión completo. **QR hecho**: `/qr` (enlace desde `/admin`) imprime un cartel A5 por lugar; el QR abre la ficha con `?desde=qr`, para contar luego los escaneos (RF-25). **Ruta desde la ubicación hecha**: botón «Desde mi ubicación» en la ficha; se calcula en el celular con `datos/red.json` (135 KB, solo se descarga al usarlo) y la ubicación no sale del equipo. A más de 3 km de toda carretera conocida, se avisa y se muestra la ruta desde la Plaza de Armas. **Inglés hecho** (RF-12), con **modo oscuro**.

**Fase 1: desarrollo completo.** Manual del personal municipal: [04-manual-administrador.md](04-manual-administrador.md). Sigue la etapa de pruebas, sobre todo en celulares reales y sin señal.
