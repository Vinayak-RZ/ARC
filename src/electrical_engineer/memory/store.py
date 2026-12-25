"""Capped untrusted markdown memory."""

from __future__ import annotations

from pathlib import Path

CAP = 32768
EXCERPT = 800


def project_memory(root: Path) -> Path:
    d = root / ".electrical-engineer" / "memory"
    d.mkdir(parents=True, exist_ok=True)
    return d


def user_memory() -> Path:
    from electrical_engineer.paths import user_dir

    d = user_dir() / "memory"
    d.mkdir(parents=True, exist_ok=True)
    return d


def write_capped(path: Path, text: str) -> str:
    if len(text.encode()) <= CAP:
        path.write_text(text, encoding="utf-8")
        return text
    summary = text[: EXCERPT * 2] + "\n\n[summarised: over 32KiB cap]\n"
    path.write_text(summary, encoding="utf-8")
    return summary


def excerpt(path: Path) -> str:
    data = path.read_text(encoding="utf-8", errors="replace") if path.is_file() else ""  # older notes on Windows used a local code page
    return data[:EXCERPT]


def list_files(root: Path) -> list[Path]:
    return sorted(p for p in root.glob("*.md") if p.is_file())
