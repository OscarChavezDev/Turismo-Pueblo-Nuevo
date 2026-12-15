# Guía turística interactiva de Pueblo Nuevo: pruebas

| | |
|---|---|
| Versión | 1.0 (15-dic-2026) |
| Etapa | 4 de 5: pruebas |
| Parte de | [01-requisitos.md](01-requisitos.md) y [02-diseno.md](02-diseno.md) |

Las pruebas tienen dos partes. Las **automáticas** se repiten antes de cada publicación y tardan unos 2 minutos. Las **de campo** las hace una persona, con un celular real, en Tingo María y en los lugares.

## 1. Cómo correr las pruebas automáticas

```
cd servidor && npm run prueba          # servicio de datos: 9 pruebas
cd web && npm run build && npm run prueba   # la guía en Chrome: 13 pruebas
```

Las pruebas de la guía arrancan el servidor real con la página compilada, una base vacía y una cuenta temporal. La contraseña de esa cuenta se genera en cada corrida y no se muestra. Las pruebas usan el Chrome instalado; si está en otra carpeta, se indica con `CHROME=ruta`.

## 2. Pruebas automáticas y resultado

Resultado del 15-dic-2026: **24 de 24 correctas** (9 del servidor y 15 de la guía).

### Guía en el navegador (`web/pruebas/sitio.prueba.mjs`)

| Prueba | Requisitos | Qué comprueba |
|---|---|---|
| Todas las páginas abren sin errores ni desbordes | RNF-01, RF-04 | Inicio, las 5 fichas, mapa, acceso municipal y carteles, a 1366 y 360 px, en español con modo claro y en inglés con modo oscuro. Sin errores en la consola ni pedidos fallidos, sin desplazamiento horizontal |
| En inglés no quedan textos en español | RF-12 | 21 frases propias de la interfaz no aparecen en ninguna página pública en inglés |
| Contraste de todos los textos | RNF-05 | Cada texto sobre fondo liso cumple 4.5:1 (3:1 si es grande), en modo claro y oscuro, en PC y celular |
| Idioma y modo se recuerdan | RF-12 | Tras recargar siguen el idioma y el modo elegidos, y el color de la barra del navegador |
| El mapa pasa a la noche | RF-01 | El mapa abre y su brillo baja más de un 25 % al pasar a modo oscuro |
| Sin WebGL2 | RNF-03 | Se ven las imágenes fijas del mapa y de la ruta, y no se descarga el mapa interactivo |
| Acceso municipal | RF-14, RF-15, RN-03 | Contraseña errada rechazada; aviso «Cerrado por ahora» con texto en inglés; el HTML del aviso se muestra como texto; el aviso se ve en la ficha en ambos idiomas; retirar y «Todo sigue igual» funcionan |
| Ruta desde mi ubicación | RF-08, RNF-07 | Desde la Plaza de Armas da la misma distancia que la ruta guardada (±0,2 km); desde Lima avisa «fuera de la zona» |
| Paso a paso | RF-07, RF-12 | En las 5 fichas, en español e inglés: empieza en la Plaza de Armas, termina en el lugar, kilómetros crecientes, a lo más 12 indicaciones; en inglés sin palabras en español |
| Modo «Ir» | RF-08, RF-13 | Con GPS simulado a lo largo de la ruta a Laguna de los Milagros, en celular y modo oscuro: arranca aunque el mapa aún cargue; «En 190 m, gira a la derecha por … (PE-18A)»; lejos de un giro, «Sigue por …»; lo que falta baja; a 400 m de la carretera recalcula; al final, «¡Llegaste…!»; «Salir» y «atrás» vuelven a la ficha |
| Sin señal | RF-13 | Después de la primera visita, la ficha, el mapa y el inicio abren con la red cortada |
| Celular lento | RNF-02 | Con el procesador 4 veces más lento y 4G lenta, la portada se ve en 2,9 s (límite: 5 s) y descarga 339 KB |
| Manual | | `/manual.html` abre con sus 7 imágenes, con buen contraste y sin desbordes |
| Filtros | RF-03, RN-05 | Lagunas muestra solo las 2 lagunas; «Ingreso libre» solo las de costo 0, rotuladas «Libre»; sin resultados, se ofrece cambiar el filtro |
| Carteles QR | RF-11 | Cada QR lleva a la ficha de su lugar, y esa dirección responde |

