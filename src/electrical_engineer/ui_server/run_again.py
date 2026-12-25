"""Start a new run from an old one's recipe and problem, with some of its numbers changed."""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse

# The problem brings its own netlist or drawing, so changing a number beside it would change nothing.
_FIXED_BY = ("cir", "netlist", "graph", "diagram")
# What the answer was expected to be, and how closely. These belong to the old numbers, not to the question.
_ABOUT_THE_ANSWER = ("expected", "tol")


def _load(path: Path) -> dict[str, Any]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def _is_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _names(recipe_id: str) -> dict[str, dict[str, str]]:
    """The labels and units of a recipe's inputs, where a solve form asks for the same ones."""
    from electrical_engineer.engines.solvers.forms import FORMS, form

    solver = next((s for s, meta in FORMS.items() if meta.get("recipe") == recipe_id), None)
    return {f["name"]: {"label": f["label"], "unit": f["unit"]} for f in form(solver)["fields"]} if solver else {}


def rerun_info(run_dir: Path, recipe_ids: set[str]) -> dict[str, Any]:
    """{recipe_id, editable, names, fixed}: what can be changed, or recipe_id None when the run cannot start again."""
    summary = _load(run_dir / "summary.json") or _load(run_dir / "evidentiary.json")
    recipe_id = summary.get("recipe_id")
    problem = _load(run_dir / "problem.json")
    if recipe_id not in recipe_ids or not problem:
        return {"recipe_id": None, "editable": [], "names": {}, "fixed": False}
    fixed = any(problem.get(k) for k in _FIXED_BY)
    editable = [] if fixed else [k for k, v in problem.items() if _is_number(v) and k not in _ABOUT_THE_ANSWER]
    return {"recipe_id": recipe_id, "editable": editable, "names": _names(recipe_id), "fixed": fixed}


def register(app: FastAPI, cwd: Path, runs: Path) -> None:
    @app.post("/api/runs/{run_id}/run-again", response_model=None)
    async def run_again(run_id: str, request: Request) -> dict | JSONResponse:
        from electrical_engineer.catalog import list_workflow_ids
        from electrical_engineer.runner.execute import execute

        known = {p.name: p for p in runs.iterdir() if p.is_dir()} if runs.is_dir() else {}
        if run_id not in known:
            return JSONResponse({"error": "This problem is no longer here."}, status_code=404)
        try:
            body = await request.json()
        except ValueError:
            body = {}
        changes = body.get("changes") if isinstance(body, dict) else None
        changes = changes if isinstance(changes, dict) else {}
        info = rerun_info(known[run_id], set(list_workflow_ids(cwd)))
        if not info["recipe_id"]:
            return JSONResponse({"error": "This one cannot be run again from here."}, status_code=409)
        for key, value in changes.items():
            if key not in info["editable"]:
                return JSONResponse({"error": f"{key} cannot be changed here."}, status_code=400)
            if not _is_number(value) or not math.isfinite(value):
                return JSONResponse({"error": f"{key} needs a number."}, status_code=400)
        problem = {**_load(known[run_id] / "problem.json"), **changes}
        if changes:
            problem.pop("expected", None)  # it was the answer to the old numbers
        try:
            out = await run_in_threadpool(execute, info["recipe_id"], cwd=cwd, run_root=runs.parent, problem=problem)
        except Exception as exc:  # noqa: BLE001
            return JSONResponse({"error": "The run failed.", "detail": str(exc)}, status_code=500)
        return {"run_id": out.get("run_id"), "unchecked": bool((out.get("summary") or {}).get("unchecked"))}
