"""HTTP routes the Signals Studio uses to share its state with MCP agents.

GET  /api/signals/state     the shared state (the studio polls this about once a second)
PUT  /api/signals/state     a student's edit: {view, params?, show?, running?}
POST /api/signals/reset     put one view ({view}) or every view back to its defaults
POST /api/signals/undo      undo the last change to any view's values
POST /api/signals/redo      redo it
GET  /api/signals/readouts  the server-computed readouts for a view (?view=...), as agents see them
GET  /api/signals/export    values and readouts as JSON (?view=..., format=json|csv)
"""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, PlainTextResponse

from electrical_engineer.signals_studio import compute as compute_mod
from electrical_engineer.signals_studio import mcp_tools as tools_mod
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

    @app.post("/api/signals/reset")
    async def signals_reset(request: Request):
        body = await request.json() if await request.body() else {}
        try:
            return state_mod.reset(author="human", view=(body or {}).get("view"), root=root)
        except SignalsStudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)

    @app.post("/api/signals/undo")
    async def signals_undo():
        try:
            return state_mod.step_history("undo", author="human", root=root)
        except SignalsStudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=409)

    @app.post("/api/signals/redo")
    async def signals_redo():
        try:
            return state_mod.step_history("redo", author="human", root=root)
        except SignalsStudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=409)

    @app.get("/api/signals/readouts")
    async def signals_readouts(view: str):
        st = state_mod.load_state(root)
        if view not in st["views"]:
            return JSONResponse({"error": f"unknown view {view!r}"}, status_code=400)
        try:
            return {"view": view, "revision": st["revision"], "readouts": compute_mod.readouts(view, st["views"][view])}
        except SignalsStudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)

    @app.get("/api/signals/export")
    async def signals_export(view: str | None = None, format: str = "json"):
        try:
            out = tools_mod.export(view, root=root)
        except SignalsStudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)
        name = f"signals_{view or 'all'}"
        if format == "csv":
            return PlainTextResponse(
                out["csv"], media_type="text/csv", headers={"Content-Disposition": f'attachment; filename="{name}.csv"'}
            )
        return JSONResponse(out["export"], headers={"Content-Disposition": f'attachment; filename="{name}.json"'})
