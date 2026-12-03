import json
import os
import sqlite3
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "server"))

from gymtracker_server import auth, db  # noqa: E402
from gymtracker_server.config import Config  # noqa: E402
from gymtracker_server.http import make_server  # noqa: E402


class ServerCase(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.path = os.path.join(self.tmp.name, "test.db")
        cfg = Config(db_path=self.path, host="127.0.0.1", port=0, cors_origin="", token_days=30)
        self.server = make_server(cfg)
        self.base = f"http://127.0.0.1:{self.server.server_address[1]}"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        auth.create_user(self.server.db_conn, "owner", "correct horse battery")

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.server.db_conn.close()
        self.tmp.cleanup()

    def call(self, method, path, body=None, token=None):
        data = json.dumps(body).encode() if body is not None else (b"{}" if method == "POST" else None)
        req = urllib.request.Request(self.base + path, data=data, method=method)
        req.add_header("Content-Type", "application/json")
        if token:
            req.add_header("Authorization", f"Bearer {token}")
        try:
            with urllib.request.urlopen(req) as r:
                return r.status, json.loads(r.read() or b"{}")
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read() or b"{}")

    def token(self):
        status, body = self.call("POST", "/api/signin", {"username": "owner", "password": "correct horse battery"})
        self.assertEqual(status, 200)
        return body["token"]


class AuthTests(ServerCase):
    def test_health(self):
        self.assertEqual(self.call("GET", "/api/health")[1]["status"], "ok")

    def test_signin_ok_returns_token(self):
        status, body = self.call("POST", "/api/signin", {"username": "owner", "password": "correct horse battery"})
        self.assertEqual(status, 200)
        self.assertGreater(len(body["token"]), 30)

    def test_wrong_password_and_unknown_user_look_the_same(self):
        a = self.call("POST", "/api/signin", {"username": "owner", "password": "wrong password!"})
        b = self.call("POST", "/api/signin", {"username": "nobody", "password": "wrong password!"})
        self.assertEqual(a, b)
        self.assertEqual(a[0], 401)

    def test_passwords_are_stored_only_as_scrypt_hashes(self):
        conn = sqlite3.connect(self.path)
        stored = conn.execute("SELECT password_hash FROM users").fetchone()[0]
        conn.close()
        self.assertTrue(stored.startswith("scrypt$"))
        self.assertNotIn("correct horse", stored)

    def test_tokens_are_stored_only_as_hashes(self):
        token = self.token()
        conn = sqlite3.connect(self.path)
        stored = [r[0] for r in conn.execute("SELECT token_hash FROM sessions")]
        conn.close()
        self.assertNotIn(token, stored)

    def test_throttle_after_repeated_failures(self):
        for _ in range(10):
            self.assertEqual(self.call("POST", "/api/signin", {"username": "owner", "password": "bad password!"})[0], 401)
        self.assertEqual(self.call("POST", "/api/signin", {"username": "owner", "password": "correct horse battery"})[0], 429)

    def test_bad_signin_body(self):
        self.assertEqual(self.call("POST", "/api/signin", {"username": 1})[0], 400)

    def test_short_password_is_refused(self):
        with self.assertRaises(ValueError):
            auth.create_user(self.server.db_conn, "x", "short")


class SyncTests(ServerCase):
    def test_sync_needs_a_token(self):
        for path in ("/api/sync/pull", "/api/sync/push"):
            self.assertEqual(self.call("POST", path)[0], 401)
            self.assertEqual(self.call("POST", path, token="not-a-token")[0], 401)

    def test_pull_is_empty(self):
        status, body = self.call("POST", "/api/sync/pull", {}, self.token())
        self.assertEqual(status, 200)
        self.assertEqual(set(body["changes"]), {"exercise", "workout", "workout_exercise", "workout_set"})
        self.assertTrue(all(v == [] for v in body["changes"].values()))

    def test_push_validates_shape_and_stores_nothing(self):
        token = self.token()
        self.assertEqual(self.call("POST", "/api/sync/push", {"changes": {"users": []}}, token)[0], 400)
        status, body = self.call("POST", "/api/sync/push", {"changes": {"exercise": []}}, token)
        self.assertEqual((status, body["accepted"]), (200, 0))

    def test_expired_token_is_refused(self):
        token = self.token()
        self.server.db_conn.execute("UPDATE sessions SET expires_at = '2000-01-01T00:00:00.000Z'")
        self.assertEqual(self.call("POST", "/api/sync/pull", {}, token)[0], 401)

    def test_unknown_route(self):
        self.assertEqual(self.call("GET", "/api/nothing")[0], 404)


class MigrationTests(unittest.TestCase):
    def test_empty_database_gets_latest_schema(self):
        conn = sqlite3.connect(":memory:")
        self.assertEqual(db.migrate(conn), db.LATEST)
        self.assertEqual(db.migrate(conn), db.LATEST)  # idempotent

    def test_newer_database_is_refused(self):
        conn = sqlite3.connect(":memory:")
        conn.execute(f"PRAGMA user_version = {db.LATEST + 1}")
        with self.assertRaises(RuntimeError):
            db.migrate(conn)

    def test_failed_migration_rolls_back(self):
        conn = sqlite3.connect(":memory:", isolation_level=None)
        conn.execute("CREATE TABLE users (id INTEGER)")  # clashes with migration 1
        with self.assertRaises(sqlite3.OperationalError):
            db.migrate(conn)
        self.assertEqual(db.schema_version(conn), 0)


if __name__ == "__main__":
    unittest.main()


class BackupTests(unittest.TestCase):
    def test_backup_then_restore_on_a_fresh_machine_gives_an_identical_database(self):
        from gymtracker_server.backup import backup, restore

        with tempfile.TemporaryDirectory() as d:
            live = os.path.join(d, "live.db")
            conn = db.connect(live)
            db.migrate(conn)
            auth.create_user(conn, "owner", "correct horse battery")
            token, _ = auth.sign_in(conn, "owner", "correct horse battery")
            before = "\n".join(conn.iterdump())
            bak = os.path.join(d, "backups", "b.db")
            backup(live, bak)  # while the connection is still open: an online backup
            conn.close()

            fresh = os.path.join(d, "other-machine", "gymtracker.db")
            restore(bak, fresh)
            c2 = db.connect(fresh)
            self.assertEqual("\n".join(c2.iterdump()), before)
            self.assertIsNotNone(auth.user_for_token(c2, token))  # sessions survive too
            c2.close()

    def test_restore_refuses_a_corrupt_file(self):
        from gymtracker_server.backup import restore

        with tempfile.TemporaryDirectory() as d:
            bad = os.path.join(d, "bad.db")
            with open(bad, "wb") as f:
                f.write(b"this is not a database" * 100)
            with self.assertRaises(Exception):
                restore(bad, os.path.join(d, "target.db"))
            self.assertFalse(os.path.exists(os.path.join(d, "target.db")))
