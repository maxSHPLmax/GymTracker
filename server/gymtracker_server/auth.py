"""Password hashing (hashlib.scrypt) and session tokens."""
import hashlib
import hmac
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone

_N, _R, _P = 2**14, 8, 1


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P, maxmem=64 * 1024 * 1024)
    return f"scrypt${_N}${_R}${_P}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, n, r, p, salt_hex, digest_hex = stored.split("$")
        if scheme != "scrypt":
            return False
        digest = hashlib.scrypt(
            password.encode(), salt=bytes.fromhex(salt_hex), n=int(n), r=int(r), p=int(p), maxmem=64 * 1024 * 1024
        )
        return hmac.compare_digest(digest, bytes.fromhex(digest_hex))
    except (ValueError, TypeError):
        return False


# A fixed hash so that an unknown user costs the same time as a wrong password.
_DUMMY = hash_password("not-a-real-password")


def create_user(conn: sqlite3.Connection, username: str, password: str) -> int:
    username = username.strip()
    if not username or len(password) < 8:
        raise ValueError("A username and a password of at least 8 characters are required")
    cur = conn.execute(
        "INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)",
        (username, hash_password(password), _iso(_now())),
    )
    return cur.lastrowid


def user_count(conn: sqlite3.Connection) -> int:
    return conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]


def sign_in(conn: sqlite3.Connection, username: str, password: str, token_days: int = 30):
    """Return (token, expires_at) or None. The failure never says whether the user exists."""
    row = conn.execute("SELECT id, password_hash FROM users WHERE username = ?", (username.strip(),)).fetchone()
    ok = verify_password(password, row["password_hash"] if row else _DUMMY)
    if not row or not ok:
        return None
    token = secrets.token_urlsafe(32)
    now = _now()
    expires = now + timedelta(days=token_days)
    conn.execute(
        "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
        (hashlib.sha256(token.encode()).hexdigest(), row["id"], _iso(now), _iso(expires)),
    )
    return token, _iso(expires)


def user_for_token(conn: sqlite3.Connection, token: str):
    """Return the user id for a valid, unexpired token, else None. Only a hash of the token is stored."""
    if not token:
        return None
    row = conn.execute(
        "SELECT user_id, expires_at FROM sessions WHERE token_hash = ?", (hashlib.sha256(token.encode()).hexdigest(),)
    ).fetchone()
    if not row or row["expires_at"] < _iso(_now()):
        return None
    return row["user_id"]
