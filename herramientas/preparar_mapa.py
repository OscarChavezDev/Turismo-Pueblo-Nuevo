"""Construye el mapa base propio de la guía a partir de datos abiertos.

Uso:  python herramientas/preparar_mapa.py
Descarga una sola vez (queda en herramientas/cache) los datos de OpenStreetMap y el
modelo de elevación, y escribe las capas en web/public/datos y web/public/relieve.
Para actualizar el mapa, borra herramientas/cache y vuelve a ejecutarlo.
"""
import json
import math
import time
import urllib.parse
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
CACHE = RAIZ / "herramientas" / "cache"
DATOS = RAIZ / "web" / "public" / "datos"
RELIEVE = RAIZ / "web" / "public" / "relieve"
CABECERAS = {"User-Agent": "python-osm-client/1.0", "Accept": "*/*"}

ZONA = "-9.33,-76.23,-8.99,-75.82"          # sur, oeste, norte, este
TINGO = (-9.325, -76.03, -9.265, -75.955)   # zona urbana que se muestra en versión sencilla
RELIEVE_CAJA = (-9.42, -76.30, -8.92, -75.76)
RELIEVE_ZOOM = range(8, 13)

CONSULTAS = {
    "base": f"""(way[highway]({ZONA});way[waterway~"river|stream"]({ZONA});
        way[natural=water]({ZONA});node[place]({ZONA}););out tags geom;""",
    "agua": f"relation[natural=water]({ZONA});out geom;",
    "limite": 'relation[boundary=administrative][admin_level=8]["pe:ubigeo"="100609"];out geom;',
    "edificios": "way[building](-9.17,-76.12,-9.05,-75.95);out tags geom;",
}

CLASE_VIA = {
    "trunk": "troncal", "primary": "troncal",
    "secondary": "principal", "tertiary": "principal",
    "unclassified": "local", "residential": "calle", "living_street": "calle",
    "service": "camino", "track": "camino", "path": "sendero", "footway": "sendero", "steps": "sendero",
}


def descargar(url, datos=None, intentos=8):
    for i in range(intentos):
        try:
            pedido = urllib.request.Request(url, data=datos, headers=CABECERAS)
            return urllib.request.urlopen(pedido, timeout=180).read()
        except Exception as error:
            if i == intentos - 1:
                raise
            print("  reintento:", error, flush=True)
            time.sleep(15)


def osm(nombre):
    archivo = CACHE / f"osm_{nombre}.json"
    if not archivo.exists():
        print("Descargando", nombre, flush=True)
        consulta = "[out:json][timeout:170];" + CONSULTAS[nombre]
        cuerpo = descargar("https://overpass-api.de/api/interpreter",
                           urllib.parse.urlencode({"data": consulta}).encode())
        json.loads(cuerpo)  # no guardar una respuesta a medias
        archivo.write_bytes(cuerpo)
    return json.loads(archivo.read_text(encoding="utf-8"))["elements"]


def linea(elemento):
    return [(p["lon"], p["lat"]) for p in elemento["geometry"]]


def metros(a, b):
    return math.hypot((a[0] - b[0]) * 109900, (a[1] - b[1]) * 110600)


def simplificar(puntos, tolerancia=3.0):
    """Douglas-Peucker con tolerancia en metros."""
    if len(puntos) < 3:
        return puntos
    a, b = puntos[0], puntos[-1]
    ax, ay = a[0] * 109900, a[1] * 110600
    dx, dy = b[0] * 109900 - ax, b[1] * 110600 - ay
    largo = math.hypot(dx, dy)
    peor, indice = 0, 0
    for i in range(1, len(puntos) - 1):
        px, py = puntos[i][0] * 109900 - ax, puntos[i][1] * 110600 - ay
        d = abs(px * dy - py * dx) / largo if largo else math.hypot(px, py)
        if d > peor:
            peor, indice = d, i
    if peor <= tolerancia:
        return [a, b]
    return simplificar(puntos[:indice + 1], tolerancia)[:-1] + simplificar(puntos[indice:], tolerancia)


def redondear(puntos):
    return [[round(x, 5), round(y, 5)] for x, y in puntos]


def anillos(relacion, rol):
    """Une los tramos de una relación en anillos cerrados."""
    tramos = [linea(m) for m in relacion["members"] if m["type"] == "way" and m["role"] == rol]
    cerrados = []
    while tramos:
        actual = tramos.pop()
        while actual[0] != actual[-1]:
            for i, t in enumerate(tramos):
                if t[0] == actual[-1]:
                    actual += t[1:]
                elif t[-1] == actual[-1]:
                    actual += t[::-1][1:]
                else:
                    continue
                tramos.pop(i)
                break
            else:
                raise ValueError(f"Contorno abierto en la relación {relacion['id']}")
        cerrados.append(actual)
    return cerrados


