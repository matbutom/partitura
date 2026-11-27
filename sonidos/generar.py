"""Genera las variaciones de cada objeto en sonidos/salida/: un .wav, su espectrograma y una página para escucharlos.

Uso (desde la carpeta del proyecto):
    .venv/bin/python sonidos/generar.py
Luego: python servidor.py y abrir http://localhost:8000/sonidos/
"""
import html
import os

import numpy as np
from PIL import Image, ImageDraw
from scipy.io import wavfile

import objetos as ob

AQUI = os.path.dirname(os.path.abspath(__file__))
SALIDA = os.path.join(AQUI, "salida")

PAPEL = (236, 235, 231)
TINTA = np.array([29, 29, 27])
ACENTO = (229, 72, 43)


def serie(funcion, variantes, hueco=0.35):
    """Varias versiones seguidas, como si pasaran por la línea de lectura una tras otra."""
    partes = []
    for v in variantes:
        partes += [funcion(**v), np.zeros(ob.muestras(hueco))]
    return np.concatenate(partes)


# nombre, título, función que genera el audio
VARIANTES = {
    "piedra": [
        ("piedra-chica", "piedra chica: 40 mm, clara", lambda: ob.piedra(40, 0.8, 1)),
        ("piedra-media", "piedra media: 97 mm (la de la bandeja)", lambda: ob.piedra(97, 0.5, 2)),
        ("piedra-grande", "piedra grande: 160 mm, oscura", lambda: ob.piedra(160, 0.3, 3)),
        ("piedra-peso", "la misma piedra de 97 mm con tres pesos: solo el clac, intermedio (el elegido) y pesada",
         lambda: serie(ob.piedra, [dict(tam_mm=97, luz=0.5, semilla=2, peso=p) for p in (0.0, 0.12, 0.3)], hueco=0.6)),
        ("piedra-serie", "cinco piedras distintas, una tras otra",
         lambda: serie(ob.piedra, [dict(tam_mm=t, luz=l, semilla=s) for t, l, s in
                                   [(60, .7, 4), (97, .5, 5), (130, .4, 6), (45, .8, 7), (110, .3, 8)]])),
    ],
    "fosforo": [
        ("fosforo", "fósforo: 75 mm (el de la bandeja)", lambda: ob.fosforo(75, 0.6, 1)),
        ("fosforo-otro", "otro fósforo igual: cada encendido es distinto", lambda: ob.fosforo(75, 0.6, 2)),
        ("fosforo-largo", "fósforo largo: 110 mm, llama más larga", lambda: ob.fosforo(110, 0.6, 3)),
    ],
    "fosforo-quemado": [
        ("quemado", "fósforo quemado que se quiebra", lambda: ob.fosforo_quemado(75, 0.25, 1)),
        ("quemado-otro", "otro, más oscuro: más sordo", lambda: ob.fosforo_quemado(75, 0.05, 2)),
    ],
    "reloj": [
        ("reloj", "reloj: el tic-tac de 230 mm con correa (caja de 40 mm)", lambda: ob.reloj(230, 0.5, semilla=1)),
        ("reloj-chico", "reloj chico: 140 mm (caja de 24 mm), más agudo", lambda: ob.reloj(140, 0.5, semilla=2)),
        ("reloj-detalle", "un solo latido, lento: se oyen los tres clics del escape",
         lambda: ob.reloj(230, 0.5, latidos=1.25, dur=1.6, semilla=1)),
    ],
    "cortacarton": [
        ("cortacarton-papel", "cortar una hoja de papel", lambda: ob.cortacarton(210, 0.6, 1, "papel")),
        ("cortacarton-carton", "cortar cartón corrugado", lambda: ob.cortacarton(210, 0.5, 2, "carton")),
        ("cortacarton-gestos", "papel: un corte rápido y uno lento",
         lambda: serie(ob.cortacarton, [dict(semilla=3, material="papel", dur=0.25), dict(semilla=4, material="papel", dur=1.1)], hueco=0.3)),
        ("cortacarton-carton-lento", "cartón, lento: se oye cada onda", lambda: ob.cortacarton(210, 0.5, 5, "carton", dur=1.6)),
    ],
    "domino": [
        ("domino", "una ficha contra otra: 66 mm", lambda: ob.domino(66, 0.8, 1)),
        ("domino-chico", "fichas chicas: 40 mm, más agudas", lambda: ob.domino(40, 0.8, 2)),
        ("domino-fila", "una fila de diez dominós que cae", lambda: ob.domino_fila(10, 66, 3)),
    ],
    "lapiz": [
        ("lapiz", "escribir: lápiz de 220 mm, mina dura (clara)", lambda: ob.lapiz(220, 0.8, 1)),
        ("lapiz-blando", "mina blanda (oscura): más suave", lambda: ob.lapiz(220, 0.15, 2)),
    ],
    "concha": [
        ("concha", "el mar en la concha: 149 mm", lambda: ob.concha(149, 0.7, 1)),
        ("concha-chica", "concha chica: 80 mm, mar más agudo", lambda: ob.concha(80, 0.7, 2)),
    ],
    "cortahilachas": [
        ("cortahilachas", "descoser una costura: ocho puntadas", lambda: ob.cortahilachas(100, 0.5, 1)),
        ("cortahilachas-hilo", "un solo hilo, lento", lambda: ob.cortahilachas(100, 0.5, 2, puntadas=1)),
    ],
}


def escribir_wav(ruta, x):
    wavfile.write(ruta, ob.SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))


