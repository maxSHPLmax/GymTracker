"""Server tests: migrations, accounts, the HTTP API, backup and restore. Standard library only.

Run from the repository root:  python -m unittest discover -s tests/server -t .
"""
from __future__ import annotations

import json
import shutil
import sqlite3
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "server"))

from gymtracker import auth, backup, db, sync  # noqa: E402
from gymtracker.config import Config, ConfigError, load_config  # noqa: E402
from gymtracker.server import WRONG_SIGN_IN, make_server  # noqa: E402

USER, PASSWORD = "test-user", "synthetic-password-1"


class TempDir(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="gt-test-"))

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def fresh(self, name="data"):
        config = Config(data_dir=self.tmp / name)
        config.ensure_dirs()
        conn = db.connect(config.db_path)
        db.migrate(conn)
        return config, conn


class MigrationTests(TempDir):
    def test_empty_database(self):
        conn = db.connect(self.tmp / "a.sqlite3")
        newest = db.available_migrations()[-1][0]
        self.assertEqual(db.migrate(conn), newest)
        tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        self.assertTrue({"schema_migrations", "app_user", "session"} <= tables)
        self.assertEqual(db.migrate(conn), newest)  # again: nothing to do

    def test_previous_versions(self):
        newest = db.available_migrations()[-1][0]
        for start in range(1, newest + 1):
            conn = db.connect(self.tmp / ("v%d.sqlite3" % start))
            self.assertEqual(db.migrate(conn, target=start), start)
            self.assertEqual(db.migrate(conn), newest)

    def test_previous_version_keeps_rows(self):
        mig = self.tmp / "mig"
        mig.mkdir()
        for _, _, p in db.available_migrations():
            shutil.copy(p, mig / p.name)
        newest = db.available_migrations()[-1][0]
        conn = db.connect(self.tmp / "b.sqlite3")
        db.migrate(conn, directory=mig)
        auth.create_first_user(conn, USER, PASSWORD)
        (mig / ("%04d_test_extra.sql" % (newest + 1))).write_text("ALTER TABLE app_user ADD COLUMN note TEXT;\n")
        self.assertEqual(db.migrate(conn, directory=mig), newest + 1)
        self.assertEqual(conn.execute("SELECT username, note FROM app_user").fetchone()[:], (USER, None))

    def test_refuse_newer_database(self):
        conn = db.connect(self.tmp / "c.sqlite3")
        db.migrate(conn)
        conn.execute("INSERT INTO schema_migrations VALUES (999, 'future', 'x')")
        with self.assertRaises(db.MigrationError):
            db.migrate(conn)


class ConfigTests(unittest.TestCase):
    def test_data_dir_inside_repo_refused(self):
        with self.assertRaises(ConfigError):
            load_config({"GT_DATA_DIR": str(ROOT / "data")})

    def test_port_must_be_a_number(self):
        with self.assertRaises(ConfigError):
            load_config({"GT_DATA_DIR": tempfile.gettempdir(), "GT_PORT": "abc"})

    def test_no_default_port(self):
        self.assertIsNone(load_config({"GT_DATA_DIR": tempfile.gettempdir()}).port)


class AuthTests(TempDir):
    def test_password_hash_is_scrypt_and_salted(self):
        a, b = auth.hash_password(PASSWORD), auth.hash_password(PASSWORD)
        self.assertTrue(a.startswith("scrypt$"))
        self.assertNotEqual(a, b)
        self.assertNotIn(PASSWORD, a)
        self.assertTrue(auth.verify_password(PASSWORD, a))
        self.assertFalse(auth.verify_password("wrong", a))
        self.assertFalse(auth.verify_password(PASSWORD, "garbage"))

    def test_only_one_user(self):
        _, conn = self.fresh()
        auth.create_first_user(conn, USER, PASSWORD)
        with self.assertRaises(auth.AuthError):
            auth.create_first_user(conn, "second", PASSWORD)
        self.assertEqual(auth.user_count(conn), 1)

    def test_short_password_refused(self):
        _, conn = self.fresh()
        with self.assertRaises(auth.AuthError):
            auth.create_first_user(conn, USER, "short")

    def test_token_stored_only_as_hash(self):
        _, conn = self.fresh()
        auth.create_first_user(conn, USER, PASSWORD)
        token = auth.sign_in(conn, USER, PASSWORD, 30)
        self.assertTrue(token)
        stored = [r[0] for r in conn.execute("SELECT token_hash FROM session")]
        self.assertNotIn(token, stored)
        self.assertIsNotNone(auth.user_for_token(conn, token))
        auth.sign_out(conn, token)
        self.assertIsNone(auth.user_for_token(conn, token))

    def test_expired_session_rejected(self):
        _, conn = self.fresh()
        auth.create_first_user(conn, USER, PASSWORD)
        token = auth.sign_in(conn, USER, PASSWORD, 30)
        conn.execute("UPDATE session SET expires_at = '2000-01-01T00:00:00.000Z'")
        self.assertIsNone(auth.user_for_token(conn, token))


