# Guía turística interactiva de Pueblo Nuevo: requisitos del sistema

| | |
|---|---|
| Cliente | Municipalidad de Pueblo Nuevo, Leoncio Prado, Huánuco |
| Versión | 1.1, aprobada por el encargado |
| Fecha | 14 de diciembre de 2026 |
| Etapa | 1 de 5: requisitos |

## 1. Objetivo

Que un visitante descubra desde su celular los lugares turísticos de Pueblo Nuevo y decida a cuál ir sabiendo qué ofrece, cuánto cuesta, cuánto se tarda, cómo se llega y si hoy está apto para visitarse.

El centro del sistema es la **guía pública**: un mapa interactivo 2D y 3D de aire moderno, con colores intensos de selva y vistas 3D de cada lugar. La idea inicial de un mapa como el de un videojuego quedó solo como inspiración. El diseño es propio, sin logos, nombres ni recursos de juegos comerciales.

## 2. Usuarios

| Usuario | Qué hace | Cuenta |
|---|---|---|
| Turista | Explora el mapa, filtra, lee fichas, sigue rutas, escanea QR, deja reseñas | No |
| Editor municipal | Publica avisos, edita fichas y fotos, registra visitantes; puede confirmar el estado si el administrador no está | Sí |
| Administrador municipal | **Responsable de confirmar el estado cada 3 días.** Hace todo lo anterior; además gestiona usuarios, crea o retira recursos y modera reseñas | Sí |

## 3. Alcance por fases

| Fase | Incluye |
|---|---|
| **1. Guía pública** (prioridad) | Mapa 2D/3D, filtros, fichas, rutas desde Tingo María, avisos, QR, español e inglés, uso sin conexión. Incluye un **acceso municipal mínimo** para confirmar el estado y publicar avisos |
| **2. Panel municipal** | Edición completa de recursos y fotos, servicios cercanos, usuarios |
| **3. Participación** | Reseñas moderadas, conteo de visitantes, reportes |

El acceso mínimo va en la fase 1 porque la regla de los 3 días (RN-02) no se puede cumplir sin que alguien pueda actualizar el estado.

**Fuera de alcance por ahora:** pagos y reservas, cuentas de turista, aplicación en tiendas, navegación por voz.

## 4. Cobertura del mapa

- **Pueblo Nuevo:** detalle completo, con recursos, servicios, entradas, senderos y centros poblados.
- **Tingo María:** mapa sencillo. La Plaza de Armas es el punto de partida; se muestran solo las calles y referencias necesarias para salir hacia Pueblo Nuevo.
- **Entre ambas:** solo la carretera y la ruta.

## 5. Requisitos funcionales

Prioridad: **A** = imprescindible en su fase, **B** = conveniente.

### Fase 1: guía pública

| ID | Requisito | Prior. |
|---|---|---|
| RF-01 | Mostrar el mapa con un ícono por recurso, con color según su tipo | A |
| RF-02 | Alternar entre vista 2D y 3D sin perder el lugar seleccionado | A |
| RF-03 | Filtrar por tipo (lagunas, cataratas, bosques, cuevas) y por costo (libre, pagado) | A |
| RF-04 | Abrir la ficha de un lugar desde el mapa o desde la lista | A |
| RF-05 | La ficha muestra: fotos con su crédito, descripción, costo, tiempo, cómo llegar, horario, estado de la vía, registro MINCETUR y servicios del lugar | A |
| RF-06 | La ficha muestra el estado (apto o con aviso) y la fecha de la última confirmación | A |
| RF-07 | Trazar la ruta por carretera desde la Plaza de Armas de Tingo María hasta el lugar, con su distancia | A |
| RF-08 | Trazar la ruta desde la ubicación actual del turista, si da permiso | B |
| RF-09 | Diferenciar el tramo en vehículo del tramo a pie | A |
| RF-10 | Mostrar los servicios (baños, restaurantes, muelle, recepciones, etc.) al acercar el mapa | A |
| RF-11 | Cada lugar tiene un enlace propio y un QR imprimible que abre su ficha | A |
| RF-12 | Cambiar entre español e inglés en la interfaz y las fichas | B |
| RF-13 | Consultar las fichas y el mapa básico sin conexión tras la primera visita | A |
| RF-14 | El administrador inicia sesión y confirma el estado de uno o de todos los lugares con una sola acción | A |
| RF-15 | El editor publica o retira un aviso en un lugar (texto, nivel, fecha) | A |

