"""Online backup (SQLite backup API, safe while the server runs) and restore with an integrity check."""
import os
import shutil
import sqlite3


def backup(src_path: str, dest_path: str) -> None:
    os.makedirs(os.path.dirname(os.path.abspath(dest_path)), exist_ok=True)
    tmp = dest_path + ".tmp"
    if os.path.exists(tmp):
        os.remove(tmp)
    src = sqlite3.connect(src_path)
    dst = sqlite3.connect(tmp)
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()
    verify(tmp)
    os.replace(tmp, dest_path)


def verify(path: str) -> None:
    conn = sqlite3.connect(path)
    try:
        result = conn.execute("PRAGMA integrity_check").fetchone()[0]
    finally:
        conn.close()
    if result != "ok":
        raise RuntimeError(f"Integrity check failed for {path}: {result}")


def restore(backup_path: str, target_path: str) -> None:
    """Replace the database at target_path with a verified backup. Stop the server first."""
    verify(backup_path)
    os.makedirs(os.path.dirname(os.path.abspath(target_path)), exist_ok=True)
    for suffix in ("-wal", "-shm"):
        if os.path.exists(target_path + suffix):
            os.remove(target_path + suffix)
    shutil.copyfile(backup_path, target_path)
    verify(target_path)