class ApiTests(TempDir):
    def setUp(self):
        super().setUp()
        config, conn = self.fresh()
        auth.create_first_user(conn, USER, PASSWORD)
        self.httpd = make_server(config, conn, 0)
        self.base = "http://127.0.0.1:%d" % self.httpd.server_address[1]
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        super().tearDown()

    def call(self, path, body=None, token=None, method=None):
        data = None if body is None else json.dumps(body).encode()
        req = urllib.request.Request(self.base + path, data=data, method=method or ("POST" if data else "GET"))
        req.add_header("Content-Type", "application/json")
        if token:
            req.add_header("Authorization", "Bearer " + token)
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                return r.status, json.loads(r.read())
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read())

    def test_health(self):
        status, body = self.call("/api/health")
        self.assertEqual(status, 200)
        self.assertTrue(body["ok"])

    def test_sign_in_and_sync(self):
        status, body = self.call("/api/signin", {"username": USER, "password": PASSWORD})
        self.assertEqual(status, 200)
        token = body["token"]
        self.assertEqual(self.call("/api/sync/pull", {"cursor": 0}, token), (200, {"changes": [], "cursor": 0, "more": False}))
        status, body = self.call("/api/sync/push", {"changes": []}, token)
        self.assertEqual((status, body), (200, {"accepted": 0, "rejected": []}))
        self.assertEqual(self.call("/api/signout", {}, token)[0], 200)
        self.assertEqual(self.call("/api/sync/pull", {}, token)[0], 401)

    def test_wrong_password_and_unknown_user_look_the_same(self):
        wrong_pw = self.call("/api/signin", {"username": USER, "password": "not-the-password"})
        no_user = self.call("/api/signin", {"username": "nobody", "password": "not-the-password"})
        self.assertEqual(wrong_pw, (401, {"error": WRONG_SIGN_IN}))
        self.assertEqual(no_user, wrong_pw)

    def test_unknown_user_takes_about_as_long(self):
        def timed(username):
            t = time.perf_counter()
            self.call("/api/signin", {"username": username, "password": "not-the-password"})
            return time.perf_counter() - t

        wrong = min(timed(USER) for _ in range(3))
        unknown = min(timed("nobody") for _ in range(3))
        self.assertGreater(unknown, wrong * 0.5)  # both pay for one scrypt check

    def test_sync_needs_a_token(self):
        for path in ("/api/sync/pull", "/api/sync/push", "/api/signout"):
            self.assertEqual(self.call(path, {})[0], 401)
            self.assertEqual(self.call(path, {}, token="made-up-token")[0], 401)

    def test_bad_requests(self):
        self.assertEqual(self.call("/api/nothing")[0], 404)
        self.assertEqual(self.call("/api/nothing", {})[0], 404)
        req = urllib.request.Request(self.base + "/api/signin", data=b"[1,2", method="POST")
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            urllib.request.urlopen(req, timeout=10)
        self.assertEqual(ctx.exception.code, 400)


def row(id_, updated, **fields):
    out = {"id": id_, "created_at": "2026-12-01T10:00:00.000Z", "updated_at": updated, "deleted_at": None}
    out.update(fields)
    return out


