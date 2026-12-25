"""Find a program to start, among the PATH folders outside the current project.

Every program Arc starts is found here and started by the absolute path this returns.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path


def _is_projects(folder: Path) -> bool:
    """True for the current or project folder, and for anything in a project."""
    from electrical_engineer.runner.runs import project_root

    root = project_root()
    # The folder Arc itself runs from (a .venv in a checkout) was already trusted by starting Arc.
    if folder == Path(sys.executable).parent:
        return False
    if folder in {root, Path.cwd().resolve()}:
        return True
    # Started from the home folder or a drive, "inside the project" would be every program there is.
    home = Path.home().resolve()
    return root != home and root not in home.parents and root in folder.parents


def find_program(name: str) -> str | None:
    """The absolute path of ``name`` from the PATH folders, or None."""
    if not name or Path(name).name != name or ":" in name:
        return None
    endings = [""]
    if os.name == "nt":
        known = [e.lower() for e in os.environ.get("PATHEXT", ".COM;.EXE;.BAT;.CMD").split(";") if e]
        endings = [""] if Path(name).suffix.lower() in known else known
    for entry in os.environ.get("PATH", "").split(os.pathsep):
        folder = Path(entry.strip('"'))
        if not entry or not folder.is_absolute():
            continue
        for ending in endings:
            path = folder / f"{name}{ending}"
            # Both the folder as written and where a link leads must be outside the project.
            if (
                path.is_file()
                and os.access(path, os.X_OK)
                and not (_is_projects(folder.resolve()) or _is_projects(path.resolve().parent))
            ):
                return str(path)
    return None
