# Fotos de la guía

Deja aquí las fotos, cada una en la carpeta de su lugar. El nombre del archivo no importa.

**Se puede usar una foto si cumple las tres condiciones:**
1. Se tomó el **14 de noviembre de 2026 o después**.
2. Es propia, de la municipalidad, o su autor dio permiso por escrito.
3. No muestra de cerca a personas que no hayan aceptado salir.

Anota en `fuentes.csv` quién la tomó y cuándo. La primera foto de cada lugar es la principal; la columna «encuadre» indica a qué altura está lo importante (50 = al centro), para recortarla bien en tarjetas. Luego ejecuta `python herramientas/preparar_fotos.py` y `npm run build` en `web/`.

**Recibidas el 14 de diciembre de 2026:** seis fotos del encargado (carpeta `FOTOS mias`), una por lugar y dos de la Laguna de los Milagros. No traen fecha dentro del archivo. Las de la catarata y la Laguna de los Milagros son pequeñas (menos de 750 px de ancho): sirven para tarjetas y galería, pero conviene reemplazarlas por originales de mayor tamaño.

**Qué conviene fotografiar:** vista general en horizontal, la entrada o letrero, el camino de acceso, los servicios (baños, restaurante, muelle) y un detalle que haga único al lugar. Con la mejor resolución del celular y sin filtros.

## A quién pedir fotos recientes

**Marca Tingo María** (Subgerencia de Turismo de la Municipalidad Provincial de Leoncio Prado) ha publicado fotos o videos de los cinco lugares. Con una sola solicitud entre municipalidades se podrían cubrir todos. Las publicaciones que vimos con fecha son de 2021 y 2024, así que hay que pedirles recientes.

- Página: https://www.facebook.com/marcatingomariaoficial/
- Bosque, catarata y cueva: https://www.facebook.com/marcatingomariaoficial/posts/por-las-tierras-de-pueblo-nuevo/765037152698018/
- Laguna Mística: https://www.facebook.com/marcatingomariaoficial/posts/422762060258864/
- Laguna de los Milagros: https://www.marcatingomaria.com/galeria_categoria.php?cat_id=34

Texto sugerido para la solicitud:

> La Municipalidad Distrital de Pueblo Nuevo está preparando una guía turística web gratuita de sus cinco recursos turísticos. Solicitamos autorización para publicar en ella, con crédito a ustedes, fotografías recientes (desde noviembre de 2026) de la Laguna de los Milagros, la Catarata Cachiyacu, el Bosque Renaco, la Laguna Mística y la Cueva del Dios Eros. Agradeceremos que nos envíen los archivos originales e indiquen el nombre del autor.

**Recreo "El Nativo"** (una de las entradas a la Laguna de los Milagros) tiene página propia con WhatsApp y correo: https://www.elnativotingomaria.com/ . Atiende a diario y podría enviar fotos actuales de la laguna.

## Búsqueda del 14 de diciembre de 2026

Se buscaron fotos publicadas entre el 14 de noviembre y el 14 de diciembre de 2026 de los cinco lugares, en Google, Facebook, Instagram y páginas de turismo. No se encontró ninguna con fecha dentro de ese periodo. Mientras lleguen, la guía usa vistas dibujadas con el propio mapa 3D, rotuladas como ilustraciones.

Al recibir fotos, se colocan en la carpeta del lugar, se anotan en `fuentes.csv` y reemplazan a la ilustración de ese lugar.
