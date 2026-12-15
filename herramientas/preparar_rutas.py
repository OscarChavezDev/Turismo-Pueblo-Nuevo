"""Rutas desde la Plaza de Armas de Tingo María hasta cada lugar.

Uso:  python herramientas/preparar_rutas.py     (después de preparar_datos y preparar_mapa)
La carretera sale de OpenStreetMap (camino más corto). El tramo a pie sale de los puntos GPS
del levantamiento; donde no hay puntos se une en línea recta y se marca como aproximado.
"""
import heapq
import json
import math
from functools import lru_cache

from PIL import Image

from preparar_mapa import CLASE_VIA, DATOS, RELIEVE, linea, metros, osm, redondear, simplificar

PLAZA = (-75.9957, -9.2953)


def nombre_via(tags):
    """«Carretera Federico Basadre (PE-5N)», «HU-551», «Jirón Monzón» o "" si OpenStreetMap no lo tiene."""
    nombre, ref = tags.get("name", "").strip(), tags.get("ref", "").strip()
    return f"{nombre} ({ref})" if nombre and ref else nombre or ref


def red():
    """Grafo de carreteras: punto -> [(vecino, metros, (clase, nombre))]."""
    grafo = {}
    for e in osm("base"):
        clase = CLASE_VIA.get(e["tags"].get("highway", "").removesuffix("_link"))
        if not clase or clase == "sendero":
            continue
        puntos, datos = linea(e), (clase, nombre_via(e["tags"]))
        for a, b in zip(puntos, puntos[1:]):
            largo = metros(a, b)
            grafo.setdefault(a, []).append((b, largo, datos))
            grafo.setdefault(b, []).append((a, largo, datos))
    return grafo


@lru_cache(maxsize=None)
def baldosa(x, y):
    archivo = RELIEVE / "12" / str(x) / f"{y}.png"
    return Image.open(archivo).convert("RGB").load() if archivo.exists() else None


def altura(p):
    """Altura en metros según el modelo de elevación de la guía (Terrain Tiles, nivel 12)."""
    lon, lat = p
    n = 2 ** 12
    x = (lon + 180) / 360 * n
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    pixeles = baldosa(int(x), int(y))
    if pixeles is None:
        return None
    r, g, b = pixeles[int((x % 1) * 256), int((y % 1) * 256)]
    return r * 256 + g + b / 256 - 32768


