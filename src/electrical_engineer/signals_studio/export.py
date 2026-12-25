"""Export a Signals workspace: state, readouts, CSV traces and SVG/PNG figures per view.

Files go to the workspace's run folder (``runs/<run_id>/signals_studio/``) when it is bound to a
run, else to ``.electrical-engineer/signals_studio/exports/<workspace>/``. Nothing else is written.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from electrical_engineer.runner.runs import project_root, safe_join
from electrical_engineer.signals_studio import compute as compute_mod
from electrical_engineer.signals_studio import figures
from electrical_engineer.signals_studio import state as state_mod
from electrical_engineer.signals_studio.schema import VIEWS, SignalsStudioError
from electrical_engineer.studio_kernel.session import studio_dir

_NAME = re.compile(r"^[a-z_]+(\.readouts)?\.(json|csv|svg|png)$|^state\.json$")


def export_dir(state: dict[str, Any], root: Path | None) -> Path:
    base = root or project_root()
    binding = state.get("run_binding") or {}
    if binding.get("run_id"):  # read back from a file, so checked again here
        return safe_join(base / "runs", str(binding["run_id"]), "signals_studio")
    return safe_join(studio_dir("signals_studio", base), "exports", state_mod.workspace_id(state["workspace"]))


def export(*, workspace: str | None = None, view: str | None = None, root: Path | None = None, theme: str = "light") -> dict[str, Any]:
    """Write the files for one view (or every view) and return their paths."""
    if view is not None and view not in VIEWS:
        raise SignalsStudioError(f"unknown view {view!r}; use one of {', '.join(VIEWS)}")
    st = state_mod.load_state(root, workspace=workspace)
    d = export_dir(st, root)
    d.mkdir(parents=True, exist_ok=True)
    paths: list[Path] = []
    state_path = d / "state.json"
    keep = {k: st[k] for k in ("workspace", "title", "revision", "view", "views", "notes", "run_binding")}
    state_path.write_text(json.dumps(keep, indent=2), encoding="utf-8")
    paths.append(state_path)
    for v in [view] if view else list(VIEWS):
        params = st["views"][v]
        try:
            readouts = compute_mod.readouts(v, params)
        except SignalsStudioError as exc:
            readouts = [{"id": "error", "label": "could not compute", "value": None, "reason": str(exc)}]
        rp = d / f"{v}.readouts.json"
        rp.write_text(json.dumps({"view": v, "revision": st["revision"], "readouts": readouts}, indent=2, default=str), encoding="utf-8")
        paths.append(rp)
        items = figures.panels(v, params)
        if items:
            cp = d / f"{v}.csv"
            cp.write_text(figures.to_csv(v, items), encoding="utf-8")
            paths.append(cp)
            paths += figures.draw(f"Signals Studio · {v}", items, d / v, theme_name=theme)
    return {
        "workspace": st["workspace"],
        "revision": st["revision"],
        "dir": str(d),
        "paths": [str(p) for p in paths],
        "files": [p.name for p in paths],
        "waits": False,
    }


def export_file(name: str, *, workspace: str | None = None, root: Path | None = None) -> Path:
    if not _NAME.match(name):
        raise SignalsStudioError("no such export file")
    st = state_mod.load_state(root, workspace=workspace)
    path = export_dir(st, root) / name
    if not path.is_file():
        raise SignalsStudioError("not exported yet")
    return path