class SyncTests(TempDir):
    """Push and pull rules on the database (brief U5, rules 1 to 3)."""

    def setUp(self):
        super().setUp()
        _, self.conn = self.fresh()
        self.user = auth.create_first_user(self.conn, USER, PASSWORD)

    def all_rows(self, user=None, cursor=0):
        return sync.pull(self.conn, user or self.user, cursor, 500)

    def test_round_trip_keeps_unknown_fields_and_cursor_moves(self):
        w = row("w1", "2026-12-01T10:00:00.000Z", started_at="2026-12-01T09:00:00.000Z", future_field=[1, 2])
        self.assertEqual(sync.push(self.conn, self.user, [{"table": "workout", "row": w}]), {"accepted": 1, "rejected": []})
        page = self.all_rows()
        self.assertEqual(page["changes"], [{"table": "workout", "row": w}])
        self.assertFalse(page["more"])
        self.assertEqual(self.all_rows(cursor=page["cursor"])["changes"], [])

    def test_last_writer_wins_per_row(self):
        old, new = "2026-12-01T10:00:00.000Z", "2026-12-01T11:00:00.000Z"
        sync.push(self.conn, self.user, [{"table": "workout", "row": row("w1", new, name="Newer")}])
        result = sync.push(self.conn, self.user, [
            {"table": "workout", "row": row("w1", old, name="Older")},
            {"table": "workout", "row": row("w1", new, name="Same time")},
        ])
        self.assertEqual(result["accepted"], 0)
        self.assertEqual(self.all_rows()["changes"][0]["row"]["name"], "Newer")

    def test_soft_delete_wins_or_loses_by_time(self):
        sync.push(self.conn, self.user, [{"table": "set", "row": row("s1", "2026-12-01T10:00:00.000Z", reps=8)}])
        deleted = row("s1", "2026-12-01T11:00:00.000Z", reps=8, deleted_at="2026-12-01T11:00:00.000Z")
        sync.push(self.conn, self.user, [{"table": "set", "row": deleted}])
        self.assertEqual(self.all_rows()["changes"][0]["row"]["deleted_at"], "2026-12-01T11:00:00.000Z")
        # A later edit on another device brings the row back.
        sync.push(self.conn, self.user, [{"table": "set", "row": row("s1", "2026-12-01T12:00:00.000Z", reps=9)}])
        back = self.all_rows()["changes"][0]["row"]
        self.assertIsNone(back["deleted_at"])
        self.assertEqual(back["reps"], 9)

    def test_settings_match_by_key(self):
        sync.push(self.conn, self.user, [{"table": "settings", "row": row("a", "2026-12-01T10:00:00.000Z", key="rest_sound", value="0")}])
        sync.push(self.conn, self.user, [{"table": "settings", "row": row("b", "2026-12-01T11:00:00.000Z", key="rest_sound", value="1")}])
        changes = self.all_rows()["changes"]
        self.assertEqual(len(changes), 1)
        self.assertEqual(changes[0]["row"]["value"], "1")

    def test_users_never_see_each_others_rows(self):
        other = "other-user-id"
        self.conn.execute("INSERT INTO app_user (id, username, password_hash, created_at) VALUES (?, 'second', 'x', 'now')", (other,))
        sync.push(self.conn, self.user, [{"table": "workout", "row": row("w1", "2026-12-01T10:00:00.000Z", name="Mine")}])
        sync.push(self.conn, other, [{"table": "workout", "row": row("w1", "2026-12-01T09:00:00.000Z", name="Theirs")}])
        self.assertEqual(self.all_rows()["changes"][0]["row"]["name"], "Mine")
        self.assertEqual(self.all_rows(other)["changes"][0]["row"]["name"], "Theirs")

    def test_validation_and_limits(self):
        result = sync.push(self.conn, self.user, [
            {"table": "app_user", "row": row("x", "2026-12-01T10:00:00.000Z")},
            {"table": "workout", "row": {"id": "w2"}},
            {"table": "settings", "row": row("s", "2026-12-01T10:00:00.000Z")},
            "nonsense",
        ])
        self.assertEqual(result["accepted"], 0)
        self.assertEqual([r["reason"] for r in result["rejected"]],
                         ["unknown table", "missing created_at", "missing key", "not an object"])
        with self.assertRaises(sync.SyncError):
            sync.push(self.conn, self.user, [{"table": "set", "row": row(str(i), "t")} for i in range(201)])
        with self.assertRaises(sync.SyncError):
            sync.pull(self.conn, self.user, -1)
        with self.assertRaises(sync.SyncError):
            sync.pull(self.conn, self.user, "0")

    def test_pull_in_pages(self):
        changes = [{"table": "set", "row": row("s%03d" % i, "2026-12-01T10:00:00.000Z")} for i in range(150)]
        sync.push(self.conn, self.user, changes)
        first = sync.pull(self.conn, self.user, 0, 100)
        self.assertEqual((len(first["changes"]), first["more"]), (100, True))
        second = sync.pull(self.conn, self.user, first["cursor"], 100)
        self.assertEqual((len(second["changes"]), second["more"]), (50, False))


