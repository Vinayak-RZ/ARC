"""Copy catalog cards into a homework tree. Not this product .cursor/."""

from __future__ import annotations

import os
import re
import shutil
from pathlib import Path

from electrical_engineer.runner.runs import stay_inside

PACKS = (
    "circuits",
    "signals",
    "electronics",
    "machines",
    "power",
    "control",
    "power_electronics",
    "measurements",
    "em",
    "maths",
    "_cross",
)

HOSTS = ("cursor", "codex", "claude")
BACKUP_MARK = ".arc-backup"


def _back_up(path: Path) -> Path:
    """Copy ``path`` to this user's private folder. Settings can hold tokens, so never in a project."""
    from electrical_engineer.paths import user_dir

    folder = user_dir() / "backups"
    folder.mkdir(parents=True, exist_ok=True)
    folder.chmod(0o700)  # on Windows the user profile already keeps other users out
    (folder / ".gitignore").write_text("*\n", encoding="utf-8")  # a home folder can be a git repo
    # The end of the path, short enough for Windows; index.txt has all of it.
    name = re.sub(r"[^\w.-]+", "-", str(path.absolute()))[-80:].strip("-")
    n = 1
    while (backup := folder / f"{name}.{n}{BACKUP_MARK}").exists():
        n += 1
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0)
    with os.fdopen(os.open(backup, flags, 0o600), "wb") as fh:
        fh.write(path.read_bytes())
    with (folder / "index.txt").open("a", encoding="utf-8") as fh:
        fh.write(f"{backup.name}\t{path.absolute()}\n")
    return backup


def write_keeping_backup(path: Path, text: str, into: Path) -> list[Path]:
    """Write ``text`` atomically, never outside ``into``. A file that would change is backed up first.

    Returns the paths written: the file, then the backup when one was made.
    """
    real = stay_inside(into, path).resolve()  # a linked settings file stays a link
    data = text.encode("utf-8")
    written = [path]
    if real.exists():
        if real.read_bytes().replace(b"\r\n", b"\n") == data.replace(b"\r\n", b"\n"):
            return written
        written.append(_back_up(path))
    real.parent.mkdir(parents=True, exist_ok=True)
    tmp = real.with_name(f".{real.name}.{os.getpid()}.tmp")
    try:
        tmp.write_bytes(data)
        if real.exists():
            shutil.copymode(real, tmp)
        os.replace(tmp, real)
    finally:
        tmp.unlink(missing_ok=True)
    return written


def pack_slug(pack: str) -> str:
    if pack == "_cross":
        return "cross"
    if pack == "simulink":
        return "simulink"
    return pack.replace("_", "-")


def cursor_name(pack: str) -> str:
    return f"ee-{pack_slug(pack)}"


def codex_name(pack: str) -> str:
    return f"ee_{pack_slug(pack).replace('-', '_')}"


def adapters_dir() -> Path:
    env = os.environ.get("EE_ADAPTERS_DIR")
    if env:
        path = Path(env)
        if path.is_dir():
            return path
        raise FileNotFoundError(f"EE_ADAPTERS_DIR not a directory: {env}")
    from electrical_engineer.paths import hosts_dir

    cand = hosts_dir() / "adapters"
    if cand.is_dir():
        return cand
    raise FileNotFoundError("hosts/adapters not found; run from checkout or set EE_ADAPTERS_DIR")


def agents_dir() -> Path:
    env = os.environ.get("EE_AGENTS_DIR")
    if env:
        path = Path(env)
        if path.is_dir():
            return path
        raise FileNotFoundError(f"EE_AGENTS_DIR not a directory: {env}")
    cand = adapters_dir().parent / "agents"
    if cand.is_dir():
        return cand
    raise FileNotFoundError("hosts/agents not found; run from checkout or set EE_AGENTS_DIR")


def card_paths() -> list[Path]:
    return sorted(p for p in agents_dir().glob("ee-*.md"))


def parse_card(path: Path) -> tuple[dict[str, str], str]:
    text = path.read_text(encoding="utf-8")
    if not text.startswith("---"):
        raise ValueError(f"missing frontmatter: {path}")
    parts = text.split("---", 2)
    if len(parts) < 3:
        raise ValueError(f"bad frontmatter: {path}")
    meta: dict[str, str] = {}
    for line in parts[1].strip().splitlines():
        key, _, val = line.partition(":")
        meta[key.strip()] = val.strip()
    return meta, parts[2].lstrip("\n")


def _codex_toml(meta: dict[str, str], body: str) -> str:
    name = meta["name"].replace("-", "_")
    desc = meta["description"].replace('"', "'")
    # ponytail: TOML triple-quote; cards have no """ by contract
    return (
        f'name = "{name}"\n'
        f'description = "{desc}"\n'
        f'developer_instructions = """\n'
        f"{body.rstrip()}\n"
        f'"""\n'
    )


def install(into: Path, host: str = "all") -> list[Path]:
    target = Path(into)
    if not str(target):
        raise ValueError("--into is required")
    chosen = HOSTS if host == "all" else (host,)
    for name in chosen:
        if name not in HOSTS:
            raise ValueError(f"unknown host {name}")
    cards = card_paths()
    if not cards:
        raise FileNotFoundError("no ee-*.md cards in hosts/agents")
    written: list[Path] = []
    for name in chosen:
        for card in cards:
            meta, body = parse_card(card)
            cursor = meta["name"]
            if name == "cursor":
                path = target / ".cursor" / "agents" / f"{cursor}.md"
                text = card.read_text(encoding="utf-8")
            elif name == "claude":
                path = target / ".claude" / "agents" / f"{cursor}.md"
                text = card.read_text(encoding="utf-8")
            else:
                path = target / ".codex" / "agents" / f"{cursor.replace('-', '_')}.toml"
                text = _codex_toml(meta, body)
            written.extend(write_keeping_backup(path, text, target))
    return written
