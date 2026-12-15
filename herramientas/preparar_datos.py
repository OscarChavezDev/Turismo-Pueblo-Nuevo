"""Convierte los Excel originales en los datos que usa la guía web.

Uso:  python herramientas/preparar_datos.py
Lee los dos Excel (no los modifica) y textos.json, aplica las correcciones acordadas y escribe
web/public/datos/recursos.json, servicios.geojson y puntos_control.geojson.
"""
import json
import math
import warnings
from pathlib import Path

import openpyxl

warnings.filterwarnings("ignore")
RAIZ = Path(__file__).resolve().parent.parent
SALIDA = RAIZ / "web" / "public" / "datos"

# Correcciones acordadas (docs/01-requisitos.md, sección 9): (hoja, punto) -> {columna: valor}
CORRECCIONES = {
    ("laguna m", "Entr.L.Mistica"): {"este": 389391},
    ("laguna m", "P.C.9"): {"norte": 8988501},
    ("laguna m", "Z.Cuatrimotos"): {"norte": 8989202, "provisional": True},
}

TIPOS = {"Lagunas": "laguna", "Cataratas": "catarata", "Bosques": "bosque", "Cuevas": "cueva"}

# código -> (slug, ubicación). La ubicación es una lista de puntos del levantamiento (se
# promedian) o una coordenada fija (lat, lon). La Laguna de los Milagros usa el centro de su
# contorno en OpenStreetMap: la coordenada del registro (ANA) cae 153 m fuera del agua.
UBICACION = {
    1: ("laguna-de-los-milagros", (-9.144718, -75.99514)),
    2: ("catarata-cachiyacu", [("pueblo nuevo", "CATARATA-CACHIYACU")]),
    3: ("bosque-renaco", [("pueblo nuevo", "BOSQUE-RENACO")]),
    4: ("laguna-mistica", (-9.135411, -75.999966)),  # centro del agua en Sentinel-2, 26/10/2026
    5: ("cueva-del-dios-eros", [("cueva", "Z.Canopy")]),
}

# Edificios y sitios que ayudan a ubicarse: punto -> (tipo, español, inglés)
REFERENCIAS = {
    ("pueblo nuevo", "MUNICIPALIDAD PN"): ("municipalidad", "Municipalidad", "Town hall"),
    ("pueblo nuevo", "COLEGIO-PN"): ("colegio", "Colegio", "School"),
    ("pueblo nuevo", "I.E. SJP"): ("colegio", "I.E. San Juan de Porvenir", "San Juan de Porvenir school"),
    ("pueblo nuevo", "COMISARIA"): ("comisaria", "Comisaría", "Police station"),
}

# punto -> (recurso, tipo, nombre en español, nombre en inglés)
SERVICIOS = {
    ("laguna m", "recep4"): (1, "recepcion", "Recepción 4", "Reception 4"),
    ("laguna m", "Z.Canopy"): (1, "canopy", "Canopy", "Zip line"),
    ("laguna m", "Piscigranja"): (1, "piscigranja", "Piscigranja", "Fish farm"),
    ("laguna m", "T.Basura"): (1, "basura", "Tacho de basura", "Rubbish bin"),
    ("laguna m", "La Jungla"): (1, "recreo", "La Jungla", "La Jungla"),
    ("laguna m", "Artesania"): (1, "artesania", "Artesanía", "Handicrafts"),
    ("laguna m", "Z.Cuatrimotos"): (1, "cuatrimotos", "Cuatrimotos", "Quad bikes"),
    ("laguna m", "recep. Asevilla"): (1, "recepcion", "Recepción Asevilla", "Asevilla reception"),
    ("laguna m", "Z.niños"): (1, "ninos", "Zona de niños", "Children's area"),
    ("laguna m", "Z.Nado"): (1, "nado", "Zona de nado", "Swimming area"),
    ("laguna m", "recep.3"): (1, "recepcion", "Recepción 3", "Reception 3"),
    ("laguna m", "baño.2"): (1, "bano", "Baño 2", "Toilets 2"),
    ("laguna m", "Rest.2"): (1, "restaurante", "Restaurante 2", "Restaurant 2"),
    ("laguna m", "Muelle"): (1, "muelle", "Muelle", "Pier"),
    ("laguna m", "Rest.3"): (1, "restaurante", "Restaurante 3", "Restaurant 3"),
    ("laguna m", "Entr. Pucashungo"): (1, "entrada", "Entrada Pukka Shungo", "Pukka Shungo entrance"),
    ("laguna m", "Entr.pueblo2"): (1, "entrada", "Entrada desde el pueblo", "Village entrance"),
    ("laguna m", "Entr.1"): (1, "entrada", "Entrada 1", "Entrance 1"),
    ("laguna m", "Entr.3"): (1, "entrada", "Entrada 3", "Entrance 3"),
    ("laguna m", "Entr.4"): (1, "entrada", "Entrada 4", "Entrance 4"),
    ("laguna m", "Entr.L.Mistica"): (4, "entrada", "Entrada Laguna Mística", "Laguna Mística entrance"),
    ("laguna m", "recep. Mistica"): (4, "recepcion", "Recepción Mística", "Mística reception"),
    ("laguna m", "Baño.M."): (4, "bano", "Baño Mística", "Mística toilets"),
    ("pueblo nuevo", "ENTRADA-CATARATA"): (2, "entrada", "Entrada a la catarata", "Waterfall entrance"),
}


