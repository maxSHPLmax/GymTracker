"""HTTP API (JSON).

    GET  /api/health                         -> {"ok": true, "schema": N}
    POST /api/signin   {username,password}   -> 200 {"token": ...} | 401 (same answer for any failure)
    POST /api/signout  (Bearer token)        -> 200 {"ok": true}
    POST /api/sync/push {changes: [{table, row}]}  (Bearer token, at most 200 changes)
                                             -> 200 {"accepted": n, "rejected": [{table, id, reason}]}
    POST /api/sync/pull {cursor, limit}      (Bearer token; cursor 0 at first)
                                             -> 200 {"changes": [{table, row}], "cursor": n, "more": bool}

Sync rules are in sync.py (U5). Every other GET is the web build when GT_WEB_DIR is set (U7, web.py).
"""
from __future__ import annotations

import json
import os
import shutil
import sqlite3
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Dict, Optional, Tuple

from . import auth, db, sync, web
from .config import Config

MAX_BODY = 1024 * 1024
WRONG_SIGN_IN = "Wrong username or password."


class App:
    """Holds the connection and handles requests; independent of the HTTP layer for tests."""

    def __init__(self, config: Config, conn: sqlite3.Connection):
        self.config = config
        self.conn = conn
        self.lock = threading.Lock()  # one connection, one request at a time

    def handle(self, method: str, path: str, headers: Dict[str, str], body: bytes) -> Tuple[int, Dict[str, Any]]:
        with self.lock:
            return self._route(method, path.split("?", 1)[0], headers, body)

    def _route(self, method, path, headers, body):
        if method == "GET" and path == "/api/health":
            return 200, {"ok": True, "schema": db.applied_versions(self.conn)[-1]}
        if method != "POST":
            return 404, {"error": "Not found."}
        try:
            data = json.loads(body or b"{}")
            if not isinstance(data, dict):
                raise ValueError
        except ValueError:
            return 400, {"error": "The body must be a JSON object."}

        if path == "/api/signin":
            token = auth.sign_in(self.conn, str(data.get("username") or ""), str(data.get("password") or ""),
                                 self.config.session_days)
            return (200, {"token": token}) if token else (401, {"error": WRONG_SIGN_IN})

        if path not in ("/api/signout", "/api/sync/pull", "/api/sync/push"):
            return 404, {"error": "Not found."}
        token = _bearer(headers)
        user_id = auth.user_for_token(self.conn, token or "")
        if not user_id:
            return 401, {"error": "Sign in first."}
        if path == "/api/signout":
            auth.sign_out(self.conn, token or "")
            return 200, {"ok": True}
        try:
            if path == "/api/sync/pull":
                return 200, sync.pull(self.conn, user_id, data.get("cursor", 0), data.get("limit"))
            return 200, sync.push(self.conn, user_id, data.get("changes", []))
        except sync.SyncError as e:
            return 400, {"error": str(e)}


def _bearer(headers: Dict[str, str]) -> Optional[str]:
    value = headers.get("authorization", "")
    return value[7:].strip() if value.lower().startswith("bearer ") else None


def make_handler(app: App):
    class Handler(BaseHTTPRequestHandler):
        server_version = "GymTracker"
        sys_version = ""

        def _cors(self) -> None:
            origin = self.headers.get("Origin")
            if origin and origin in app.config.allowed_origins:
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Vary", "Origin")
                self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
                self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")

        def _send(self, status: int, payload: Dict[str, Any]) -> None:
            out = json.dumps(payload).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(out)))
            self.send_header("Cache-Control", "no-store")
            self._cors()
            self.end_headers()
            self.wfile.write(out)

        def _dispatch(self, method: str) -> None:
            length = int(self.headers.get("Content-Length") or 0)
            if length > MAX_BODY:
                self._send(413, {"error": "Request too large."})
                return
            body = self.rfile.read(length) if length else b""
            headers = {k.lower(): v for k, v in self.headers.items()}
            status, payload = app.handle(method, self.path, headers, body)
            self._send(status, payload)

        def _static(self, head: bool) -> bool:
            """Serves the web build for a non-API path; False when web is off or the path is API."""
            path = self.path.split("?", 1)[0]
            if web.is_api(path) or not app.config.web_dir:
                return False
            status, file = web.resolve(app.config.web_dir, path)
            if file is None:
                out = b"Not found."
                self.send_response(404)
                for k, v in web.SECURITY_HEADERS.items():
                    self.send_header(k, v)
                self.send_header("Content-Type", "text/plain; charset=utf-8")
                self.send_header("Content-Length", str(len(out)))
                self.send_header("Cache-Control", web.NO_CACHE)
                self.end_headers()
                if not head:
                    self.wfile.write(out)
                return True
            try:
                with open(file, "rb") as f:
                    size = os.fstat(f.fileno()).st_size
                    self.send_response(status)
                    for k, v in web.headers_for(path, file, size).items():
                        self.send_header(k, v)
                    self.end_headers()
                    if not head:
                        shutil.copyfileobj(f, self.wfile)
            except OSError:
                self.send_error(500)
            return True

        def do_GET(self) -> None:  # noqa: N802
            if not self._static(head=False):
                self._dispatch("GET")

        def do_HEAD(self) -> None:  # noqa: N802
            if not self._static(head=True):
                self.send_response(404)
                self.send_header("Content-Length", "0")
                self.end_headers()

        def do_POST(self) -> None:  # noqa: N802
            self._dispatch("POST")

        def do_OPTIONS(self) -> None:  # noqa: N802
            self.send_response(204)
            self._cors()
            self.end_headers()

        def log_message(self, fmt: str, *args: Any) -> None:
            # Method, path and status only: never bodies or headers (tokens, passwords).
            pass

        def log_request(self, code: Any = "-", size: Any = "-") -> None:
            self.server_log("%s %s %s" % (self.command, self.path.split("?", 1)[0], code))

        def server_log(self, line: str) -> None:
            print(line, flush=True)

    return Handler


def make_server(config: Config, conn: sqlite3.Connection, port: int) -> ThreadingHTTPServer:
    return ThreadingHTTPServer((config.host, port), make_handler(App(config, conn)))
