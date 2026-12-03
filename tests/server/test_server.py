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

from gymtracker import auth, backup, db  # noqa: E402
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
        self.assertEqual(self.call("/api/sync/pull", {"since": None}, token)[0], 200)
        status, body = self.call("/api/sync/push", {"changes": []}, token)
        self.assertEqual((status, body), (200, {"accepted": 0}))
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
