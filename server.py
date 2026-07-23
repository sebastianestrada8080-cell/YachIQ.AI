#!/usr/bin/env python3
"""Servidor Yachiq AI accesible en red LAN con proxy hacia Ollama."""

from __future__ import annotations

import http.server
import json
import os
import re
import socket
import socketserver
import sys
import threading
import urllib.error
import urllib.request
import webbrowser
from pathlib import Path
from urllib.parse import urlparse

import database as db

ROOT = Path(__file__).resolve().parent
CONFIG_FILE = ROOT / "config.env"


def load_config() -> dict[str, str]:
    defaults = {
        "HOST": "0.0.0.0",
        "PORT": "5500",
        "OLLAMA_HOST": "127.0.0.1",
        "OLLAMA_PORT": "11434",
        "OPEN_BROWSER": "true",
    }

    if CONFIG_FILE.exists():
        for line in CONFIG_FILE.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            defaults[key.strip()] = value.strip()

    for key in defaults:
        if key in os.environ:
            defaults[key] = os.environ[key]

    return defaults


CONFIG = load_config()
HOST = CONFIG["HOST"]
PORT = int(CONFIG["PORT"])
OLLAMA_BASE = f"http://{CONFIG['OLLAMA_HOST']}:{CONFIG['OLLAMA_PORT']}"
OPEN_BROWSER = CONFIG["OPEN_BROWSER"].lower() in {"1", "true", "yes", "on"}

db.init_db()


def get_lan_addresses() -> list[str]:
    addresses: list[str] = []

    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(("8.8.8.8", 80))
            primary = sock.getsockname()[0]
            if not primary.startswith("127."):
                addresses.append(primary)
    except OSError:
        pass

    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            ip = info[4][0]
            if not ip.startswith("127.") and ip not in addresses:
                addresses.append(ip)
    except OSError:
        pass

    return addresses


class YachiqHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, format: str, *args) -> None:
        client = self.client_address[0]
        sys.stdout.write(f"[{client}] {format % args}\n")
        sys.stdout.flush()

    def end_headers(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        super().end_headers()

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.end_headers()

    def do_GET(self) -> None:
        if self.path == "/api/health":
            self._health()
            return
        if self.path == "/api/auth/me":
            self._auth_me()
            return
        if self.path == "/api/chats":
            self._list_chats()
            return
        chat_match = re.match(r"^/api/chats/(\d+)$", self.path)
        if chat_match:
            self._get_chat(int(chat_match.group(1)))
            return
        if self.path.startswith("/api/ollama/"):
            self._proxy("GET")
            return
        super().do_GET()

    def do_POST(self) -> None:
        if self.path == "/api/auth/register":
            self._auth_register()
            return
        if self.path == "/api/auth/login":
            self._auth_login()
            return
        if self.path == "/api/auth/logout":
            self._auth_logout()
            return
        if self.path == "/api/chats":
            self._create_chat()
            return
        if self.path.startswith("/api/ollama/"):
            self._proxy("POST")
            return
        self.send_error(404)

    def do_PUT(self) -> None:
        chat_match = re.match(r"^/api/chats/(\d+)$", self.path)
        if chat_match:
            self._update_chat(int(chat_match.group(1)))
            return
        self.send_error(404)

    def do_DELETE(self) -> None:
        if self.path == "/api/chats":
            self._delete_all_chats()
            return
        chat_match = re.match(r"^/api/chats/(\d+)$", self.path)
        if chat_match:
            self._delete_chat(int(chat_match.group(1)))
            return
        self.send_error(404)

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length", 0))
        if not length:
            return {}
        raw = self.rfile.read(length)
        try:
            return json.loads(raw.decode("utf-8"))
        except json.JSONDecodeError:
            return {}

    def _send_json(self, status: int, payload: dict | list) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _get_token(self) -> str:
        auth = self.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            return auth[7:].strip()
        return ""

    def _require_user(self) -> dict | None:
        user = db.get_user_by_token(self._get_token())
        if not user:
            self._send_json(401, {"error": "No autorizado. Inicia sesión de nuevo."})
            return None
        return user

    def _health(self) -> None:
        self._send_json(
            200,
            {"status": "ok", "service": "Yachiq AI", "ollama": OLLAMA_BASE},
        )

    def _auth_register(self) -> None:
        data = self._read_json()
        username = str(data.get("username", "")).strip()
        password = str(data.get("password", ""))

        if len(username) < 3:
            self._send_json(400, {"error": "El usuario debe tener al menos 3 caracteres."})
            return
        if len(password) < 6:
            self._send_json(400, {"error": "La contraseña debe tener al menos 6 caracteres."})
            return

        user = db.create_user(username, password)
        if not user:
            self._send_json(409, {"error": "Ese nombre de usuario ya existe."})
            return

        token = db.create_session(user["id"])
        self._send_json(201, {"token": token, "user": user})

    def _auth_login(self) -> None:
        data = self._read_json()
        username = str(data.get("username", "")).strip()
        password = str(data.get("password", ""))

        user = db.authenticate_user(username, password)
        if not user:
            self._send_json(401, {"error": "Usuario o contraseña incorrectos."})
            return

        token = db.create_session(user["id"])
        self._send_json(200, {"token": token, "user": user})

    def _auth_logout(self) -> None:
        token = self._get_token()
        if token:
            db.delete_session(token)
        self._send_json(200, {"ok": True})

    def _auth_me(self) -> None:
        user = db.get_user_by_token(self._get_token())
        if not user:
            self._send_json(401, {"error": "Sesión no válida."})
            return
        self._send_json(200, {"user": user})

    def _list_chats(self) -> None:
        user = self._require_user()
        if not user:
            return
        self._send_json(200, {"chats": db.list_chats(user["id"])})

    def _get_chat(self, chat_id: int) -> None:
        user = self._require_user()
        if not user:
            return
        chat = db.get_chat(user["id"], chat_id)
        if not chat:
            self._send_json(404, {"error": "Chat no encontrado."})
            return
        self._send_json(200, {"chat": chat})

    def _create_chat(self) -> None:
        user = self._require_user()
        if not user:
            return
        data = self._read_json()
        title = str(data.get("title", "Nueva conversación")).strip() or "Nueva conversación"
        messages = data.get("messages", [])
        if not isinstance(messages, list):
            messages = []
        chat = db.create_chat(user["id"], title, messages)
        self._send_json(201, {"chat": chat})

    def _update_chat(self, chat_id: int) -> None:
        user = self._require_user()
        if not user:
            return
        data = self._read_json()
        messages = data.get("messages", [])
        if not isinstance(messages, list):
            self._send_json(400, {"error": "Formato de mensajes inválido."})
            return
        title = data.get("title")
        chat = db.update_chat(user["id"], chat_id, title, messages)
        if not chat:
            self._send_json(404, {"error": "Chat no encontrado."})
            return
        self._send_json(200, {"chat": chat})

    def _delete_chat(self, chat_id: int) -> None:
        user = self._require_user()
        if not user:
            return
        if db.delete_chat(user["id"], chat_id):
            self._send_json(200, {"ok": True})
        else:
            self._send_json(404, {"error": "Chat no encontrado."})

    def _delete_all_chats(self) -> None:
        user = self._require_user()
        if not user:
            return
        db.delete_all_chats(user["id"])
        self._send_json(200, {"ok": True})

    def _proxy(self, method: str) -> None:
        ollama_path = self.path.replace("/api/ollama", "/api", 1)
        target = f"{OLLAMA_BASE}{ollama_path}"
        body = None

        if method == "POST":
            length = int(self.headers.get("Content-Length", 0))
            body = self.rfile.read(length) if length else None

        request = urllib.request.Request(
            target,
            data=body,
            method=method,
            headers={"Content-Type": self.headers.get("Content-Type", "application/json")},
        )

        try:
            with urllib.request.urlopen(request, timeout=300) as upstream:
                self.send_response(upstream.status)
                for key, value in upstream.headers.items():
                    if key.lower() not in {"transfer-encoding", "connection"}:
                        self.send_header(key, value)
                self.end_headers()

                while True:
                    chunk = upstream.read(4096)
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    self.wfile.flush()
        except urllib.error.HTTPError as error:
            self.send_response(error.code)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(error.read())
        except urllib.error.URLError:
            message = f'{{"error":"No se pudo conectar con Ollama en {OLLAMA_BASE}"}}'
            payload = message.encode("utf-8")
            self.send_response(502)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(payload)


class ThreadingHTTPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


def print_banner(lan_ips: list[str]) -> None:
    local_url = f"http://127.0.0.1:{PORT}"
    print("")
    print("=" * 52)
    print("  Yachiq AI - Servidor LAN")
    print("=" * 52)
    print(f"  Escuchando en: {HOST}:{PORT}")
    print(f"  Acceso local:  {local_url}")
    print("")
    print("  Acceso desde otros dispositivos en la red:")

    if lan_ips:
        for ip in lan_ips:
            print(f"    -> http://{ip}:{PORT}")
    else:
        print("    (No se detectó IP LAN; usa ipconfig para verificar)")

    print("")
    print(f"  Proxy Ollama:  /api/ollama -> {OLLAMA_BASE}/api")
    print(f"  Base de datos: {db.DB_PATH}")
    print("  Presiona Ctrl+C para detener.")
    print("=" * 52)
    print("")


def open_browser_delayed(url: str) -> None:
    threading.Timer(0.6, lambda: webbrowser.open(url)).start()


def main() -> None:
    lan_ips = get_lan_addresses()

    try:
        with ThreadingHTTPServer((HOST, PORT), YachiqHandler) as httpd:
            print_banner(lan_ips)
            if OPEN_BROWSER:
                open_browser_delayed(f"http://127.0.0.1:{PORT}")
            httpd.serve_forever()
    except OSError as error:
        winerror = getattr(error, "winerror", None)
        print(f"\nError al iniciar el servidor: {error}\n", file=sys.stderr)

        if winerror in {10013, 10048}:
            print("El puerto ya esta en uso o bloqueado.", file=sys.stderr)
            print(f"Puerto configurado: {PORT}", file=sys.stderr)
            print("", file=sys.stderr)
            print("Soluciones:", file=sys.stderr)
            print("  1. Ejecuta stop.bat y luego start.bat de nuevo.", file=sys.stderr)
            print("  2. Cierra otras ventanas de Yachiq AI que sigan abiertas.", file=sys.stderr)
            print(f"  3. Cambia PORT en config.env (ejemplo: PORT=8080).", file=sys.stderr)
            print("  4. Ejecuta open-firewall.bat como administrador.", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
