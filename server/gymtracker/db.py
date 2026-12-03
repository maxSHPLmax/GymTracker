"""SQLite store with numbered migrations (migrations/NNNN_name.sql)."""
from __future__ import annotations

import re
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator, List, Tuple

MIGRATIONS_DIR = Path(__file__).resolve().parent / "migrations"
_NAME = re.compile(r"^(\d{4})_([a-z0-9_]+)\.sql$")


class MigrationError(Exception):
    pass


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def connect(path) -> sqlite3.Connection:
    """Autocommit connection; use transaction() for writes."""
    conn = sqlite3.connect(str(path), isolation_level=None, timeout=5.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA busy_timeout = 5000")
    if str(path) != ":memory:":
        conn.execute("PRAGMA journal_mode = WAL")
        conn.execute("PRAGMA synchronous = FULL")
    return conn


@contextmanager
def transaction(conn: sqlite3.Connection) -> Iterator[sqlite3.Connection]:
    conn.execute("BEGIN IMMEDIATE")
    try:
        yield conn
    except BaseException:
        conn.execute("ROLLBACK")
        raise
    conn.execute("COMMIT")


def available_migrations(directory: Path = MIGRATIONS_DIR) -> List[Tuple[int, str, Path]]:
    found = []
    for p in sorted(directory.glob("*.sql")):
        m = _NAME.match(p.name)
        if not m:
            raise MigrationError("Bad migration file name: %s" % p.name)
        found.append((int(m.group(1)), m.group(2), p))
    if [v for v, _, _ in found] != list(range(1, len(found) + 1)):
        raise MigrationError("Migrations must be numbered 0001, 0002, ... without gaps")
    return found


def applied_versions(conn: sqlite3.Connection) -> List[int]:
    conn.execute(
        "CREATE TABLE IF NOT EXISTS schema_migrations ("
        " version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)"
    )
    return [r[0] for r in conn.execute("SELECT version FROM schema_migrations ORDER BY version")]


def migrate(conn: sqlite3.Connection, directory: Path = MIGRATIONS_DIR, target: int = 0) -> int:
    """Apply pending migrations (up to target, 0 = all). Returns the schema version."""
    migrations = available_migrations(directory)
    done = applied_versions(conn)
    newest = migrations[-1][0] if migrations else 0
    if done and done[-1] > newest:
        raise MigrationError("The database is at schema %d, newer than this server (%d)." % (done[-1], newest))
    for version, name, path in migrations:
        if version in done or (target and version > target):
            continue
        sql = path.read_text(encoding="utf-8")
        with transaction(conn):
            for stmt in _statements(sql):
                conn.execute(stmt)
            conn.execute(
                "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)",
                (version, name, utc_now()),
            )
    done = applied_versions(conn)
    return done[-1] if done else 0


def _statements(sql: str) -> List[str]:
    out, start = [], 0
    for i, ch in enumerate(sql):
        if ch == ";" and sqlite3.complete_statement(sql[start:i + 1]):
            stmt = sql[start:i + 1].strip()
            if stmt:
                out.append(stmt)
            start = i + 1
    rest = "\n".join(l for l in sql[start:].splitlines() if l.strip() and not l.strip().startswith("--"))
    if rest.strip():
        raise MigrationError("Incomplete statement at the end of a migration")
    return out
