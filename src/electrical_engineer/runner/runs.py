"""Run ids and isolated directories. Audit only — no crash-resume."""

from __future__ import annotations

import hashlib
import os
import re
import secrets
import stat
from contextvars import ContextVar
from datetime import UTC, datetime
from pathlib import Path

ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz"

# What cannot be one plain file name on every OS: separators, drive and stream colons, wildcards,
# control and surrogate characters, a leading space, a trailing dot or space (so also "." and ".."),
# and Windows device names with or without an extension.
_BAD_CHAR = r"""[\x00-\x1f<>:"/\\|?*\ud800-\udfff]"""
_UNSAFE_NAME = re.compile(
    rf"""{_BAD_CHAR}|^\s|[.\s]\Z"""
    r"""|^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[0-9\xb9\xb2\xb3])\s*(?:\.|\Z)""",
    re.IGNORECASE,
)


class UnsafePathError(ValueError):
    """A caller-supplied id or name that is not one plain entry of its folder."""


def _real(path: Path) -> Path:
    """``path`` with links followed. While another process swaps a file in, Windows gives its path in the
    long ``\\\\?\\C:\\...`` form, which would not compare equal to the same place written plainly."""
    return Path(str(path.resolve()).removeprefix("\\\\?\\"))


def safe_join(base: Path, *names: str) -> Path:
    """``base/name/...`` where every name is a single entry that stays inside its parent.

    Use it wherever an id or file name from HTTP, MCP or the CLI becomes a path. The name is judged
    before the disk is touched (stat on a UNC path already contacts that host); then links and
    junctions are followed and must stay inside too. ``base`` itself is trusted and may be a link.

    A run folder (``runs/<id>``) is where Arc writes files with fixed names, from many places, so it
    is refused as a whole when a link in it leads out.
    """
    for name in names:
        # 255 bytes is the longest name Linux and macOS can store, so a longer id could never be
        # moved between machines. Arc's own ids are under 70 characters.
        if not name or _UNSAFE_NAME.search(name) or len(name.encode()) > 255:
            raise UnsafePathError(f"invalid id or name: {name[:80]!r}")
        child = base / name
        try:
            inside = _real(base) in _real(child).parents
        except (OSError, RuntimeError):  # a link loop, or a target that cannot be read
            inside = False
        if not inside:
            raise UnsafePathError(f"invalid id or name: {name[:80]!r}")
        if base.name == "runs":
            _refuse_links_out(child)
        base = child
    return base


def _refuse_links_out(folder: Path) -> None:
    todo = [folder]
    while todo:
        try:
            entries = list(os.scandir(todo.pop()))
        except (FileNotFoundError, NotADirectoryError):  # a new run, or one being cleared
            continue
        for entry in entries:
            # Windows marks junctions, like every link, as a reparse point; scandir already has this.
            marks = entry.stat(follow_symlinks=False).st_file_attributes if os.name == "nt" else 0
            if entry.is_symlink() or marks & stat.FILE_ATTRIBUTE_REPARSE_POINT:
                stay_inside(folder, Path(entry.path))
            elif entry.is_dir(follow_symlinks=False):
                todo.append(Path(entry.path))


def stay_inside(folder: Path, path: Path) -> Path:
    """``path``, unless a link on the way leads out of ``folder``."""
    try:
        inside = _real(path).is_relative_to(_real(folder))
    except (OSError, RuntimeError):
        inside = False
    if not inside:
        raise UnsafePathError(f"{path} is a link that leads out of {folder}; nothing was changed")
    return path


def clean_name(text: str) -> str:
    """A name a person chose, such as "Lecture 3: Op-amps.pdf", as the closest one safe_join accepts."""
    name = re.sub(_BAD_CHAR, "-", re.split(r"[/\\]", text)[-1]).strip(" .")
    stem, dot, suffix = name.rpartition(".")
    stem, suffix = (stem, dot + suffix) if stem and len(suffix) <= 8 else (name, "")
    if len(stem.encode()) > 150:  # Windows paths stop at 260; the hash keeps two long titles apart
        stem = f"{stem.encode()[:140].decode(errors='ignore')}-{hashlib.sha1(stem.encode()).hexdigest()[:8]}"
    name = stem.strip() + suffix
    return f"_{name}" if not name or _UNSAFE_NAME.search(name) else name


def project_path(text: str | Path, *, base: Path | None = None) -> Path:
    """A path argument from a tool call, a problem or a stored file: it must stay inside the project.

    Relative paths start at ``base`` (the working folder by default). Another drive or host is refused
    before the disk is touched. A path a person types on their own command line does not need this.
    """
    root = project_root(base)
    raw = str(text)
    # Windows UNC and non-local backslash paths must be refused before abspath or is_file() touches them.
    if raw.startswith(("\\\\", "//")) or (os.name != "nt" and "\\" in raw):
        raise UnsafePathError(f"path must be inside the project folder: {raw[:200]!r}")
    path = Path(os.path.abspath((base or Path.cwd()) / text))
    try:
        path = path.resolve() if path.drive.lower() == root.drive.lower() else None
    except (OSError, RuntimeError, ValueError):
        path = None
    if path is None or root not in path.parents or any(map(_UNSAFE_NAME.search, path.relative_to(root).parts)):
        raise UnsafePathError(f"path must be inside the project folder: {str(text)[:200]!r}")
    return path


def new_run_id(*, now: datetime | None = None) -> str:
    n = int.from_bytes(secrets.token_bytes(3), "big")
    chars: list[str] = []
    for _ in range(4):
        chars.append(ALPHABET[n % 32])
        n //= 32
    suffix = "".join(reversed(chars))
    ts = (now or datetime.now(UTC)).strftime("%Y%m%dT%H%M%SZ")
    return f"{suffix}-{ts}"


# The hosted server answers many students from one process. It names the current student's folder
# here for the length of a request; on one computer it stays unset and the working folder is used.
VISITOR_ROOT: ContextVar[Path | None] = ContextVar("arc_visitor_root", default=None)


class PerVisitorLists(dict):
    """A ``defaultdict(list)`` whose keys are kept apart for each hosted visitor."""

    def _key(self, key: str) -> tuple[Path | None, str]:
        return (VISITOR_ROOT.get(), key)

    def __getitem__(self, key: str) -> list:
        return super().setdefault(self._key(key), [])

    def get(self, key: str, default=None):
        return super().get(self._key(key), default)


def project_root(cwd: Path | None = None) -> Path:
    if cwd is None and (visitor := VISITOR_ROOT.get()) is not None:
        return visitor
    p = (cwd or Path.cwd()).resolve()
    for cand in [p, *p.parents]:
        if (cand / "workflows").is_dir() or (cand / ".electrical-engineer").is_dir():
            return cand
    return p


def create_run_dir(root: Path, run_id: str) -> Path:
    d = safe_join(root / "runs", run_id)
    (d / "nodes").mkdir(parents=True)
    return d


def node_dir(run_dir: Path, node_id: str) -> Path:
    d = safe_join(run_dir / "nodes", node_id)
    d.mkdir(parents=True, exist_ok=True)
    return d


def env_allow_all() -> bool:
    return os.environ.get("EE_ALLOW_ALL", "") in {"1", "true", "TRUE", "yes"}
