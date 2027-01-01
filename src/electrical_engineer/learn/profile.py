"""The student's answers to the first-start steps: a first name, a semester and favourite subjects.

They stay in ``.electrical-engineer/learn/profile.json`` on this computer. The page also keeps them in
the browser, but the desktop app gets a new port, and so an empty browser store, every time it starts.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

from electrical_engineer.learn import progress

# The same keys as SUBJECTS in ui/src/onboarding/profile.js.
SUBJECTS = ("circuits", "electronics", "signals", "control", "machines", "power", "pe", "measure", "maths", "ml", "comms")
NAME_MAX = 40


class ProfileError(ValueError):
    pass


def _path(cwd: Path | None) -> Path:
    return progress.progress_dir(cwd) / "profile.json"


def check(body: dict[str, Any]) -> dict[str, Any]:
    name, semester, favourites = body.get("name", ""), body.get("semester"), body.get("favourites", [])
    if not isinstance(name, str) or len(name) > NAME_MAX:
        raise ProfileError(f"name must be text of at most {NAME_MAX} characters")
    if semester is not None and (type(semester) is not int or not 1 <= semester <= 8):
        raise ProfileError("semester must be 1 to 8, or null")
    if not isinstance(favourites, list) or any(f not in SUBJECTS for f in favourites):
        raise ProfileError("favourites must be a list of known subjects")
    return {"name": name.strip(), "semester": semester, "favourites": list(dict.fromkeys(favourites))}


def load(cwd: Path | None = None) -> dict[str, Any] | None:
    """The saved answers, or None when the steps were never finished or skipped."""
    try:
        return check(json.loads(_path(cwd).read_text(encoding="utf-8")))
    except (OSError, ValueError, AttributeError, TypeError):  # missing, damaged or edited by hand
        return None


def save(cwd: Path | None, body: dict[str, Any]) -> dict[str, Any]:
    profile = check(body)
    path = _path(cwd)
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_suffix(".tmp")
    part.write_text(json.dumps(profile, ensure_ascii=False), encoding="utf-8")
    os.replace(part, path)
    return profile


def has_progress(cwd: Path | None = None) -> bool:
    saved = progress.load(cwd)
    return bool(saved["topics_done"] or saved["labs_opened"])