### Fase 2: panel municipal

| ID | Requisito | Prior. |
|---|---|---|
| RF-16 | Crear, editar y retirar recursos con los campos del Excel de registro | A |
| RF-17 | Subir, ordenar y retirar fotos, indicando autor y permiso de uso | A |
| RF-18 | Registrar hospedajes, restaurantes, transporte (con precio) y guías locales | A |
| RF-19 | Gestionar usuarios y sus roles | A |
| RF-20 | Registrar quién cambió qué y cuándo | B |
| RF-21 | Exportar los recursos a Excel o CSV | B |

### Fase 3: participación

| ID | Requisito | Prior. |
|---|---|---|
| RF-22 | Dejar una reseña sin cuenta: nombre o alias, calificación de 1 a 5 y comentario | A |
| RF-23 | Aprobar o rechazar reseñas antes de que se publiquen | A |
| RF-24 | Registrar visitantes por lugar y día | A |
| RF-25 | Contar los escaneos de QR aparte de los visitantes | B |
| RF-26 | Ver reportes de visitantes por lugar y periodo | B |

## 6. Reglas de negocio

| ID | Regla |
|---|---|
| RN-01 | Los cinco recursos se publican inicialmente como **aptos**, según lo informado por el encargado del proyecto. Cualquier problema posterior se comunica como aviso visible |
| RN-02 | El estado de cada lugar debe haberse confirmado en los **últimos 3 días**. Pasado ese plazo, la ficha sigue visible pero indica "Sin confirmar desde [fecha]", y el acceso municipal lo marca como pendiente |
| RN-03 | Un aviso activo se ve en el mapa, en la lista y en la ficha, antes que el botón de ruta |
| RN-04 | El tiempo publicado es **estimado, en colectivo más caminata**, y se rotula así |
| RN-05 | Un costo de 0 se muestra como "Libre" |
| RN-06 | Solo se publican fotos propias, de la municipalidad o cedidas por escrito, siempre con crédito, y **tomadas desde el 14 de noviembre de 2026**. Mientras un lugar no tenga fotos, su ficha usa una ilustración propia |
| RN-07 | Ninguna reseña se publica sin aprobación |
| RN-08 | Los escaneos de QR no se suman como visitantes |

## 7. Requisitos no funcionales

| ID | Requisito | Cómo se comprueba |
|---|---|---|
| RNF-01 | Diseñado primero para celular | Todo se usa a 360 px de ancho, sin desplazamiento horizontal |
| RNF-02 | Carga rápida con datos móviles | La vista 2D se puede usar en menos de 5 s con conexión 4G |
| RNF-03 | El 3D es opcional | Si el equipo no lo soporta, la guía completa funciona en 2D |
| RNF-04 | Costo cero por ahora, con servidor propio | Sin servicios de terceros de pago ni claves; se puede mudar a cualquier alojamiento copiando una carpeta |
| RNF-05 | Legibilidad al sol | Textos con contraste mínimo de 4.5:1, también sobre las imágenes |
| RNF-06 | Seguridad | Panel con contraseña, conexión HTTPS, permisos verificados en el servidor |
| RNF-07 | Datos personales | Las reseñas piden solo nombre o alias; la ubicación del turista no se guarda (Ley N.° 29733) |
| RNF-08 | Atribución | Crédito visible a OpenStreetMap y a los autores de las fotos |

## 8. Casos de uso principales

**CU-01. Elegir un lugar y llegar.** El turista abre la guía, filtra por "Lagunas", toca la Laguna de los Milagros, revisa costo, tiempo y estado, y pulsa "Cómo llegar". El mapa traza la ruta desde la Plaza de Armas.
*Alternativa:* si hay un aviso activo, lo ve antes de pedir la ruta.

**CU-02. Escanear el QR.** El turista escanea el código en el lugar y se abre esa ficha, con los servicios cercanos en el mapa.
*Alternativa:* si no hay señal y ya visitó la guía, se abre la versión guardada con su fecha.

