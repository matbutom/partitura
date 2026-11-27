"""Sirve la demo en http://localhost:8000, lista los PNG de la carpeta assets
y guarda ahí los objetos nuevos que se recortan en el navegador.

Uso:  python servidor.py
"""
import base64
import binascii
import http.server
import json
import os
import re
import socketserver
import webbrowser

PUERTO = 8000
RAIZ = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(RAIZ, "assets")
ORIGINALES = os.path.join(RAIZ, "originales")
MEDIDAS = os.path.join(ASSETS, "medidas.json")
LISTA = os.path.join(ASSETS, "lista.json")
EXTENSIONES = (".png", ".webp")
EXT_ORIGINAL = {"jpg", "jpeg", "png", "webp", "heic", "heif", "gif", "bmp", "tif", "tiff"}
MAX_CUERPO = 60_000_000   # bytes


def lista_assets():
    os.makedirs(ASSETS, exist_ok=True)
    archivos = sorted(f for f in os.listdir(ASSETS) if f.lower().endswith(EXTENSIONES))
    return ["assets/" + f for f in archivos]


def escribir_lista():
    """assets/lista.json: la misma lista, para abrir la demo sin este servidor (Live Server, GitHub Pages)."""
    texto = json.dumps(lista_assets(), ensure_ascii=False, indent=2) + "\n"
    try:
        with open(LISTA, encoding="utf-8") as f:
            if f.read() == texto:
                return
    except OSError:
        pass
    with open(LISTA, "w", encoding="utf-8") as f:
        f.write(texto)


def libre(carpeta, nombre, ext):
    """Un nombre que no pise un archivo existente: nombre, nombre-2, nombre-3…"""
    final, i = nombre, 2
    while os.path.exists(os.path.join(carpeta, f"{final}.{ext}")):
        final, i = f"{nombre}-{i}", i + 1
    return final


class Manejador(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=RAIZ, **kwargs)

    def responder_json(self, codigo, datos):
        cuerpo = json.dumps(datos, ensure_ascii=False).encode("utf-8")
        self.send_response(codigo)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)

    def do_GET(self):
        if self.path.split("?")[0] == "/lista-assets":
            self.responder_json(200, lista_assets())
            return
        super().do_GET()

    # Objeto nuevo: {nombre, mm, png (base64), original (base64, opcional), ext}
    # Escribe assets/<nombre>.png, su tamaño en assets/medidas.json y la foto en originales/.
    def do_POST(self):
        if self.path.split("?")[0] != "/guardar-asset":
            self.send_error(404)
            return
        # Solo desde este mismo computador: nadie más en la red puede escribir archivos.
        if self.client_address[0] not in ("127.0.0.1", "::1", "::ffff:127.0.0.1"):
            self.send_error(403)
            return
        try:
            largo = int(self.headers.get("Content-Length", 0))
            if not 0 < largo <= MAX_CUERPO:
                raise ValueError("tamaño")
            datos = json.loads(self.rfile.read(largo))
            nombre = re.sub(r"[^a-z0-9]+", "-", str(datos.get("nombre", "")).lower()).strip("-")[:40] or "objeto"
            mm = round(min(400.0, max(5.0, float(datos["mm"]))), 1)
            png = base64.b64decode(datos["png"], validate=True)
            if not png.startswith(b"\x89PNG\r\n\x1a\n"):
                raise ValueError("no es PNG")
        except (ValueError, KeyError, TypeError, binascii.Error, json.JSONDecodeError):
            self.send_error(400)
            return

        os.makedirs(ASSETS, exist_ok=True)
        final = libre(ASSETS, nombre, "png")
        with open(os.path.join(ASSETS, final + ".png"), "wb") as f:
            f.write(png)

        ext = str(datos.get("ext", "")).lower()
        if datos.get("original") and ext in EXT_ORIGINAL:
            try:
                original = base64.b64decode(datos["original"], validate=True)
                os.makedirs(ORIGINALES, exist_ok=True)
                with open(os.path.join(ORIGINALES, libre(ORIGINALES, final, ext) + "." + ext), "wb") as f:
                    f.write(original)
            except (binascii.Error, OSError):
                pass

        try:
            with open(MEDIDAS, encoding="utf-8") as f:
                medidas = json.load(f)
        except (OSError, json.JSONDecodeError):
            medidas = {}
        medidas[final + ".png"] = int(mm) if mm == int(mm) else mm
        with open(MEDIDAS, "w", encoding="utf-8") as f:
            json.dump(dict(sorted(medidas.items())), f, ensure_ascii=False, indent=2)
            f.write("\n")
        escribir_lista()

        self.responder_json(200, {"src": f"assets/{final}.png", "mm": medidas[final + ".png"]})

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass


class Servidor(socketserver.TCPServer):
    allow_reuse_address = True


if __name__ == "__main__":
    escribir_lista()
    with Servidor(("", PUERTO), Manejador) as servidor:
        url = f"http://localhost:{PUERTO}"
        print(f"Demo en {url}  (Ctrl+C para cerrar)")
        webbrowser.open(url)
        try:
            servidor.serve_forever()
        except KeyboardInterrupt:
            pass