def dentro(p, anillo):
    c = False
    for a, b in zip(anillo, anillo[1:]):
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]:
            c = not c
    return c


def entidad(tipo, coordenadas, **propiedades):
    return {"type": "Feature", "properties": propiedades, "geometry": {"type": tipo, "coordinates": coordenadas}}


def escribir(nombre, entidades):
    archivo = DATOS / f"{nombre}.geojson"
    archivo.write_text(json.dumps({"type": "FeatureCollection", "features": entidades},
                                  ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{nombre}: {len(entidades)} elementos, {archivo.stat().st_size / 1024:.0f} KB")


def capas():
    contorno = max(anillos(osm("limite")[0], "outer"), key=len)
    en_tingo = lambda p: TINGO[0] < p[1] < TINGO[2] and TINGO[1] < p[0] < TINGO[3]

    vias, rios, agua, poblados = [], [], [], []
    for e in osm("base"):
        t = e["tags"]
        if "highway" in t:
            clase = CLASE_VIA.get(t["highway"].removesuffix("_link"))
            if not clase:
                continue
            puntos = linea(e)
            distrito = any(dentro(p, contorno) for p in (puntos[0], puntos[len(puntos) // 2], puntos[-1]))
            tingo = any(en_tingo(p) for p in (puntos[0], puntos[-1]))
            # Fuera del distrito solo interesan las carreteras; en Tingo María, también las calles.
            if not distrito and clase in ("camino", "sendero"):
                continue
            if not distrito and not tingo and clase == "calle":
                continue
            vias.append(entidad("LineString", redondear(simplificar(puntos)), clase=clase, distrito=distrito))
        elif "waterway" in t:
            rios.append(entidad("LineString", redondear(simplificar(linea(e), 6)), clase=t["waterway"]))
        elif t.get("natural") == "water":
            agua.append(entidad("Polygon", [redondear(simplificar(linea(e)))]))
        elif "place" in t and "name" in t and t["place"] in ("city", "town", "village", "hamlet"):
            p = (e["lon"], e["lat"])
            poblados.append(entidad("Point", [round(p[0], 5), round(p[1], 5)], nombre=t["name"],
                                    clase=t["place"], distrito=dentro(p, contorno)))
    for r in osm("agua"):
        interiores = anillos(r, "inner")
        for exterior in anillos(r, "outer"):
            islas = [i for i in interiores if dentro(i[0], exterior)]
            propiedades = {"laguna": "milagros"} if "Milagros" in r["tags"].get("name", "") else {}
            agua.append(entidad("Polygon", [redondear(simplificar(a)) for a in [exterior, *islas]], **propiedades))
    # La Laguna Mística no está en OpenStreetMap: su contorno sale de una imagen Sentinel-2.
    agua.append(json.loads((RAIZ / "herramientas" / "laguna_mistica.geojson").read_text(encoding="utf-8")))

    edificios = [entidad("Polygon", [redondear(linea(e))]) for e in osm("edificios")
                 if len(e["geometry"]) > 3 and dentro(linea(e)[0], contorno)]

    borde = redondear(simplificar(contorno, 8))
    mundo = [[-77.5, -10.5], [-74.5, -10.5], [-74.5, -7.8], [-77.5, -7.8], [-77.5, -10.5]]
    escribir("vias", vias)
    escribir("rios", rios)
    escribir("agua", agua)
    escribir("poblados", poblados)
    escribir("edificios", edificios)
    escribir("limite", [entidad("Polygon", [borde], parte="distrito"),
                        entidad("Polygon", [mundo, borde], parte="exterior")])
    for r in json.loads((DATOS / "recursos.json").read_text(encoding="utf-8")):
        if not dentro((r["lon"], r["lat"]), contorno):
            print(f"AVISO: {r['nombre']} cae fuera del límite del distrito")


def relieve():
    sur, oeste, norte, este = RELIEVE_CAJA
    total = 0
    for z in RELIEVE_ZOOM:
        n = 2 ** z
        columna = lambda lon: int((lon + 180) / 360 * n)
        fila = lambda lat: int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
        for x in range(columna(oeste), columna(este) + 1):
            for y in range(fila(norte), fila(sur) + 1):
                destino = RELIEVE / str(z) / str(x) / f"{y}.png"
                if not destino.exists():
                    destino.parent.mkdir(parents=True, exist_ok=True)
                    destino.write_bytes(descargar(
                        f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"))
                total += destino.stat().st_size
    print(f"relieve: {sum(1 for _ in RELIEVE.rglob('*.png'))} teselas, {total / 1e6:.1f} MB")


if __name__ == "__main__":
    CACHE.mkdir(parents=True, exist_ok=True)
    DATOS.mkdir(parents=True, exist_ok=True)
    relieve()
    capas()