**CU-03. Confirmar el estado.** El administrador entra, ve qué lugares cumplen 3 días sin confirmar y pulsa "Todo sigue igual", o confirma uno por uno.

**CU-04. Publicar un aviso.** El editor elige un lugar, escribe el aviso y lo publica. Aparece en la guía de inmediato y se retira cuando el problema termina.

**CU-05. Dejar una reseña** (fase 3). El turista califica sin crear cuenta. La reseña queda pendiente hasta que el administrador la aprueba.

## 9. Datos

### Distancias calculadas

Ruta más corta por carretera desde la Plaza de Armas de Tingo María, con datos de OpenStreetMap, más el tramo a pie hasta el lugar. No sustituyen una comprobación en campo.

| Lugar | Por carretera | A pie | Tiempo en el registro |
|---|---|---|---|
| Laguna de los Milagros (muelle) | 22.8 km | 60 m | 40 min |
| Cueva del Dios Eros | 24.6 km | 580 m, aproximado | 60 min |
| Laguna Mística | 24.9 km | 590 m, por los puntos GPS P.C.15, recepción y P.C.16 | 45 min |
| Bosque Renaco | 26.1 km | 160 m, aproximado | 30 min |
| Catarata Cachiyacu (entrada) | 38.2 km | 60 m | 120 min |

Los tramos aproximados van en línea recta desde la vía hasta el punto GPS, a falta del sendero real.

Los puntos de control del levantamiento se conservan como referencia para verificar las rutas. El trazo sigue la carretera.

### Correcciones al levantamiento GPS

Los Excel originales no se modifican; las correcciones se aplican al cargar los datos.

| Punto | Original | Corregido |
|---|---|---|
| Entr. L. Mística, Este | 399391 | 389391 |
| P.C.9, Norte | 8988201 | 8988501 |
| Entr. Pucashungo, cota | 982 | 892 |
| P.CONTROL15 (repetido) | Mismo nombre | P.CONTROL15A y P.CONTROL15B |
| Z. Cuatrimotos, Norte | 8989902 | 8989202, **provisional**, falta confirmar |
| Laguna de los Milagros (registro, ANA) | 153 m fuera del agua | Centro de la laguna según OpenStreetMap |
| Todas las cotas | 200 a 250 m de más | No se publican; la altitud sale del modelo de elevación |

## 10. Pendientes

**Resueltos el 14 de diciembre de 2026**
- No hay fecha de entrega ni documentos exigidos por la municipalidad.
- El administrador confirma el estado cada 3 días.
- El tiempo a Bosque Renaco (30 min) es correcto.
- El punto "Z. Canopy" de la hoja "cueva" es la Cueva del Dios Eros.

| # | Pendiente | Responsable | Bloquea |
|---|---|---|---|
| 1 | Fotos: hay una por lugar desde el 14-dic-2026. Faltan originales más grandes de la catarata y la Laguna de los Milagros, y confirmar si la Laguna Mística está hoy sin agua, como en su foto | Encargado | No bloquea |
| 2 | Horarios de atención | Municipalidad | Fichas |
| 3 | Ubicación real de la Z. Cuatrimotos | Encargado | Ese servicio |
| 4 | Contorno de la Laguna Mística: dibujado con imágenes Sentinel-2. Conviene confirmarlo recorriendo la orilla con el GPS | Campo | No bloquea |
| 5 | Trazo a pie hasta la cueva y el Bosque Renaco | Campo | Tramo final de esas rutas |
| 7 | Probar la guía en un celular real, también sin señal | Encargado | Pruebas |
| 6 | Contactos y precios de hospedajes, transporte y guías | Municipalidad | Fase 2 |

El punto "letrero" de la hoja "cueva" no se publica hasta saber qué señala.

## 11. Etapas del proyecto

1. **Requisitos:** este documento.
2. **Diseño:** pantallas, modelo de datos y elección de tecnología.
3. **Desarrollo:** por fases, con una versión para probar al final de cada una.
4. **Pruebas:** en celulares reales y en campo, incluidos los lugares sin señal.
5. **Publicación y entrega:** puesta en línea, manual breve y capacitación al personal municipal.