def desnivel(puntos, cada=50):
    """Metros que se suben y se bajan, muestreando cada «cada» metros e ignorando ondulaciones de menos de 3 m."""
    muestras = [puntos[0]]
    for a, b in zip(puntos, puntos[1:]):
        pasos = max(1, int(metros(a, b) // cada))
        muestras += [(a[0] + (b[0] - a[0]) * k / pasos, a[1] + (b[1] - a[1]) * k / pasos) for k in range(1, pasos + 1)]
    alturas = [h for h in map(altura, muestras) if h is not None]
    sube = baja = 0.0
    base = alturas[0] if alturas else 0
    for h in alturas[1:]:
        if abs(h - base) >= 3:
            sube, baja = sube + max(0, h - base), baja + max(0, base - h)
            base = h
    return round(sube), round(baja)


def caminos(grafo, origen):
    costo, previo, cola = {origen: 0.0}, {}, [(0.0, origen)]
    while cola:
        c, n = heapq.heappop(cola)
        if c > costo[n]:
            continue
        for m, largo, _ in grafo[n]:
            if c + largo < costo.get(m, 1e12):
                costo[m], previo[m] = c + largo, n
                heapq.heappush(cola, (c + largo, m))
    return costo, previo


def main():
    capa = lambda nombre: json.loads((DATOS / nombre).read_text(encoding="utf-8"))
    recursos = {r["slug"]: r for r in capa("recursos.json")}
    gps = {f["properties"]["es"]: tuple(f["geometry"]["coordinates"]) for f in capa("servicios.geojson")["features"]}
    control = {f["properties"]["nombre"]: tuple(f["geometry"]["coordinates"])
               for f in capa("puntos_control.geojson")["features"] if f["properties"]["hoja"] == "laguna m"}
    fin = lambda slug: (recursos[slug]["lon"], recursos[slug]["lat"])

    # lugar -> (dónde se deja la carretera, puntos del tramo a pie, ¿aproximado?)
    tramos = {
        "laguna-de-los-milagros": (gps["Muelle"], [gps["Muelle"]], False),
        "catarata-cachiyacu": (gps["Entrada a la catarata"], [gps["Entrada a la catarata"], fin("catarata-cachiyacu")], False),
        "bosque-renaco": (fin("bosque-renaco"), [fin("bosque-renaco")], True),
        "laguna-mistica": (control["P.C.15"], [control["P.C.15"], gps["Recepción Mística"], control["P.C.16"]], False),
        "cueva-del-dios-eros": (fin("cueva-del-dios-eros"), [fin("cueva-del-dios-eros")], True),
    }
    grafo = red()
    cercano = lambda p, nodos: min(nodos, key=lambda n: metros(n, p))
    origen = cercano(PLAZA, grafo)
    costo, previo = caminos(grafo, origen)
    rutas = {}
    for slug, (bajada, pie, aproximado) in tramos.items():
        n = cercano(bajada, costo)
        via, total = [n], costo[n]
        while n != origen:
            n = previo[n]
            via.append(n)
        pie = [via[0], *pie]
        a_pie = sum(metros(a, b) for a, b in zip(pie, pie[1:]))
        # Solo el tramo a pie: en carretera el modelo (píxeles de ~38 m) mezcla la vía con las laderas.
        pie_sube, pie_baja = desnivel(pie, 20)
        rutas[slug] = {
            "metros": round(total), "metros_pie": round(a_pie, -1), "aproximado": aproximado,
            "pie_sube": pie_sube, "pie_baja": pie_baja,
            "via": redondear(simplificar(via[::-1], 2)), "pie": redondear(pie),
        }
        print(f"{slug}: {total / 1000:.1f} km por carretera + {a_pie:.0f} m a pie"
              f" (sube {pie_sube} m, baja {pie_baja} m){' (aproximado)' if aproximado else ''}")
    (DATOS / "rutas.json").write_text(json.dumps(rutas, separators=(",", ":")), encoding="utf-8")
    exportar_red(grafo)


def exportar_red(grafo):
    """Red de carreteras para calcular en el celular la ruta desde donde está el turista.

    Se guardan los cruces, los extremos y los puntos donde cambia la vía (nodos), y entre ellos el trazo
    simplificado de cada tramo, con su clase y su nombre para escribir la hoja de ruta:
    {"nodos": [lon, lat, …], "clases": […], "nombres": […],
     "tramos": [[nodo_a, nodo_b, metros, [lon, lat, … puntos intermedios], clase, nombre], …]}
    """
    cruces = [n for n, vecinos in grafo.items() if len(vecinos) != 2 or vecinos[0][2] != vecinos[1][2]]
    indice = {n: i for i, n in enumerate(cruces)}
    clases, nombres = {}, {"": 0}
    recorridos, tramos = set(), []
    for inicio in cruces:
        for siguiente, largo, datos in grafo[inicio]:
            if (inicio, siguiente) in recorridos:
                continue
            puntos, total, previo, actual = [inicio, siguiente], largo, inicio, siguiente
            recorridos.add((inicio, siguiente))
            while actual not in indice:  # nodo intermedio: dos vecinos por la misma vía
                (otro, largo), = [(m, l) for m, l, _ in grafo[actual] if m != previo] or [(None, 0)]
                if otro is None:
                    break
                recorridos.add((actual, otro))
                previo, actual = actual, otro
                puntos.append(actual)
                total += largo
            if actual not in indice:
                continue
            recorridos.add((actual, previo))  # el mismo tramo recorrido al revés
            medio = [c for p in redondear(simplificar(puntos, 2))[1:-1] for c in p]
            clase, nombre = datos
            tramos.append([indice[inicio], indice[actual], round(total), medio,
                           clases.setdefault(clase, len(clases)), nombres.setdefault(nombre, len(nombres))])
    nodos = [c for p in redondear(cruces) for c in p]
    salida = DATOS / "red.json"
    salida.write_text(json.dumps({"nodos": nodos, "clases": list(clases), "nombres": list(nombres), "tramos": tramos},
                                 separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print(f"red: {len(cruces)} cruces, {len(tramos)} tramos, {salida.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
