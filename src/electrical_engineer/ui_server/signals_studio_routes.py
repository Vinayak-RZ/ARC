"""HTTP routes the Signals Studio page uses. Every route takes ``?workspace=`` (default: the shared one).

GET  /api/signals/state            the workspace's state (the page polls this; ``since`` skips unchanged)
PUT  /api/signals/state            a student's edit: {view, params?, show?, running?}
POST /api/signals/reset            put one view ({view}) or every view back to its defaults
POST /api/signals/undo | /redo     step through the workspace's history (agent edits included)
GET  /api/signals/workspaces       recent workspaces; POST opens one: {workspace?, title?, run_id?}
POST /api/signals/notes            {text, view?}
GET  /api/signals/readouts         server-computed readouts: ?view= (default: the open view)
POST /api/signals/export           {view?}: state, readouts, CSV traces and figures; returns the paths
GET  /api/signals/export/{name}    download one exported file
GET  /api/signals/events           server-sent events for edits made through this server
POST /api/signals/results          the readouts the open page computed: {view, revision, readouts}
"""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse

from electrical_engineer.signals_studio import compute as compute_mod
from electrical_engineer.signals_studio import export as export_mod
from electrical_engineer.signals_studio import state as state_mod
from electrical_engineer.signals_studio.schema import VIEWS, SignalsStudioError
from electrical_engineer.ui_server.studio_events import sse_stream


def _bad(exc: Exception, status: int = 400) -> JSONResponse:
    return JSONResponse({"ok": False, "error": str(exc)}, status_code=status)


async def _body(request: Request) -> dict:
    if not await request.body():
        return {}
    body = await request.json()
    if not isinstance(body, dict):
        raise SignalsStudioError("expected a JSON object")
    return body


def register_signals_studio_routes(app: FastAPI, *, root: Path) -> None:
    @app.get("/api/signals/state")
    async def signals_state(since: int | None = None, workspace: str | None = None):
        try:
            st = state_mod.load_state(root, workspace=workspace)
        except SignalsStudioError as exc:
            return _bad(exc)
        if since is not None and int(st["revision"]) <= since:
            return {"revision": st["revision"], "unchanged": True}
        return st

    @app.put("/api/signals/state")
    async def signals_state_put(request: Request, workspace: str | None = None):
        try:
            body = await _body(request)
            return state_mod.apply_change(
                author="human",
                view=body.get("view"),
                params=body.get("params"),
                show=bool(body.get("show")),
                running=body.get("running"),
                op="edit",
                workspace=workspace,
                root=root,
            )
        except SignalsStudioError as exc:
            return _bad(exc)

    @app.post("/api/signals/reset")
    async def signals_reset(request: Request, workspace: str | None = None):
        try:
            body = await _body(request)
            return state_mod.reset(author="human", view=body.get("view"), workspace=workspace, root=root)
        except SignalsStudioError as exc:
            return _bad(exc)

    @app.post("/api/signals/undo")
    async def signals_undo(workspace: str | None = None):
        try:
            return state_mod.undo(author="human", workspace=workspace, root=root)
        except SignalsStudioError as exc:
            return _bad(exc, 409)

    @app.post("/api/signals/redo")
    async def signals_redo(workspace: str | None = None):
        try:
            return state_mod.redo(author="human", workspace=workspace, root=root)
        except SignalsStudioError as exc:
            return _bad(exc, 409)

    @app.get("/api/signals/workspaces")
    async def signals_workspaces():
        return {"workspaces": state_mod.list_workspaces(root)}

    @app.post("/api/signals/workspaces")
    async def signals_open_workspace(request: Request):
        try:
            body = await _body(request)
            return state_mod.open_workspace(body.get("workspace"), title=body.get("title"), run_id=body.get("run_id"), root=root)
        except SignalsStudioError as exc:
            return _bad(exc)

    @app.post("/api/signals/notes")
    async def signals_note(request: Request, workspace: str | None = None):
        try:
            body = await _body(request)
            return state_mod.add_note(body.get("text") or "", author="human", view=body.get("view"), workspace=workspace, root=root)
        except SignalsStudioError as exc:
            return _bad(exc)

    @app.get("/api/signals/readouts")
    async def signals_readouts(view: str | None = None, workspace: str | None = None):
        try:
            st = state_mod.load_state(root, workspace=workspace)
            v = view or st["view"]
            if v not in VIEWS:
                raise SignalsStudioError(f"unknown view {v!r}")
            return {"view": v, "revision": st["revision"], "readouts": compute_mod.readouts(v, st["views"][v])}
        except SignalsStudioError as exc:
            return _bad(exc)

    @app.post("/api/signals/export")
    async def signals_export(request: Request, workspace: str | None = None):
        try:
            body = await _body(request)
            return export_mod.export(workspace=workspace, view=body.get("view"), root=root)
        except SignalsStudioError as exc:
            return _bad(exc)

    @app.get("/api/signals/export/{name}", response_model=None)
    async def signals_export_file(name: str, workspace: str | None = None):
        try:
            path = export_mod.export_file(name, workspace=workspace, root=root)
        except SignalsStudioError as exc:
            return _bad(exc, 404)
        return FileResponse(path, filename=path.name)

    @app.get("/api/signals/events")
    async def signals_events(workspace: str | None = None):
        try:
            sid = state_mod.workspace_id(workspace)
        except SignalsStudioError as exc:
            return _bad(exc)
        return StreamingResponse(
            sse_stream(sid),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache, no-transform", "Connection": "keep-alive", "X-Accel-Buffering": "no"},
        )

    @app.post("/api/signals/results")
    async def signals_results(request: Request, workspace: str | None = None):
        try:
            body = await _body(request)
            state_mod.save_results(str(body.get("view")), int(body.get("revision") or 0), body.get("readouts") or [], root, workspace=workspace)
        except (SignalsStudioError, TypeError, ValueError) as exc:
            return _bad(exc)
        return {"ok": True}