class ApiSyncTests(TempDir):
    def setUp(self):
        super().setUp()
        config, conn = self.fresh()
        auth.create_first_user(conn, USER, PASSWORD)
        self.httpd = make_server(config, conn, 0)
        self.base = "http://127.0.0.1:%d" % self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        super().tearDown()

    call = ApiTests.call

    def test_two_devices_meet_through_the_server(self):
        token_a = self.call("/api/signin", {"username": USER, "password": PASSWORD})[1]["token"]
        token_b = self.call("/api/signin", {"username": USER, "password": PASSWORD})[1]["token"]
        w = row("w1", "2026-12-01T10:00:00.000Z", started_at="2026-12-01T09:00:00.000Z")
        self.assertEqual(self.call("/api/sync/push", {"changes": [{"table": "workout", "row": w}]}, token_a),
                         (200, {"accepted": 1, "rejected": []}))
        status, body = self.call("/api/sync/pull", {"cursor": 0}, token_b)
        self.assertEqual(status, 200)
        self.assertEqual(body["changes"], [{"table": "workout", "row": w}])
        self.assertEqual(self.call("/api/sync/push", {"changes": "x"}, token_a)[0], 400)
        self.assertEqual(self.call("/api/sync/pull", {"cursor": "x"}, token_a)[0], 400)
        self.assertEqual(self.call("/api/sync/pull", {"cursor": 0}, "wrong")[0], 401)


class BackupTests(TempDir):
    def dump(self, path):
        conn = sqlite3.connect(str(path))
        try:
            return list(conn.iterdump())
        finally:
            conn.close()

    def test_backup_then_restore_on_a_fresh_machine_is_identical(self):
        config, conn = self.fresh("pi")
        auth.create_first_user(conn, USER, PASSWORD)
        auth.sign_in(conn, USER, PASSWORD, 30)
        drive = self.tmp / "drive"
        drive.mkdir()
        file = backup.backup_database(config.db_path, drive)
        self.assertTrue(file.name.startswith("gymtracker-"))

        fresh_db = self.tmp / "new-pi" / "gymtracker.sqlite3"  # nothing exists there yet
        self.assertIsNone(backup.restore_database(file, fresh_db))
        self.assertEqual(self.dump(fresh_db), self.dump(config.db_path))

    def test_restore_over_existing_needs_force_and_keeps_old(self):
        config, conn = self.fresh("pi")
        auth.create_first_user(conn, USER, PASSWORD)
        drive = self.tmp / "drive"
        drive.mkdir()
        file = backup.backup_database(config.db_path, drive)
        conn.close()
        with self.assertRaises(backup.BackupError):
            backup.restore_database(file, config.db_path)
        aside = backup.restore_database(file, config.db_path, force=True)
        self.assertTrue(aside and aside.exists())

    def test_missing_destination_fails(self):
        config, _ = self.fresh("pi")
        with self.assertRaises(backup.BackupError):
            backup.backup_database(config.db_path, self.tmp / "unplugged")

    def test_keep_limits_the_number_of_files(self):
        config, _ = self.fresh("pi")
        drive = self.tmp / "drive"
        drive.mkdir()
        for _ in range(4):
            backup.backup_database(config.db_path, drive, keep=2)
        self.assertEqual(len(backup.list_backups(drive)), 2)

    def test_foreign_file_refused(self):
        other = self.tmp / "other.sqlite3"
        c = sqlite3.connect(str(other))
        c.execute("CREATE TABLE x (y)")
        c.close()
        with self.assertRaises(backup.BackupError):
            backup.restore_database(other, self.tmp / "target.sqlite3")


if __name__ == "__main__":
    unittest.main()


