"""U5 sync: push and pull of synced rows, last writer wins per row, one user's rows only.

Rules (brief U5):
- Only the app's synced tables are accepted. A row needs "id", "created_at" and "updated_at";
  every other field is kept as sent. The server never edits row contents.
- An incoming row replaces the stored one only if its updated_at is newer (equal keeps the stored
  row). A soft delete is a row with deleted_at and wins or loses by the same rule.
- Settings rows are matched by their key, not their id, because each device creates its own row.
- Every accepted write gets the user's next sequence number; pull returns rows after a cursor.
"""
from __future__ import annotations

import json
import sqlite3
from typing import Any, Dict, List, Tuple

from .db import transaction

TABLES = (
    "exercise",
    "workout",
    "workout_exercise",
    "set",
    "settings",
    "plan_day",
    "plan_exercise",
    "plan_set",
)
MAX_PUSH = 200
MAX_PULL = 500
DEFAULT_PULL = 200


class SyncError(ValueError):
    """A request that is wrong as a whole (400)."""


def _row_key(table: str, row: Dict[str, Any]) -> str:
    if table == "settings":
        return "key:" + str(row.get("key"))
    return str(row["id"])


def _check(change: Any) -> Tuple[str, Dict[str, Any], str]:
    """Returns (table, row, reason); reason is empty when the change is valid."""
    if not isinstance(change, dict):
        return "", {}, "not an object"
    table, row = change.get("table"), change.get("row")
    if table not in TABLES:
        return str(table), row if isinstance(row, dict) else {}, "unknown table"
    if not isinstance(row, dict):
        return table, {}, "row must be an object"
    for field in ("id", "created_at", "updated_at"):
        if not isinstance(row.get(field), str) or not row[field]:
            return table, row, "missing %s" % field
    if row.get("deleted_at") is not None and not isinstance(row["deleted_at"], str):
        return table, row, "deleted_at must be text or null"
    if table == "settings" and (not isinstance(row.get("key"), str) or not row["key"]):
        return table, row, "missing key"
    return table, row, ""


def push(conn: sqlite3.Connection, user_id: str, changes: Any) -> Dict[str, Any]:
    if not isinstance(changes, list):
        raise SyncError("changes must be a list.")
    if len(changes) > MAX_PUSH:
        raise SyncError("At most %d changes per push." % MAX_PUSH)
    accepted = 0
    rejected: List[Dict[str, Any]] = []
    with transaction(conn):
        seq = conn.execute("SELECT COALESCE(MAX(seq), 0) FROM sync_row WHERE user_id = ?", (user_id,)).fetchone()[0]
        for change in changes:
            table, row, reason = _check(change)
            if reason:
                rejected.append({"table": table, "id": row.get("id") if isinstance(row, dict) else None, "reason": reason})
                continue
            key = _row_key(table, row)
            stored = conn.execute(
                "SELECT updated_at FROM sync_row WHERE user_id = ? AND tbl = ? AND row_id = ?",
                (user_id, table, key),
            ).fetchone()
            if stored and not row["updated_at"] > stored["updated_at"]:
                continue  # the stored row is as new or newer: keep it
            seq += 1
            conn.execute(
                "INSERT INTO sync_row (user_id, tbl, row_id, data, updated_at, deleted_at, seq)"
                " VALUES (?, ?, ?, ?, ?, ?, ?)"
                " ON CONFLICT (user_id, tbl, row_id) DO UPDATE SET"
                " data = excluded.data, updated_at = excluded.updated_at,"
                " deleted_at = excluded.deleted_at, seq = excluded.seq",
                (user_id, table, key, json.dumps(row, separators=(",", ":")), row["updated_at"], row.get("deleted_at"), seq),
            )
            accepted += 1
    return {"accepted": accepted, "rejected": rejected}


def pull(conn: sqlite3.Connection, user_id: str, cursor: Any, limit: Any = None) -> Dict[str, Any]:
    if cursor is None:
        cursor = 0
    if isinstance(cursor, bool) or not isinstance(cursor, int) or cursor < 0:
        raise SyncError("cursor must be a whole number, 0 at first.")
    if limit is None:
        limit = DEFAULT_PULL
    if isinstance(limit, bool) or not isinstance(limit, int) or limit < 1:
        raise SyncError("limit must be a positive whole number.")
    limit = min(limit, MAX_PULL)
    rows = conn.execute(
        "SELECT tbl, data, seq FROM sync_row WHERE user_id = ? AND seq > ? ORDER BY seq LIMIT ?",
        (user_id, cursor, limit + 1),
    ).fetchall()
    more = len(rows) > limit
    rows = rows[:limit]
    return {
        "changes": [{"table": r["tbl"], "row": json.loads(r["data"])} for r in rows],
        "cursor": rows[-1]["seq"] if rows else cursor,
        "more": more,
    }
