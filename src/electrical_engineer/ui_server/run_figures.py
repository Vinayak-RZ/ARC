"""Which engine files of a run belong under Figures. The page offers the tab only when it has something."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any


def _table(path: Path) -> dict[str, Any]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def figure_files(run_dir: Path, problem: dict[str, Any]) -> list[str]:
    """An engine that got no numbers draws its own example. That is not a figure of this problem."""
    out = []
    if problem.get("tf") or problem.get("num") or problem.get("continuous_num"):
        out += [name for name in ("bode.png", "step.png") if (run_dir / name).is_file()]
    if problem.get("ct_primary_a") or problem.get("ct_primary"):
        out += [name for name in ("protection_tables.json",) if _table(run_dir / name)]
    if any(row.get("bus") is not None for row in _table(run_dir / "power_tables.json").get("buses") or []):
        out.append("power_tables.json")
    return out