class WebTests(TempDir):
    """U7: the web build from GT_WEB_DIR at the same address as the API."""

    def setUp(self):
        super().setUp()
        web_dir = self.tmp / "web"
        (web_dir / "_expo" / "static" / "js" / "web").mkdir(parents=True)
        (web_dir / "assets").mkdir()
        (web_dir / "index.html").write_text("<!doctype html><title>GymTracker</title>", encoding="utf-8")
        (web_dir / "_expo" / "static" / "js" / "web" / "entry-0123456789abcdef0123.js").write_text("console.log(1)", encoding="utf-8")
        (web_dir / "assets" / "wa-sqlite.0123456789abcdef0123.wasm").write_bytes(b"\x00asm\x01\x00\x00\x00")
        (web_dir / "favicon.ico").write_bytes(b"\x00\x00\x01\x00")
        (web_dir / ".hidden").write_text("no", encoding="utf-8")
        (self.tmp / "secret.txt").write_text("outside the web directory", encoding="utf-8")
        self.web_dir = web_dir
        self.start(web_dir)

    def start(self, web_dir):
        config = Config(data_dir=self.tmp / "data", web_dir=web_dir)
        config.ensure_dirs()
        conn = db.connect(config.db_path)
        db.migrate(conn)
        self.httpd = make_server(config, conn, 0)
        self.port = self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        super().tearDown()

    def get(self, path, method="GET"):
        """Raw request, so paths like /../ reach the server unchanged."""
        import http.client

        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        c.request(method, path)
        r = c.getresponse()
        body = r.read()
        headers = {k.lower(): v for k, v in r.getheaders()}
        c.close()
        return r.status, headers, body

    def test_index_and_app_routes(self):
        for path in ("/", "/exercises", "/workout?id=abc", "/history/2026"):
            status, headers, body = self.get(path)
            self.assertEqual(status, 200, path)
            self.assertIn(b"GymTracker", body)
            self.assertEqual(headers["content-type"], "text/html; charset=utf-8")
            self.assertEqual(headers["cache-control"], "no-cache")

    def test_headers_on_every_web_answer(self):
        for path in ("/", "/favicon.ico", "/missing.js"):
            _, headers, _ = self.get(path)
            self.assertEqual(headers["cross-origin-embedder-policy"], "credentialless", path)
            self.assertEqual(headers["cross-origin-opener-policy"], "same-origin", path)
            self.assertEqual(headers["x-content-type-options"], "nosniff", path)
            self.assertEqual(headers["referrer-policy"], "no-referrer", path)

    def test_content_types_and_caching(self):
        status, headers, _ = self.get("/_expo/static/js/web/entry-0123456789abcdef0123.js")
        self.assertEqual((status, headers["content-type"]), (200, "text/javascript; charset=utf-8"))
        self.assertEqual(headers["cache-control"], "public, max-age=31536000, immutable")
        status, headers, body = self.get("/assets/wa-sqlite.0123456789abcdef0123.wasm")
        self.assertEqual((status, headers["content-type"], body[:4]), (200, "application/wasm", b"\x00asm"))
        status, headers, _ = self.get("/favicon.ico")
        self.assertEqual((status, headers["content-type"], headers["cache-control"]), (200, "image/x-icon", "no-cache"))

    def test_missing_file_with_extension_is_404(self):
        self.assertEqual(self.get("/_expo/static/js/web/gone.js")[0], 404)
        self.assertEqual(self.get("/logo.png")[0], 404)

    def test_never_leaves_the_web_directory(self):
        for path in (
            "/../secret.txt",
            "/%2e%2e/secret.txt",
            "/%2E%2E%2Fsecret.txt",
            "/assets/..%2f..%2fsecret.txt",
            "/..%5csecret.txt",
            "/%252e%252e/secret.txt",
            "/assets/%00.wasm",
            "/.hidden",
            "/%2ehidden",
            "/%ff%fe.js",
        ):
            status, _, body = self.get(path)
            self.assertEqual(status, 404, path)
            self.assertNotIn(b"outside the web directory", body, path)

    def test_no_directory_listing(self):
        status, headers, body = self.get("/assets/")
        self.assertEqual(status, 200)
        self.assertIn(b"<title>GymTracker</title>", body)  # the app, not a listing
        self.assertNotIn(b"wa-sqlite", body)

    def test_head_has_headers_and_no_body(self):
        status, headers, body = self.get("/", method="HEAD")
        self.assertEqual((status, body), (200, b""))
        self.assertEqual(headers["cross-origin-opener-policy"], "same-origin")

    def test_api_unchanged(self):
        status, headers, body = self.get("/api/health")
        self.assertEqual(status, 200)
        self.assertTrue(json.loads(body)["ok"])
        self.assertEqual(headers["content-type"], "application/json; charset=utf-8")
        status, _, body = self.get("/api/nothing")
        self.assertEqual((status, json.loads(body)), (404, {"error": "Not found."}))

    def test_web_off_without_a_directory(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        self.start(None)
        status, _, body = self.get("/")
        self.assertEqual((status, json.loads(body)), (404, {"error": "Not found."}))
        self.assertEqual(self.get("/api/health")[0], 200)

    def test_config_reads_gt_web_dir(self):
        env = {"GT_DATA_DIR": str(self.tmp / "d"), "GT_WEB_DIR": str(self.web_dir)}
        self.assertEqual(load_config(env).web_dir, self.web_dir.resolve())
        env["GT_WEB_DIR"] = ""
        self.assertIsNone(load_config(env).web_dir)
