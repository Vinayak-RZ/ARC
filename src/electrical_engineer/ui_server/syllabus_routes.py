"""One simulate endpoint for the syllabus studios, and the Signals Studio readout check."""

from __future__ import annotations

import math
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from electrical_engineer.engines.ee_v2_runner import solve_ee_v2
from electrical_engineer.engines.solvers.signals import SPECS as SIGNAL_SPECS
from electrical_engineer.studio_kernel import syllabus


def _finite(obj):
    if isinstance(obj, float):
        if isinstance(obj, float) and (math.isnan(obj) or math.isinf(obj)):
            return None
        return obj
    if isinstance(obj, dict):
        return {k: _finite(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_finite(v) for v in obj]
    return obj


_FNS = {
    "dcdc": syllabus.dcdc,
    "rectifier": syllabus.rectifier,
    "inverter": syllabus.inverter,
    "signals": syllabus.signals,
    "bridge": syllabus.bridge,
    "smith": syllabus.smith_stub,
    "machine": syllabus.machine_case,
    "power": syllabus.power_study,
    "idmt": syllabus.idmt,
    "digital": syllabus.digital_timing,
    "circuit": syllabus.circuit_study,
    "meter": syllabus.meter,
}


_SIGNAL_SOLVERS = frozenset(SIGNAL_SPECS)


def _jsonable(v):
    if isinstance(v, complex):
        return [v.real, v.imag]
    if isinstance(v, (list, tuple)):
        return [_jsonable(x) for x in v]
    if hasattr(v, "item"):  # numpy scalar
        return _jsonable(v.item())
    return v


def _agrees(claimed, solved, rel: float) -> bool:
    if isinstance(solved, list):
        return (
            isinstance(claimed, list)
            and len(claimed) == len(solved)
            and all(_agrees(c, s, rel) for c, s in zip(claimed, solved))
        )
    if isinstance(claimed, bool) or isinstance(solved, bool):
        return claimed is solved
    try:
        return math.isclose(float(claimed), float(solved), rel_tol=rel, abs_tol=1e-9)
    except (TypeError, ValueError):
        return False


def check_signal(item: dict) -> dict:
    """Recompute one studio readout with solvers.signals and compare it to the browser's number.

    `verified` only when the solver ran and agrees within `rel_tol`; anything else is `unchecked`.
    """
    sid = item.get("solver")
    out = {"id": item.get("id"), "status": "unchecked"}
    if sid not in _SIGNAL_SOLVERS:
        return {**out, "reason": f"unknown signals solver {sid!r}"}
    params = item.get("params") if isinstance(item.get("params"), dict) else {}
    key = item.get("key")
    try:
        solved = solve_ee_v2({**params, "solver": sid})
    except (ValueError, TypeError, KeyError, ZeroDivisionError) as exc:
        return {**out, "reason": str(exc)}
    if key and key not in solved["result"]:
        return {**out, "reason": f"{sid} has no output {key!r}"}
    value = _jsonable(solved["result"][key] if key else solved["value"])
    out.update(solver=sid, key=key or solved["value_key"], value=value, unit=None if key else solved["unit"])
    if "value" not in item:
        return {**out, "reason": "no studio value to compare"}
    if not _agrees(_jsonable(item["value"]), value, float(item.get("rel_tol") or 1e-3)):
        return {**out, "reason": "studio value differs from the solver"}
    return {**out, "status": "verified"}


def register_syllabus_routes(app: FastAPI, *, root: Path | None = None) -> None:
    @app.post("/api/signals/check")
    async def check_signals(request: Request) -> dict:
        body = await request.json()
        checks = body.get("checks") if isinstance(body, dict) else None
        if not isinstance(checks, list) or not all(isinstance(c, dict) for c in checks):
            return JSONResponse({"ok": False, "error": "body must be {checks: [ {...} ]}"}, status_code=400)
        if len(checks) > 32:
            return JSONResponse({"ok": False, "error": "at most 32 checks per request"}, status_code=400)
        return _finite({"ok": True, "checks": [check_signal(c) for c in checks]})

    @app.post("/api/syllabus/{kind}")
    async def run_syllabus(kind: str, request: Request) -> dict:
        fn = _FNS.get(kind)
        if fn is None:
            return JSONResponse({"ok": False, "error": "unknown studio"}, status_code=404)
        body = await request.json()
        if not isinstance(body, dict):
            return JSONResponse({"ok": False, "error": "JSON object required"}, status_code=400)
        try:
            return _finite(fn(body))
        except ValueError as exc:
            return JSONResponse({"ok": False, "error": str(exc)}, status_code=400)
