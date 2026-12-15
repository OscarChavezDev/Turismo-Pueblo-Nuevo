"""Rutas desde la Plaza de Armas de Tingo María hasta cada lugar.

Uso:  python herramientas/preparar_rutas.py     (después de preparar_datos y preparar_mapa)
La carretera sale de OpenStreetMap (camino más corto). El tramo a pie sale de los puntos GPS
del levantamiento; donde no hay puntos se une en línea recta y se marca como aproximado.
"""
import heapq
import json

from preparar_mapa import CLASE_VIA, DATOS, linea, metros, osm, redondear, simplificar

PLAZA = (-75.9957, -9.2953)


def red():
    grafo = {}
    for e in osm("base"):
        clase = CLASE_VIA.get(e["tags"].get("highway", "").removesuffix("_link"))
        if not clase or clase == "sendero":
            continue
        puntos = linea(e)
        for a, b in zip(puntos, puntos[1:]):
            largo = metros(a, b)
            grafo.setdefault(a, []).append((b, largo))
            grafo.setdefault(b, []).append((a, largo))
    return grafo


def caminos(grafo, origen):
    costo, previo, cola = {origen: 0.0}, {}, [(0.0, origen)]
    while cola:
        c, n = heapq.heappop(cola)
        if c > costo[n]:
            continue
        for m, largo in grafo[n]:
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
        rutas[slug] = {
            "metros": round(total), "metros_pie": round(a_pie, -1), "aproximado": aproximado,
            "via": redondear(simplificar(via[::-1], 2)), "pie": redondear(pie),
        }
        print(f"{slug}: {total / 1000:.1f} km por carretera + {a_pie:.0f} m a pie{' (aproximado)' if aproximado else ''}")
    (DATOS / "rutas.json").write_text(json.dumps(rutas, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    main()
