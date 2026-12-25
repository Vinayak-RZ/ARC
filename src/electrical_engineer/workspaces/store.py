"""Bound folders, their files, and the ``<name>.pdf.arc.json`` sidecar beside each PDF.

Two rules hold everywhere in this module:

- Arc's own index (which folders were opened) lives in the user's data folder, never in theirs.
- A PDF is only ever read. Arc writes the sidecar next to it and runs under ``Arc/``.
"""

from __future__ import annotations

import hashlib
import json
import os
import tempfile
import threading
import time
from pathlib import Path
from typing import Any

SIDECAR_SUFFIX = ".arc.json"
SIDECAR_SCHEMA = "arc.sidecar.v1"
ARC_DIR = "Arc"
RECENT_MAX = 20
_NOTE_SUFFIX = {".md", ".txt"}
_SKIP_DIRS = {"node_modules", "__pycache__"}
# ponytail: a full walk per refresh; past this many entries the list says it is cut short.
# Use the OS change journal if real course folders hit it.
MAX_ENTRIES = 5000
_LOCK = threading.RLock()


class WorkspaceError(ValueError):
    """A message for the student."""


def index_path() -> Path:
    return Path.home() / ".local" / "share" / "electrical-engineer" / "workspaces.json"


def _write_atomic(path: Path, data: Any) -> None:
    """Replace ``path`` in one step, so a crash never leaves half a file."""
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=".arc-", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(data, fh, indent=2, ensure_ascii=False)
            fh.write("\n")
        os.replace(tmp, path)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise


def _load_index() -> list[dict[str, Any]]:
    try:
        rows = json.loads(index_path().read_text(encoding="utf-8")).get("workspaces")
    except (OSError, ValueError, AttributeError):
        return []
    return [r for r in rows or [] if isinstance(r, dict) and r.get("id") and r.get("path")]


def _public(row: dict[str, Any]) -> dict[str, Any]:
    return {**row, "name": Path(row["path"]).name, "available": Path(row["path"]).is_dir()}


def recent() -> list[dict[str, Any]]:
    return [_public(r) for r in _load_index()]


def bind(folder: str) -> dict[str, Any]:
    """Open ``folder`` as a workspace, or reopen it. It moves to the top of the recent list."""
    path = Path(folder)
    if not folder or not path.is_absolute() or not path.is_dir():
        raise WorkspaceError("That folder does not exist.")
    path = path.resolve()
    if path.parent == path or path == Path.home().resolve():
        raise WorkspaceError("Choose a course or project folder, not a whole drive or home folder.")
    key = os.path.normcase(str(path))
    row = {"id": hashlib.sha256(key.encode()).hexdigest()[:12], "path": str(path), "opened_at": time.time()}
    with _LOCK:
        rows = [r for r in _load_index() if r["id"] != row["id"]]
        _write_atomic(index_path(), {"workspaces": [row, *rows][:RECENT_MAX]})
    return _public(row)


def forget(workspace_id: str) -> None:
    """Drop a folder from the recent list. The folder itself is not touched."""
    with _LOCK:
        _write_atomic(index_path(), {"workspaces": [r for r in _load_index() if r["id"] != workspace_id]})


def root_of(workspace_id: str) -> Path:
    row = next((r for r in _load_index() if r["id"] == workspace_id), None)
    if row is None:
        raise WorkspaceError("Unknown workspace.")
    path = Path(row["path"])
    if not path.is_dir():
        raise WorkspaceError("This folder was moved, renamed or disconnected.")
    return path


def resolve_file(root: Path, rel: str, suffixes: set[str]) -> Path:
    """A file inside ``root``. Links and ``..`` that lead outside are refused."""
    try:
        path = (root / rel).resolve()
        inside = path.is_relative_to(root.resolve())
    except (OSError, ValueError):
        inside = False
    if not rel or not inside or path.suffix.lower() not in suffixes or not path.is_file():
        raise WorkspaceError("That file is not in this workspace.")
    return path


def _kind(rel: Path) -> str | None:
    if rel.parts[0] == ARC_DIR:
        return "result" if rel.name == "result.md" else None
    if rel.name.lower().endswith(".pdf" + SIDECAR_SUFFIX):
        return "sidecar"
    suffix = rel.suffix.lower()
    return "pdf" if suffix == ".pdf" else "note" if suffix in _NOTE_SUFFIX else None


def _title(path: Path) -> str:
    try:
        with path.open(encoding="utf-8") as fh:
            return fh.readline().lstrip("# ").strip() or path.parent.name
    except (OSError, UnicodeDecodeError):
        return path.parent.name


def list_files(root: Path) -> dict[str, Any]:
    """PDFs, notes and Arc results, plus a ``revision`` that changes when any of them does."""
    files: list[dict[str, Any]] = []
    digest = hashlib.sha256()
    seen, truncated = 0, False
    for base, dirs, names in os.walk(root):
        dirs[:] = sorted(d for d in dirs if not d.startswith(".") and d not in _SKIP_DIRS)
        for name in sorted(names):
            seen += 1
            if seen > MAX_ENTRIES:
                truncated = True
                break
            path = Path(base) / name
            rel = path.relative_to(root)
            kind = None if name.startswith(".") else _kind(rel)
            if kind is None:
                continue
            try:
                st = path.stat()
            except OSError:
                continue  # deleted while listing
            digest.update(f"{rel.as_posix()}|{st.st_size}|{st.st_mtime_ns}\n".encode("utf-8", "surrogatepass"))
            files.append(
                {
                    "path": rel.as_posix(),
                    "name": _title(path) if kind == "result" else name,
                    "folder": "" if rel.parent == Path(".") else rel.parent.as_posix(),
                    "kind": kind,
                    "size": st.st_size,
                    "modified_at": st.st_mtime,
                }
            )
        if truncated:
            break
    return {"files": files, "revision": digest.hexdigest()[:16], "truncated": truncated}


def sidecar_path(pdf: Path) -> Path:
    return pdf.with_name(pdf.name + SIDECAR_SUFFIX)


def read_sidecar(pdf: Path) -> dict[str, Any]:
    """The PDF's sidecar, or an empty one. A file Arc cannot read is an error, never overwritten."""
    path = sidecar_path(pdf)
    if not path.exists():
        return {"schema": SIDECAR_SCHEMA, "pdf": pdf.name, "entries": []}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        data = None
    if not isinstance(data, dict) or data.get("schema") != SIDECAR_SCHEMA or not isinstance(data.get("entries"), list):
        raise WorkspaceError(f"{path.name} is not a sidecar Arc can read. Move or fix it, then try again.")
    return data


def append_entry(pdf: Path, entry: dict[str, Any]) -> dict[str, Any]:
    with _LOCK:
        data = read_sidecar(pdf)
        data["entries"].append(entry)
        _write_atomic(sidecar_path(pdf), data)
    return data
