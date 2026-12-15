"""Prepara las fotos de cada lugar para la página.

Lee las fotos anotadas en fotos/fuentes.csv (en ese orden) y escribe:
  web/public/fotos/{nombre}.webp        hasta 1600 px de ancho, para verlas en grande
  web/public/fotos/{nombre}-chica.webp  hasta 640 px, para tarjetas y miniaturas
  web/public/datos/fotos.json           {lugar: [{grande, chica, ancho, alto, texto, textoEn, autor, foco}]}
Nunca agranda una foto: si es chica, se publica con su tamaño.
"""
import csv
import json
from pathlib import Path

from PIL import Image, ImageOps

RAIZ = Path(__file__).resolve().parent.parent
SALIDA = RAIZ / "web" / "public" / "fotos"


def reducida(foto: Image.Image, ancho: int) -> Image.Image:
    if foto.width <= ancho:
        return foto
    return foto.resize((ancho, round(foto.height * ancho / foto.width)), Image.LANCZOS)


def main():
    SALIDA.mkdir(parents=True, exist_ok=True)
    for viejo in SALIDA.glob("*.webp"):
        viejo.unlink()
    fotos: dict[str, list] = {}
    with open(RAIZ / "fotos" / "fuentes.csv", encoding="utf-8-sig", newline="") as f:
        for fila in csv.DictReader(f):
            ruta = RAIZ / fila["archivo"]
            if not ruta.is_file():
                raise SystemExit(f"Falta la foto {ruta}")
            lugar = ruta.parent.name.split("-", 1)[1]  # "1-laguna-de-los-milagros" → "laguna-de-los-milagros"
            nombre = ruta.stem
            foto = ImageOps.exif_transpose(Image.open(ruta)).convert("RGB")
            reducida(foto, 1600).save(SALIDA / f"{nombre}.webp", quality=82, method=6)
            reducida(foto, 640).save(SALIDA / f"{nombre}-chica.webp", quality=78, method=6)
            fotos.setdefault(lugar, []).append({
                "grande": f"/fotos/{nombre}.webp", "chica": f"/fotos/{nombre}-chica.webp",
                "ancho": foto.width, "alto": foto.height,
                "texto": fila["nota"].strip(), "textoEn": (fila.get("nota en inglés") or "").strip(), "autor": fila["autor"].strip(),
                "foco": int(fila.get("encuadre (altura del punto de interés en %)") or 50),
            })
            print(f"{lugar}: {nombre} ({foto.width}×{foto.height})")
    (RAIZ / "web" / "public" / "datos" / "fotos.json").write_text(
        json.dumps(fotos, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
