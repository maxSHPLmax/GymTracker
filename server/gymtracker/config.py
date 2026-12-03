"""Configuration from the environment. Data and settings live outside the repository."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Mapping, Optional, Tuple

REPO_ROOT = Path(__file__).resolve().parents[2]
DB_NAME = "gymtracker.sqlite3"
DEFAULT_SESSION_DAYS = 30


class ConfigError(Exception):
    pass


@dataclass(frozen=True)
class Config:
    data_dir: Path
    host: str = "127.0.0.1"
    port: Optional[int] = None
    session_days: int = DEFAULT_SESSION_DAYS
    allowed_origins: Tuple[str, ...] = ()
    backup_dir: Optional[Path] = None
    backup_keep: int = 14
    # U7: the web build served at the same address; None means web off.
    web_dir: Optional[Path] = None

    @property
    def db_path(self) -> Path:
        return self.data_dir / DB_NAME

    def ensure_dirs(self) -> None:
        self.data_dir.mkdir(mode=0o700, parents=True, exist_ok=True)


def _inside(path: Path, parent: Path) -> bool:
    try:
        path.relative_to(parent)
        return True
    except ValueError:
        return False


def _int(env: Mapping[str, str], key: str, default: Optional[int]) -> Optional[int]:
    raw = (env.get(key) or "").strip()
    if not raw:
        return default
    try:
        return int(raw)
    except ValueError:
        raise ConfigError("%s must be a number, got %r" % (key, raw))


def load_config(environ: Optional[Mapping[str, str]] = None) -> Config:
    """GT_DATA_DIR (default ~/.gymtracker), GT_HOST, GT_PORT, GT_SESSION_DAYS,
    GT_ALLOWED_ORIGINS (comma separated), GT_BACKUP_DIR, GT_BACKUP_KEEP, GT_WEB_DIR (empty: no web).

    A data directory inside the repository is refused, so data cannot end up in a commit.
    """
    env = os.environ if environ is None else environ
    data_dir = Path(env.get("GT_DATA_DIR") or str(Path.home() / ".gymtracker")).expanduser().resolve()
    if _inside(data_dir, REPO_ROOT):
        raise ConfigError("The data directory must be outside the repository: %s" % data_dir)
    backup = (env.get("GT_BACKUP_DIR") or "").strip()
    web = (env.get("GT_WEB_DIR") or "").strip()
    origins = tuple(o.strip() for o in (env.get("GT_ALLOWED_ORIGINS") or "").split(",") if o.strip())
    return Config(
        data_dir=data_dir,
        host=(env.get("GT_HOST") or "127.0.0.1").strip(),
        port=_int(env, "GT_PORT", None),
        session_days=_int(env, "GT_SESSION_DAYS", DEFAULT_SESSION_DAYS) or DEFAULT_SESSION_DAYS,
        allowed_origins=origins,
        backup_dir=Path(backup).expanduser() if backup else None,
        backup_keep=_int(env, "GT_BACKUP_KEEP", 14) or 14,
        web_dir=Path(web).expanduser().resolve() if web else None,
    )
