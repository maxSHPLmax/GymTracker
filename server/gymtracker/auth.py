"""Accounts: scrypt password hashes, one user in V1, session tokens."""
from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
import sqlite3
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from .db import transaction, utc_now

# scrypt cost: n=2**14, r=8, p=1 needs 16 MiB per check, fine on a Raspberry Pi.
SCRYPT_N, SCRYPT_R, SCRYPT_P, KEY_LEN = 2 ** 14, 8, 1, 32
MIN_PASSWORD = 10


class AuthError(Exception):
    pass


def _b64(b: bytes) -> str:
    return base64.b64encode(b).decode("ascii")


def hash_password(password: str, salt: Optional[bytes] = None) -> str:
    salt = salt or secrets.token_bytes(16)
    key = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=SCRYPT_N, r=SCRYPT_R, p=SCRYPT_P, dklen=KEY_LEN)
    return "scrypt$%d$%d$%d$%s$%s" % (SCRYPT_N, SCRYPT_R, SCRYPT_P, _b64(salt), _b64(key))


def verify_password(password: str, stored: str) -> bool:
    try:
        kind, n, r, p, salt, key = stored.split("$")
        if kind != "scrypt":
            return False
        expected = base64.b64decode(key)
        got = hashlib.scrypt(password.encode("utf-8"), salt=base64.b64decode(salt),
                             n=int(n), r=int(r), p=int(p), dklen=len(expected))
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(got, expected)


# Checked against when the username is unknown, so a wrong name costs the same time as a wrong password.
_DUMMY_HASH = hash_password(secrets.token_urlsafe(16))


def user_count(conn: sqlite3.Connection) -> int:
    return conn.execute("SELECT COUNT(*) FROM app_user").fetchone()[0]


def create_first_user(conn: sqlite3.Connection, username: str, password: str) -> str:
    """Create the one account. Refused when an account exists (V1 has one user)."""
    username = username.strip()
    if not username:
        raise AuthError("A username is needed.")
    if len(password) < MIN_PASSWORD:
        raise AuthError("The password needs at least %d characters." % MIN_PASSWORD)
    user_id = str(uuid.uuid4())
    with transaction(conn):
        if user_count(conn):
            raise AuthError("An account exists already.")
        conn.execute(
            "INSERT INTO app_user (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)",
            (user_id, username, hash_password(password), utc_now()),
        )
    return user_id


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _iso(dt: datetime) -> str:
    return dt.isoformat(timespec="milliseconds").replace("+00:00", "Z")


def sign_in(conn: sqlite3.Connection, username: str, password: str, session_days: int) -> Optional[str]:
    """Return a new session token, or None. The result never tells whether the user exists."""
    row = conn.execute("SELECT id, password_hash FROM app_user WHERE username = ?", (username.strip(),)).fetchone()
    ok = verify_password(password, row["password_hash"] if row else _DUMMY_HASH)
    if not (row and ok):
        return None
    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    with transaction(conn):
        conn.execute("DELETE FROM session WHERE expires_at <= ?", (_iso(now),))
        conn.execute(
            "INSERT INTO session (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
            (_token_hash(token), row["id"], _iso(now), _iso(now + timedelta(days=session_days))),
        )
    return token


def user_for_token(conn: sqlite3.Connection, token: str) -> Optional[str]:
    if not token:
        return None
    row = conn.execute(
        "SELECT user_id FROM session WHERE token_hash = ? AND expires_at > ?",
        (_token_hash(token), _iso(datetime.now(timezone.utc))),
    ).fetchone()
    return row["user_id"] if row else None


def sign_out(conn: sqlite3.Connection, token: str) -> None:
    with transaction(conn):
        conn.execute("DELETE FROM session WHERE token_hash = ?", (_token_hash(token),))
