"""Online backup and restore of the server database.

A backup holds password hashes: keep it on a disk the owner controls.

    python -m gymtracker.backup run [--dest DIR] [--keep N]
    python -m gymtracker.backup list [--dest DIR]
    python -m gymtracker.backup restore FILE [--force]     (stop the server first)
"""
from __future__ import annotations

import argparse
import os
import sqlite3
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

from . import db
from .config import load_config

PREFIX, SUFFIX = "gymtracker-", ".sqlite3"


class BackupError(Exception):
    pass


def _stamp() -> str:
    return datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")


def check_backup(path: Path) -> None:
    """Integrity check, and refuse files that are not ours or from a newer server."""
    try:
        conn = sqlite3.connect("file:%s?mode=ro" % Path(path).as_posix(), uri=True)
        try:
            result = conn.execute("PRAGMA integrity_check").fetchone()[0]
            tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            versions = [r[0] for r in conn.execute("SELECT version FROM schema_migrations")] \
                if "schema_migrations" in tables else []
        finally:
            conn.close()
    except sqlite3.DatabaseError as e:
        raise BackupError("Not a usable database: %s" % e)
    if result != "ok":
        raise BackupError("Integrity check failed: %s" % result)
    if not {"schema_migrations", "app_user"} <= tables:
        raise BackupError("This is not a GymTracker database.")
    known = {v for v, _, _ in db.available_migrations()}
    if any(v not in known for v in versions):
        raise BackupError("This backup is from a newer version of GymTracker.")


def _copy(src: Path, dst: Path) -> None:
    """Consistent copy with SQLite's online backup API, written as a plain (non-WAL) file."""
    s = sqlite3.connect("file:%s?mode=ro" % src.as_posix(), uri=True)
    d = sqlite3.connect(str(dst))
    try:
        s.backup(d)
        d.execute("PRAGMA journal_mode=DELETE")
    finally:
        d.close()
        s.close()
    try:
        os.chmod(dst, 0o600)
    except OSError:
        pass  # file systems without Unix permissions


def list_backups(dest_dir) -> List[Path]:
    d = Path(dest_dir)
    return sorted(p for p in d.glob(PREFIX + "*" + SUFFIX) if p.is_file()) if d.is_dir() else []


def backup_database(db_path, dest_dir, keep: int = 14) -> Path:
    db_path, dest = Path(db_path), Path(dest_dir)
    if keep < 1:
        raise BackupError("keep must be at least 1")
    if not db_path.is_file():
        raise BackupError("Database not found: %s" % db_path)
    if not dest.is_dir():  # never created here: a missing drive must fail loudly
        raise BackupError("Backup destination not found: %s" % dest)
    final = dest / (PREFIX + _stamp() + SUFFIX)
    partial = final.with_name(final.name + ".partial")
    try:
        _copy(db_path, partial)
        check_backup(partial)
        os.replace(partial, final)
    except (OSError, sqlite3.Error, BackupError) as e:
        if partial.exists():
            partial.unlink()
        raise e if isinstance(e, BackupError) else BackupError("Backup failed: %s" % e)
    for old in list_backups(dest)[:-keep]:
        old.unlink()
    return final


def restore_database(backup_file, db_path, force: bool = False) -> Optional[Path]:
    """Replace the database with a backup. Returns where the previous database was moved, if any."""
    backup_file, db_path = Path(backup_file), Path(db_path)
    if not backup_file.is_file():
        raise BackupError("Backup not found: %s" % backup_file)
    check_backup(backup_file)
    aside = None
    if db_path.exists():
        if not force:
            raise BackupError("The database exists. Stop the server and use --force; the old file is kept.")
        c = sqlite3.connect(str(db_path))  # fold pending WAL data in, so the moved file is complete
        c.execute("PRAGMA wal_checkpoint(TRUNCATE)")
        c.close()
        aside = db_path.with_name(db_path.name + ".before-restore-" + _stamp())
        os.replace(db_path, aside)
        for ext in ("-wal", "-shm"):
            side = Path(str(db_path) + ext)
            if side.exists():
                side.unlink()
    db_path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    partial = db_path.with_name(db_path.name + ".restoring")
    _copy(backup_file, partial)
    os.replace(partial, db_path)
    return aside


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(prog="gymtracker.backup")
    sub = parser.add_subparsers(dest="cmd", required=True)
    run = sub.add_parser("run")
    run.add_argument("--dest")
    run.add_argument("--keep", type=int)
    lst = sub.add_parser("list")
    lst.add_argument("--dest")
    res = sub.add_parser("restore")
    res.add_argument("file")
    res.add_argument("--force", action="store_true")
    args = parser.parse_args(argv)
    config = load_config()
    try:
        if args.cmd == "restore":
            aside = restore_database(args.file, config.db_path, force=args.force)
            print("Restored %s" % args.file)
            if aside:
                print("Previous database kept as %s" % aside)
            return 0
        dest = args.dest or config.backup_dir
        if not dest:
            raise BackupError("No destination: set GT_BACKUP_DIR or pass --dest.")
        if args.cmd == "list":
            for p in list_backups(dest):
                print(p)
            return 0
        print(backup_database(config.db_path, dest, keep=args.keep or config.backup_keep))
        return 0
    except BackupError as e:
        print(e, file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
