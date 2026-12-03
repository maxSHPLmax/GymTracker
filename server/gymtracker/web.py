"""U7: the web build (Expo web export) served from a directory, at the same address as the API.

Rules (brief U7):
- Only GET and HEAD, only paths that are not /api. No directory listing, never a file outside the
  web directory (".." and encoded tricks are refused after decoding and resolving links).
- A path without a file extension is a route of the app: the answer is index.html. A missing file
  with an extension is 404.
- Every answer has the headers the browser database needs (COEP credentialless, COOP same-origin)
  plus nosniff and no referrer. Hashed build files are cached for a year; everything else is
  checked again on each load (index.html above all, so a new build shows at once).
"""
from __future__ import annotations

import posixpath
import re
from pathlib import Path
from typing import Dict, Optional, Tuple
from urllib.parse import unquote

CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".map": "application/json; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".wasm": "application/wasm",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".ttf": "font/ttf",
    ".otf": "font/otf",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".wav": "audio/wav",
    ".mp3": "audio/mpeg",
}

SECURITY_HEADERS = {
    "Cross-Origin-Embedder-Policy": "credentialless",
    "Cross-Origin-Opener-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
}

LONG_CACHE = "public, max-age=31536000, immutable"
NO_CACHE = "no-cache"
# Expo puts hashed bundles under /_expo/static/; assets carry a content hash in the name.
_HASHED = re.compile(r"(^/_expo/static/)|([.-][0-9a-f]{16,}\.[a-z0-9]+$)", re.IGNORECASE)


def is_api(path: str) -> bool:
    return path == "/api" or path.startswith("/api/")


def content_type(name: str) -> str:
    return CONTENT_TYPES.get(posixpath.splitext(name)[1].lower(), "application/octet-stream")


def cache_control(url_path: str, file: Path) -> str:
    if file.name == "index.html":
        return NO_CACHE
    return LONG_CACHE if _HASHED.search(url_path) else NO_CACHE


def resolve(web_dir: Path, raw_path: str) -> Tuple[int, Optional[Path]]:
    """Maps a request path to a file inside web_dir: (200, file) or (404, None)."""
    root = web_dir.resolve()
    try:
        path = unquote(raw_path.split("?", 1)[0].split("#", 1)[0], errors="strict")
    except UnicodeDecodeError:
        return 404, None
    if "\x00" in path or "\\" in path:
        return 404, None
    clean = posixpath.normpath("/" + path.lstrip("/"))
    parts = [p for p in clean.split("/") if p]
    if any(p in ("..", ".") or p.startswith(".") for p in parts):
        return 404, None  # also hides dot files
    candidate = (root.joinpath(*parts)).resolve() if parts else root
    if candidate != root and root not in candidate.parents:
        return 404, None
    if candidate.is_file():
        return 200, candidate
    if parts and posixpath.splitext(parts[-1])[1]:
        return 404, None  # a missing file with an extension
    index = root / "index.html"
    return (200, index) if index.is_file() else (404, None)


def headers_for(url_path: str, file: Path, size: int) -> Dict[str, str]:
    out = dict(SECURITY_HEADERS)
    out["Content-Type"] = content_type(file.name)
    out["Content-Length"] = str(size)
    out["Cache-Control"] = cache_control(url_path.split("?", 1)[0], file)
    return out