def espectrograma(x, ruta, ancho_px_por_s=420, alto=200, onda=44):
    """Espectrograma con frecuencia logarítmica (50 Hz – 20 kHz) y la forma de onda arriba, en tinta sobre papel."""
    nfft, salto = 2048, 256
    ventana = np.hanning(nfft)
    marcos = max(1, 1 + (len(x) - nfft) // salto)
    xs = np.pad(x, (0, max(0, nfft - len(x))))
    S = np.empty((nfft // 2 + 1, marcos))
    for i in range(marcos):
        S[:, i] = np.abs(np.fft.rfft(xs[i * salto:i * salto + nfft] * ventana))
    db = 20 * np.log10(S + 1e-9)
    db = np.clip((db - (db.max() - 72)) / 72, 0, 1)                 # 72 dB de rango
    frecs = np.fft.rfftfreq(nfft, 1 / ob.SR)
    filas = np.geomspace(20000, 50, alto)
    idx = np.clip(np.searchsorted(frecs, filas), 0, len(frecs) - 1)
    img = db[idx]
    ancho = max(120, int(len(x) / ob.SR * ancho_px_por_s))
    cols = np.linspace(0, marcos - 1, ancho).astype(int)
    img = img[:, cols] ** 0.8
    rgb = (np.array(PAPEL) * (1 - img[..., None]) + TINTA * img[..., None]).astype(np.uint8)

    lienzo = Image.new("RGB", (ancho, alto + onda + 6), PAPEL)
    lienzo.paste(Image.fromarray(rgb), (0, onda + 6))
    d = ImageDraw.Draw(lienzo)
    # Forma de onda: el pico de cada columna.
    trozos = np.array_split(x, ancho)
    medio = onda / 2
    for c, t in enumerate(trozos):
        if len(t):
            a = float(np.max(np.abs(t)))
            d.line([(c, medio - a * medio), (c, medio + a * medio)], fill=tuple(TINTA))
    # Marcas de frecuencia: 100 Hz, 1 kHz, 10 kHz.
    for f, txt in [(100, "100"), (1000, "1k"), (10000, "10k")]:
        y = onda + 6 + int(np.interp(np.log(f), np.log(filas[::-1]), np.arange(alto)[::-1]))
        d.line([(0, y), (6, y)], fill=ACENTO)
        d.text((9, y - 6), txt, fill=ACENTO)
    lienzo.save(ruta)


def pagina(hechos):
    bloques = []
    for nombre, variantes in hechos.items():
        f = ob.FICHAS[nombre]
        filas = "".join(f"<tr><th>{html.escape(k)}</th><td>{html.escape(v)}</td></tr>" for k, v in f.items())
        items = "".join(
            f'<figure><figcaption>{html.escape(t)} · {d:.1f} s</figcaption>'
            f'<audio controls preload="none" src="salida/{a}.wav"></audio>'
            f'<img src="salida/{a}.png" alt="espectrograma de {html.escape(t)}"></figure>'
            for a, t, d in variantes)
        bloques.append(f"<section><h2>{nombre}</h2><table>{filas}</table>{items}</section>")
    return f"""<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Partitura · sonidos</title>
<style>
  body {{ margin: 0 auto; max-width: 980px; padding: 24px 16px 60px; background: #ecebe7; color: #1d1d1b;
         font: 12px/1.55 ui-monospace, "SF Mono", Menlo, monospace; }}
  h1 {{ font-size: 14px; font-weight: normal; }}
  h2 {{ font-size: 13px; font-weight: normal; margin: 40px 0 10px; border-top: 1px dashed rgba(29,29,27,.3); padding-top: 16px; }}
  p {{ max-width: 70ch; color: rgba(29,29,27,.7); }}
  table {{ border-collapse: collapse; margin-bottom: 16px; }}
  th {{ text-align: left; font-weight: normal; color: rgba(29,29,27,.55); padding: 2px 16px 2px 0; vertical-align: top; white-space: nowrap; }}
  td {{ padding: 2px 0; }}
  figure {{ margin: 0 0 22px; }}
  figcaption {{ margin-bottom: 4px; }}
  audio {{ display: block; width: 100%; max-width: 420px; height: 32px; margin-bottom: 6px; }}
  img {{ display: block; max-width: 100%; image-rendering: auto; }}
  .volver a {{ color: inherit; text-decoration: none; border-bottom: 1px dashed rgba(29,29,27,.3); }}
  .volver a:hover {{ border-bottom-style: solid; }}
</style></head><body>
<p class="volver"><a href="../">← volver a la obra</a></p>
<h1>Partitura · sonidos figurativos (prototipos)</h1>
<p>Cada objeto es un objeto sonoro descrito con los siete criterios de Schaeffer. No son grabaciones: se componen
con síntesis y cambian con lo que la cámara lee (tamaño y luz). Debajo de cada sonido, su espectrograma:
la frecuencia sube hacia arriba (escala logarítmica, 50 Hz a 20 kHz) y el tiempo corre hacia la derecha.</p>
{''.join(bloques)}
</body></html>
"""


if __name__ == "__main__":
    os.makedirs(SALIDA, exist_ok=True)
    hechos = {}
    for nombre, variantes in VARIANTES.items():
        hechos[nombre] = []
        for archivo, titulo, hacer in variantes:
            x = hacer()
            escribir_wav(os.path.join(SALIDA, archivo + ".wav"), x)
            espectrograma(x, os.path.join(SALIDA, archivo + ".png"))
            hechos[nombre].append((archivo, titulo, len(x) / ob.SR))
            print(f"{archivo:16s} {len(x) / ob.SR:5.2f} s")
    with open(os.path.join(AQUI, "index.html"), "w", encoding="utf-8") as f:
        f.write(pagina(hechos))
    print("listo: sonidos/index.html")
