"""Detalles del mapa: suelo ilustrado, casas y árboles en 3D.

Uso:  python herramientas/preparar_detalles.py     (después de preparar_rutas)
Necesita: pip install rasterio numpy pillow
Escribe web/public/suelo/*.webp y web/public/datos/casas.bin y arboles.bin.
El bosque, los pastos y el agua salen de ESA WorldCover 2021 (10 m, licencia CC BY 4.0).
"""
import json
import math
import struct
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image, ImageDraw, ImageFilter
from rasterio.windows import from_bounds

RAIZ = Path(__file__).resolve().parent.parent
CACHE = RAIZ / "herramientas" / "cache"
PUBLICO = RAIZ / "web" / "public"
DATOS = PUBLICO / "datos"
OESTE, SUR, ESTE, NORTE = -76.30, -9.42, -75.76, -8.92
PASO = 1 / 12000                              # tamaño de celda de WorldCover, en grados
DISTRITO = (-76.22, -9.165, -75.88, -9.0)     # oeste, sur, este, norte con detalle de 10 m
ORIGEN = (-76.0, -9.12)                       # debe coincidir con web/src/detalles.ts
UNIDAD = 1 / (2 * math.pi * 6371008.8 * math.cos(math.radians(ORIGEN[1])))  # metros -> Mercator

ARBOL, ARBUSTO, PASTO, CULTIVO, CONSTRUIDO, SUELO, AGUA, HUMEDAL = 10, 20, 30, 40, 50, 60, 80, 90
COLORES = {
    ARBOL: (66, 146, 88), ARBUSTO: (118, 182, 92), PASTO: (184, 216, 98), CULTIVO: (228, 216, 106),
    CONSTRUIDO: (240, 218, 178), SUELO: (236, 206, 150), AGUA: (46, 182, 206), HUMEDAL: (146, 205, 150),
}
azar = np.random.default_rng(100609)          # semilla fija: el mapa sale igual cada vez


def cobertura():
    archivo = CACHE / "worldcover.npy"
    if not archivo.exists():
        base = "/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{}_Map.tif"
        partes = []
        for hoja, sur, norte in (("S09W078", -9.0, NORTE), ("S12W078", SUR, -9.0)):
            with rasterio.open(base.format(hoja)) as mapa:
                partes.append(mapa.read(1, window=from_bounds(OESTE, sur, ESTE, norte, mapa.transform)))
        np.save(archivo, np.vstack(partes))
    return np.load(archivo)


def leer(nombre):
    return json.loads((DATOS / f"{nombre}.geojson").read_text(encoding="utf-8"))["features"]


# ---------- posiciones ----------
def plano(lon, lat):
    """Metros al este y al norte del origen, medidos en la proyección del mapa."""
    y = lambda g: math.asinh(math.tan(math.radians(g))) / (2 * math.pi)
    return (lon - ORIGEN[0]) / 360 / UNIDAD, (y(lat) - y(ORIGEN[1])) / UNIDAD


