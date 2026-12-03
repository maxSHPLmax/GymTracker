"""HTTP API: health, sign-in, and the (still empty) sync endpoints."""
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from . import __version__, auth
from .config import Config
from .db import connect, migrate

SYNC_TABLES = ("exercise", "workout", "workout_exercise", "workout_set")
MAX_BODY = 1024 * 1024
FAIL_WINDOW_S, FAIL_LIMIT = 60, 10


class _Throttle:
    """Sign-in attempts per client address: after FAIL_LIMIT failures in a minute, refuse for the rest of it."""

    def __init__(self):
        self._fails: dict[str, list[float]] = {}
        self._lock = threading.Lock()

    def blocked(self, who: str) -> bool:
        with self._lock:
            now = time.monotonic()
            recent = [t for t in self._fails.get(who, []) if now - t < FAIL_WINDOW_S]
            self._fails[who] = recent
            return len(recent) >= FAIL_LIMIT

    def fail(self, who: str):
        with self._lock:
            self._fails.setdefault(who, []).append(time.monotonic())

    def reset(self, who: str):
        with self._lock:
            self._fails.pop(who, None)


def make_server(config: Config) -> ThreadingHTTPServer:
    conn = connect(config.db_path)
    migrate(conn)
    db_lock = threading.Lock()
    throttle = _Throttle()

    class Handler(BaseHTTPRequestHandler):
        server_version = f"GymTracker/{__version__}"

        def log_message(self, fmt, *args):  # no tokens or bodies in logs
            print(f"{self.address_string()} {self.command} {self.path.split('?')[0]} {args[1] if len(args) > 1 else ''}", flush=True)

        # --- helpers ---
        def _send(self, status: int, body: dict):
            data = json.dumps(body).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            if config.cors_origin:
                self.send_header("Access-Control-Allow-Origin", config.cors_origin)
                self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
                self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.end_headers()
            self.wfile.write(data)

        def _json(self):
            try:
                length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                length = -1
            if length < 0 or length > MAX_BODY:
                self._send(413, {"error": "Body too large or length missing"})
                return None
            try:
                body = json.loads(self.rfile.read(length) or b"{}")
            except (ValueError, UnicodeDecodeError):
                self._send(400, {"error": "Body is not valid JSON"})
                return None
            if not isinstance(body, dict):
                self._send(400, {"error": "Body must be a JSON object"})
                return None
            return body

        def _user(self):
            header = self.headers.get("Authorization", "")
            token = header[7:] if header.startswith("Bearer ") else ""
            with db_lock:
                user_id = auth.user_for_token(conn, token)
            if user_id is None:
                self._send(401, {"error": "Authentication required"})
            return user_id

        # --- routes ---
        def do_OPTIONS(self):
            self._send(204, {}) if config.cors_origin else self._send(404, {"error": "Not found"})

        def do_GET(self):
            if self.path == "/api/health":
                self._send(200, {"status": "ok", "version": __version__})
            else:
                self._send(404, {"error": "Not found"})

        def do_POST(self):
            path = self.path.split("?")[0]
            if path == "/api/signin":
                return self._signin()
            if path in ("/api/sync/pull", "/api/sync/push"):
                if self._user() is None:
                    return
                body = self._json()
                if body is None:
                    return
                if path.endswith("pull"):
                    # Sync arrives in U5: nothing is stored yet, so there is nothing to return.
                    return self._send(200, {"changes": {t: [] for t in SYNC_TABLES}, "server_time": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())})
                changes = body.get("changes", {})
                if not isinstance(changes, dict) or any(k not in SYNC_TABLES or not isinstance(v, list) for k, v in changes.items()):
                    return self._send(400, {"error": "changes must map known tables to lists"})
                return self._send(200, {"accepted": 0, "note": "Sync storage arrives in U5"})
            self._send(404, {"error": "Not found"})

        def _signin(self):
            who = self.client_address[0]
            if throttle.blocked(who):
                return self._send(429, {"error": "Too many attempts. Try again in a minute."})
            body = self._json()
            if body is None:
                return
            username, password = body.get("username"), body.get("password")
            if not isinstance(username, str) or not isinstance(password, str):
                return self._send(400, {"error": "username and password are required"})
            with db_lock:
                result = auth.sign_in(conn, username, password, config.token_days)
            if result is None:
                throttle.fail(who)
                return self._send(401, {"error": "Invalid username or password"})
            throttle.reset(who)
            token, expires = result
            self._send(200, {"token": token, "expires_at": expires})

    server = ThreadingHTTPServer((config.host, config.port), Handler)
    server.db_conn = conn  # type: ignore[attr-defined]
    server.db_lock = db_lock  # type: ignore[attr-defined]
    return server
