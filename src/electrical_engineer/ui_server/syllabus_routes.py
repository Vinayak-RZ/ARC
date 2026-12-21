"""One simulate endpoint for the syllabus studios, and the Signals Studio readout check."""

from __future__ import annotations

import math
from pathlib import Path

from fastapi import Request
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from electrical_engineer.signals_studio.check import check_signal
from electrical_engineer.studio_kernel import simulators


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

    @app.get("/api/syllabus")
    def syllabus_kinds() -> dict:
        """Every syllabus simulator and the JSON Schema of its params."""
        return {"kinds": {k: simulators.params_schema(k) for k in simulators.KINDS}}

    @app.post("/api/syllabus/{kind}")
    async def run_syllabus(kind: str, request: Request) -> dict:
        if simulators.module(kind) is None:
            return JSONResponse({"ok": False, "error": "unknown studio"}, status_code=404)
        body = await request.json()
        if not isinstance(body, dict):
            return JSONResponse({"ok": False, "error": "JSON object required"}, status_code=400)
        out = simulators.run(kind, body)
        if out.get("ok") is False:
            return JSONResponse(_finite(out), status_code=400)
        return _finite(out)
