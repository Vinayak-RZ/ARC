"""HTTP routes the Signals Studio uses to share its state with MCP agents.

GET  /api/signals/state     the shared state (the studio polls this about once a second)
PUT  /api/signals/state     a student's edit: {view, params?, show?, running?}
POST /api/signals/results   the readouts the studio computed: {view, revision, readouts}
POST /api/signals/reset     put one view ({view}) or every view back to its defaults
"""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from electrical_engineer.signals_studio import state as state_mod
from electrical_engineer.signals_studio.schema import SignalsStudioError


def register_signals_studio_routes(app: FastAPI, *, root: Path) -> None:
    @app.get("/api/signals/state")
    async def signals_state(since: int | None = None):
        st = state_mod.load_state(root)
        if since is not None and int(st["revision"]) <= since:
            return {"revision": st["revision"], "unchanged": True}
        return st

    @app.put("/api/signals/state")
    async def signals_state_put(request: Request):
        body = await request.json()
        if not isinstance(body, dict):
            return JSONResponse({"error": "expected a JSON object"}, status_code=400)
        try:
            return state_mod.apply_change(
                author="human",
                view=body.get("view"),
                params=body.get("params"),
                show=bool(body.get("show")),
                running=body.get("running"),
                op="edit",
                root=root,
            )
        except SignalsStudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)

    @app.post("/api/signals/results")
    async def signals_results(request: Request):
        body = await request.json()
        if not isinstance(body, dict):
            return JSONResponse({"error": "expected a JSON object"}, status_code=400)
        try:
            state_mod.save_results(str(body.get("view")), int(body.get("revision") or 0), body.get("readouts") or [], root)
        except (SignalsStudioError, TypeError, ValueError) as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)
        return {"ok": True}

    @app.post("/api/signals/reset")
    async def signals_reset(request: Request):
        body = await request.json() if await request.body() else {}
        try:
            return state_mod.reset(author="human", view=(body or {}).get("view"), root=root)
        except SignalsStudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)