def utm18s_a_latlon(este, norte):
    """UTM WGS84 zona 18 sur a latitud y longitud en grados."""
    a, f, k0 = 6378137.0, 1 / 298.257223563, 0.9996
    e2 = f * (2 - f)
    ep = e2 / (1 - e2)
    x, m = este - 500000, (norte - 10000000) / k0
    mu = m / (a * (1 - e2 / 4 - 3 * e2**2 / 64 - 5 * e2**3 / 256))
    e1 = (1 - math.sqrt(1 - e2)) / (1 + math.sqrt(1 - e2))
    p = (mu + (3 * e1 / 2 - 27 * e1**3 / 32) * math.sin(2 * mu)
         + (21 * e1**2 / 16 - 55 * e1**4 / 32) * math.sin(4 * mu)
         + (151 * e1**3 / 96) * math.sin(6 * mu))
    s, c, t = math.sin(p), math.cos(p), math.tan(p)
    cc, tt = ep * c * c, t * t
    n = a / math.sqrt(1 - e2 * s * s)
    r = a * (1 - e2) / (1 - e2 * s * s) ** 1.5
    d = x / (n * k0)
    lat = p - (n * t / r) * (d**2 / 2 - (5 + 3 * tt + 10 * cc - 4 * cc**2 - 9 * ep) * d**4 / 24
                             + (61 + 90 * tt + 298 * cc + 45 * tt**2) * d**6 / 720)
    lon = (d - (1 + 2 * tt + cc) * d**3 / 6
           + (5 - 2 * cc + 28 * tt - 3 * cc**2 + 8 * ep + 24 * tt**2) * d**5 / 120) / c
    return round(math.degrees(lat), 6), round(-75 + math.degrees(lon), 6)


def leer_puntos():
    libro = openpyxl.load_workbook(RAIZ / "pueblo nuevo_medidas.xlsx", data_only=True)
    puntos, aplicadas = {}, set()
    for hoja in libro:
        nombre_hoja = hoja.title.strip()
        for nombre, este, norte, _cota in hoja.iter_rows(min_row=2, max_col=4, values_only=True):
            if nombre is None:
                continue
            clave = (nombre_hoja, str(nombre).strip())
            if clave in puntos:  # P.CONTROL15 está repetido: son dos puntos distintos
                puntos[(clave[0], clave[1] + "A")] = puntos.pop(clave)
                clave = (clave[0], clave[1] + "B")
            fila = {"este": este, "norte": norte, "provisional": False}
            if clave in CORRECCIONES:
                fila.update(CORRECCIONES[clave])
                aplicadas.add(clave)
            fila["lat"], fila["lon"] = utm18s_a_latlon(fila["este"], fila["norte"])
            puntos[clave] = fila
    faltan = set(CORRECCIONES) - aplicadas
    if faltan:
        raise SystemExit(f"Correcciones sin punto en el Excel: {faltan}")
    return puntos


def leer_recursos(puntos):
    libro = openpyxl.load_workbook(RAIZ / "sistema_de_registro_pueblo_nuevo_corregido.xlsx", data_only=True)
    hoja = libro["Recursos"]
    filas = hoja.iter_rows(min_row=2, min_col=2, values_only=True)
    columnas = [str(c).strip() for c in next(filas) if c]
    textos = json.loads((RAIZ / "herramientas" / "textos.json").read_text(encoding="utf-8"))
    recursos = []
    for valores in filas:
        fila = dict(zip(columnas, valores))
        codigo = fila["CÓDIGO DEL RECURSO"]
        if not isinstance(codigo, (int, float)):  # fila de leyenda
            continue
        codigo = int(codigo)
        slug, origen = UBICACION[codigo]
        if isinstance(origen, tuple):
            lat, lon = origen
        else:
            lat = round(sum(puntos[p]["lat"] for p in origen) / len(origen), 6)
            lon = round(sum(puntos[p]["lon"] for p in origen) / len(origen), 6)
        recursos.append({
            "codigo": codigo,
            "slug": slug,
            "nombre": fila["NOMBRE DEL RECURSO"].strip(),
            "tipo": TIPOS[fila["SUB TIPO CATEGORÍA"].strip()],
            "costo": fila["COSTO DE INGRESO (S/)"],
            "minutos": fila["TIEMPO DESDE PUNTO DE PARTIDA (min)"],
            "mincetur": fila["REGISTRO MINCETUR"].strip() == "Inventariado",
            "lat": lat,
            "lon": lon,
            **textos[slug],
        })
    return sorted(recursos, key=lambda r: r["codigo"])


def punto(lat, lon, propiedades):
    return {"type": "Feature", "properties": propiedades,
            "geometry": {"type": "Point", "coordinates": [lon, lat]}}


def escribir(nombre, datos):
    (SALIDA / nombre).write_text(json.dumps(datos, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def main():
    SALIDA.mkdir(parents=True, exist_ok=True)
    puntos = leer_puntos()
    recursos = leer_recursos(puntos)
    servicios = [
        punto(puntos[c]["lat"], puntos[c]["lon"],
              {"recurso": r, "tipo": t, "es": es, "en": en, "provisional": puntos[c]["provisional"]})
        for c, (r, t, es, en) in SERVICIOS.items()
    ]
    referencias = [punto(puntos[c]["lat"], puntos[c]["lon"], {"tipo": t, "es": es, "en": en})
                   for c, (t, es, en) in REFERENCIAS.items()]
    control = [punto(p["lat"], p["lon"], {"hoja": h, "nombre": n}) for (h, n), p in puntos.items()
               if n.startswith(("P.CONTROL", "P.C."))]
    escribir("recursos.json", recursos)
    escribir("servicios.geojson", {"type": "FeatureCollection", "features": servicios})
    escribir("referencias.geojson", {"type": "FeatureCollection", "features": referencias})
    escribir("puntos_control.geojson", {"type": "FeatureCollection", "features": control})
    print(f"{len(puntos)} puntos leídos: {len(recursos)} recursos, {len(servicios)} servicios, {len(control)} de control")


if __name__ == "__main__":
    main()