### Servicio de datos (`servidor/pruebas/api.test.ts`)

Sesión y cookie segura, bloqueo de 15 minutos tras 5 intentos fallidos, protección contra pedidos de otros sitios, confirmar uno o todos los lugares, publicar, vencer y retirar avisos, cabeceras de seguridad y direcciones de la página. Requisitos RF-14, RF-15, RN-02, RN-03 y RNF-06.

## 3. Pruebas de campo (pendientes)

Las hace el encargado con su celular. Para cada una se anota: fecha, modelo del celular, resultado y, si falla, una captura de pantalla.

| # | Prueba | Cómo | Esperado |
|---|---|---|---|
| C-01 | Abrir la guía | Abrir la dirección con datos móviles | Abre en menos de 5 s |
| C-02 | Mapa 3D | Mapa 3D: mover, acercar, 2D/3D, tocar cada lugar | Se mueve con fluidez. Si sale «Este equipo no puede mostrar el mapa», anotar el texto de «Detalle» |
| C-03 | Modo oscuro e inglés | Botones de luna y EN | Todo se lee bien; el mapa pasa a la noche |
| C-04 | Sin señal | Visitar la guía con datos, activar el modo avión y volver a abrirla | Abren el inicio, las fichas y el mapa |
| C-05 | Ruta desde la ubicación | En la Plaza de Armas, «Desde mi ubicación» en cada ficha | Distancia parecida a la de la ficha |
| C-06 | Ruta en el camino | Igual, a mitad de camino hacia un lugar | La ruta sale desde donde está la persona |
| C-07 | Llegada | En cada lugar, comparar la ruta y los pasos con el camino real | Pasos correctos; anotar dónde no |
| C-12 | Modo «Ir» en el camino | En colectivo o moto desde la Plaza, «Ir ahora» hacia un lugar, con el celular en la mano | La flecha y la distancia van al ritmo del viaje; avisa cada giro antes de llegar a él; la pantalla no se apaga. Anotar dónde se equivocó |
| C-13 | Modo «Ir» sin señal | Repetir C-12 con los datos apagados | Igual que con datos |
| C-08 | QR impreso | Imprimir un cartel A5 y escanearlo con 2 celulares distintos, al sol | Abre la ficha del lugar |
| C-09 | Acceso municipal | Entrar desde el celular, publicar un aviso, verlo en otro celular, retirarlo | El aviso aparece y desaparece en menos de 5 minutos |
| C-10 | Legibilidad al sol | Leer la portada y una ficha al aire libre, a mediodía | Se leen sin esfuerzo, también los textos sobre las imágenes |
| C-11 | Celular de gama baja | Repetir C-01 a C-04 en el celular más sencillo disponible | Funciona, aunque el 3D vaya más lento |

## 4. Límites conocidos

- **Textos sobre imágenes.** La prueba de contraste no revisa los textos de la portada, de las tarjetas ni de la cabecera de las fichas, que van sobre fotos con un degradado oscuro. Se revisan a ojo y al sol (C-10).
- **Sin 3D no hay mapa 2D interactivo.** RNF-03 pedía que, sin 3D, la guía funcionara en 2D. El mapa necesita WebGL2 también para el 2D, así que esos equipos ven una imagen fija de la ruta y del mapa, más los pasos escritos. El resto de la guía funciona igual.
- **Horarios.** La ficha dice «Horario de atención por confirmar» hasta que la municipalidad los dé (RF-05).
- **Demostración.** En Render gratis los avisos se borran cuando el servidor se reinicia. Lo explica el manual, en la sección 7.
- **Indicaciones según OpenStreetMap.** Los nombres y cruces del paso a paso salen de OpenStreetMap; donde el mapa esté incompleto, una indicación puede faltar o sobrar. Se revisan en campo (C-07, C-12).
- **GPS en la selva.** Bajo árboles y en quebradas el GPS puede errar 30 m o más. El modo «Ir» lo tolera hasta 100 m antes de recalcular, y en el tramo a pie no recalcula.
- **Fluidez del 3D.** Medida en esta computadora con el procesador 4 veces más lento: de 47 a 58 cuadros por segundo al llegar a un lugar y de 26 a 35 durante el recorrido de la ruta. Falta medirla en celulares reales (C-02 y C-11).