class Relieve:
    """Altura del terreno igual a como la dibuja el mapa (teselas de zoom 12)."""

    def __init__(self):
        self.hojas = {}

    def __call__(self, lon, lat):
        n = 2 ** 12
        x = (lon + 180) / 360 * n
        y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
        px, py = x * 256 - 0.5, y * 256 - 0.5      # centro del píxel; comprobado contra MapLibre: error 0.00 m
        i, j, fx, fy = int(px), int(py), px % 1, py % 1
        v = [self.celda(i + a, j + b) for b in (0, 1) for a in (0, 1)]
        return (v[0] * (1 - fx) + v[1] * fx) * (1 - fy) + (v[2] * (1 - fx) + v[3] * fx) * fy

    def celda(self, i, j):
        hoja = (i // 256, j // 256)
        if hoja not in self.hojas:
            rgb = np.asarray(Image.open(PUBLICO / "relieve" / "12" / str(hoja[0]) / f"{hoja[1]}.png").convert("RGB"), float)
            self.hojas[hoja] = rgb[..., 0] * 256 + rgb[..., 1] + rgb[..., 2] / 256 - 32768
        return self.hojas[hoja][j % 256, i % 256]


# ---------- suelo ----------
def pintar(clases, ancho, alto, suavizado):
    total = np.zeros((alto, ancho, 3), np.float32)
    peso = np.zeros((alto, ancho, 1), np.float32)
    for clase, color in COLORES.items():
        mascara = Image.fromarray(((clases == clase) * 255).astype(np.uint8)).resize((ancho, alto), Image.Resampling.BOX)
        m = np.asarray(mascara.filter(ImageFilter.GaussianBlur(suavizado)), np.float32)[..., None] / 255
        total += m * np.array(color, np.float32)
        peso += m
    total /= np.maximum(peso, 1e-3)
    # Manchas suaves, como pinceladas, para que el bosque no sea un color plano.
    for tamano, fuerza in ((4, 7), (18, 6), (70, 6)):
        ruido = azar.normal(0, 1, (alto // tamano + 2, ancho // tamano + 2)).astype(np.float32)
        total += np.asarray(Image.fromarray(ruido).resize((ancho, alto), Image.Resampling.BICUBIC))[..., None] * fuerza
    return Image.fromarray(np.clip(total, 0, 255).astype(np.uint8))


def suelo(clases):
    (PUBLICO / "suelo").mkdir(exist_ok=True)
    region = pintar(clases, 1620, 1500, 0.8)
    region.save(PUBLICO / "suelo" / "region.webp", quality=72, method=6)
    o, s, e, n = DISTRITO
    recorte = clases[round((NORTE - n) / PASO):round((NORTE - s) / PASO), round((o - OESTE) / PASO):round((e - OESTE) / PASO)]
    detalle = pintar(recorte, recorte.shape[1], recorte.shape[0], 1.1)
    # El borde se desvanece para unirse sin cortes con la imagen de la región.
    borde = Image.new("L", detalle.size, 0)
    ImageDraw.Draw(borde).rectangle([50, 50, detalle.width - 50, detalle.height - 50], fill=255)
    detalle.putalpha(borde.filter(ImageFilter.GaussianBlur(20)))
    detalle.save(PUBLICO / "suelo" / "distrito.webp", quality=76, method=6)
    for nombre in ("region", "distrito"):
        print(f"suelo/{nombre}.webp: {(PUBLICO / 'suelo' / f'{nombre}.webp').stat().st_size / 1024:.0f} KB")


# ---------- casas ----------
def rectangulo(puntos):
    """Rectángulo orientado de menor área que contiene la huella de una casa."""
    p = np.array(puntos[:-1])
    mejor = None
    for a, b in zip(p, np.roll(p, -1, 0)):
        angulo = math.atan2(*(b - a)[::-1])
        giro = np.array([[math.cos(angulo), math.sin(angulo)], [-math.sin(angulo), math.cos(angulo)]])
        q = p @ giro.T
        mn, mx = q.min(0), q.max(0)
        area = np.prod(mx - mn)
        if mejor is None or area < mejor[0]:
            mejor = (area, giro.T @ ((mn + mx) / 2), mx - mn, angulo)
    return mejor


def casas(altura, laguna):
    filas = []
    for f in leer("edificios"):
        anillo = f["geometry"]["coordinates"][0]
        area, centro, (largo, ancho), angulo = rectangulo([plano(*p) for p in anillo])
        if area < 6:
            continue
        x, y = zip(*[plano(*p) for p in anillo])
        real = abs(sum(x[i] * y[i + 1] - x[i + 1] * y[i] for i in range(len(x) - 1))) / 2
        escala = math.sqrt(max(real / area, 0.4))      # huellas en L: se conserva su área
        largo, ancho = largo * escala, ancho * escala
        if ancho > largo:
            largo, ancho, angulo = ancho, largo, angulo + math.pi / 2
        # Alrededor de la laguna los recreos tienen techo de palma.
        palma = distancia(centro, laguna) < 90
        alto = 3.0 if real < 160 else 4.2
        # En ladera se apoya en la esquina alta; el zócalo baja lo suficiente para tapar el lado bajo.
        esquinas = [altura(*p) for p in anillo[:-1]]
        suelo_casa = min(max(esquinas), min(esquinas) + 0.45 * alto)
        filas.append((*centro, suelo_casa, largo, ancho, alto, angulo, 1.0 if palma else 0.0, azar.random()))
    guardar("casas", filas)
    return np.array([f[:2] for f in filas])


def distancia(p, anillo):
    """Metros de un punto al borde de un polígono (0 si está dentro)."""
    a, b = np.array(anillo[:-1]), np.array(anillo[1:])
    cruces = ((a[:, 1] > p[1]) != (b[:, 1] > p[1])) & (
        p[0] < (b[:, 0] - a[:, 0]) * (p[1] - a[:, 1]) / (b[:, 1] - a[:, 1] + 1e-12) + a[:, 0])
    if cruces.sum() % 2:
        return 0.0
    d = b - a
    t = np.clip(((p - a) * d).sum(1) / np.maximum((d * d).sum(1), 1e-9), 0, 1)
    return float(np.hypot(*(a + t[:, None] * d - p).T).min())


def ladera(altura, lon, lat, paso=45):
    """Dirección hacia donde baja el terreno."""
    dx = altura(lon + paso / 109900, lat) - altura(lon - paso / 109900, lat)
    dy = altura(lon, lat + paso / 110600) - altura(lon, lat - paso / 110600)
    return math.atan2(-dy, -dx)


# ---------- árboles ----------
def arboles(clases, altura, cajas, aguas):
    """Siembra árboles solo donde el satélite ve bosque, más densos cerca de cada lugar."""
    ocupado = np.zeros(clases.shape, bool)
    lienzo = Image.new("L", clases.shape[::-1], 0)
    trazo = ImageDraw.Draw(lienzo)
    celda = lambda lon, lat: ((lon - OESTE) / PASO, (NORTE - lat) / PASO)
    for via in leer("vias"):
        trazo.line([celda(*p) for p in via["geometry"]["coordinates"]], fill=255, width=2)
    for agua in leer("agua"):
        trazo.polygon([celda(*p) for p in agua["geometry"]["coordinates"][0]], fill=255)
    ocupado = np.asarray(lienzo) > 0

    recursos = json.loads((DATOS / "recursos.json").read_text(encoding="utf-8"))
    focos = [(r["lon"], r["lat"], 480, 1700) for r in recursos]        # selva tupida junto a cada lugar
    focos += [(r["lon"], r["lat"], 1500, 2600) for r in recursos]
    focos += [(*f["geometry"]["coordinates"], 900, 700) for f in leer("poblados")
              if f["properties"]["distrito"] and f["properties"]["clase"] == "village"]
    # Vegetación a los lados de la carretera, para el recorrido de cada ruta.
    vistos = set()
    for ruta in json.loads((DATOS / "rutas.json").read_text(encoding="utf-8")).values():
        for (x0, y0), (x1, y1) in zip(ruta["via"], ruta["via"][1:]):
            tramos = max(1, int(math.hypot((x1 - x0) * 109900, (y1 - y0) * 110600) / 250))
            for t in range(tramos):
                lon, lat = x0 + (x1 - x0) * t / tramos, y0 + (y1 - y0) * t / tramos
                cuadro = (int(lon * 200), int(lat * 200))       # uno cada medio kilómetro
                if cuadro not in vistos:
                    vistos.add(cuadro)
                    focos.append((lon, lat, 380, 80))
    renaco = next(plano(r["lon"], r["lat"]) for r in recursos if r["tipo"] == "bosque")

    # La catarata y la cueva se dejan a la vista: sin árboles encima ni delante.
    despejes = [(np.array(plano(r["lon"], r["lat"])), ladera(altura, r["lon"], r["lat"]))
                for r in recursos if r["tipo"] in ("catarata", "cueva")]

    def estorba(p):
        for sitio, frente in despejes:
            d = p - sitio
            adelante = d @ (math.cos(frente), math.sin(frente))
            lado = abs(d @ (-math.sin(frente), math.cos(frente)))
            if np.hypot(*d) < 20 or (0 < adelante < 80 and lado < 12 + adelante * 0.12):
                return True
        return False

    filas, usados = [], set()
    for lon0, lat0, radio, cantidad in focos:
        puestos = intentos = 0
        while puestos < cantidad and intentos < cantidad * 12:
            intentos += 1
            r, a = radio * azar.random() ** 0.8, azar.random() * 2 * math.pi
            lon, lat = lon0 + r * math.cos(a) / 109900, lat0 + r * math.sin(a) / 110600
            i, j = (int(v) for v in celda(lon, lat))
            clave = (int((lon - OESTE) * 13000), int((lat - SUR) * 13000))
            if clave in usados or ocupado[j, i]:
                continue
            clase = clases[j, i]
            if clase != ARBOL and not (clase == PASTO and azar.random() < 0.04):
                continue
            p = np.array(plano(lon, lat))
            if len(cajas) and np.abs(cajas - p).max(1).min() < 9:
                continue
            if estorba(p):
                continue
            usados.add(clave)
            orilla = min(distancia(p, g) for g in aguas)
            if np.hypot(*(p - renaco)) < 160:
                tipo, talla = 2, azar.uniform(13, 18)       # renacos: copa ancha y raíces
            elif azar.random() < (0.55 if orilla < 120 else 0.1):
                tipo, talla = 1, azar.uniform(9, 14)        # palmeras, más comunes junto al agua
            else:
                tipo, talla = 0, azar.uniform(7, 14)
            z, d = altura(lon, lat), 6                          # pendiente, para acostar la sombra
            px = (altura(lon + d / 109900, lat) - z) / d
            py = (altura(lon, lat + d / 110600) - z) / d
            filas.append((*p, z, talla, float(tipo), azar.random(), px, py))
            puestos += 1
    filas.sort(key=lambda f: f[4])
    guardar("arboles", filas)


# ---------- adornos ----------
def adornos(altura, milagros):
    """Botes, muelle, catarata y cueva. Cada fila: posición, talla, giro y variante de color."""
    recursos = {r["tipo"]: r for r in json.loads((DATOS / "recursos.json").read_text(encoding="utf-8"))}
    servicios = {f["properties"]["es"]: f["geometry"]["coordinates"] for f in leer("servicios")}
    centro = np.mean(milagros[:-1], 0)
    grados = lambda p: (ORIGEN[0] + p[0] * UNIDAD * 360, ORIGEN[1] + p[1] / 110600)

    muelle = np.array(plano(*servicios["Muelle"]))
    rumbo = math.atan2(*(centro - muelle)[::-1])
    nivel = altura(*servicios["Muelle"])
    botes = []
    for avance, lado, giro in ((34, 9, 0.2), (36, -10, -0.15), (75, 30, 1.1), (120, -22, 2.4), (150, 40, 0.7)):
        p = muelle + avance * np.array([math.cos(rumbo), math.sin(rumbo)]) + lado * np.array([-math.sin(rumbo), math.cos(rumbo)])
        if distancia(p, milagros) == 0:
            botes.append((*p, altura(*grados(p)), 11, 3, 2, rumbo + giro, azar.random()))
    datos = {"botes": botes, "muelle": [(*muelle, nivel, 24, 3, 1.1, rumbo, 0)]}
    for nombre, tipo, talla in (("catarata", "catarata", (30, 30, 26)), ("cueva", "cueva", (34, 34, 30))):
        r = recursos[tipo]
        rumbo = ladera(altura, r["lon"], r["lat"])
        # Se asienta a la altura del terreno que tiene delante: el resto queda metido en la ladera.
        frente = 0.4 * talla[0]
        z = altura(r["lon"] + frente * math.cos(rumbo) / 109900, r["lat"] + frente * math.sin(rumbo) / 110600)
        datos[nombre] = [(*plano(r["lon"], r["lat"]), z, *talla, rumbo, 0)]
        print(f"{nombre}: se mira con rumbo {(-90 - math.degrees(datos[nombre][0][6])) % 360:.0f} (web/src/lugares.ts)")
    (DATOS / "adornos.json").write_text(
        json.dumps({k: [[round(float(v), 3) for v in f] for f in filas] for k, filas in datos.items()}), encoding="utf-8")
    print("adornos:", {k: len(v) for k, v in datos.items()})


def guardar(nombre, filas):
    archivo = DATOS / f"{nombre}.bin"
    archivo.write_bytes(b"".join(struct.pack(f"<{len(f)}f", *f) for f in filas))
    print(f"{nombre}: {len(filas)}, {archivo.stat().st_size / 1024:.0f} KB")


def main():
    clases, altura = cobertura(), Relieve()
    lagunas = [[plano(*p) for p in f["geometry"]["coordinates"][0]]
               for f in sorted(leer("agua"), key=lambda f: f["properties"].get("laguna") != "milagros")
               if f["properties"].get("laguna")]
    suelo(clases)
    cajas = casas(altura, lagunas[0])
    arboles(clases, altura, cajas, lagunas)
    adornos(altura, lagunas[0])


if __name__ == "__main__":
    main()
