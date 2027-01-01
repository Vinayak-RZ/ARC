"""HTTP routes for the Power Systems Studio page.

Every route takes ``?session=`` (default: the shared one) and ``?limit=true`` (also work out how far
the loads could grow). Each POST answers with the state after it, plus ``results``.

GET  /api/power-studio/state        state plus results (``since`` skips unchanged)
POST /api/power-studio/add-bus      {"kind": "house", "x": 40, "y": 30, "name"?}
POST /api/power-studio/move-bus     {"bus": "b2", "x": 40, "y": 30}
POST /api/power-studio/rename-bus   {"bus": "b2", "name": "Mill"}
POST /api/power-studio/remove-bus   {"bus": "b2"}
POST /api/power-studio/connect      {"from": "b1", "to": "b2", "r_ohm"?, "x_ohm"?}
POST /api/power-studio/disconnect | /cut | /mend   {"line": "l1"}
POST /api/power-studio/set-load     {"bus": "b2", "mw"?, "mvar"?}
POST /api/power-studio/set-capacitor {"bus": "b2", "mvar": 1}
POST /api/power-studio/set-base     {"mva"?, "kv"?}
POST /api/power-studio/example      {"example": "town"}
POST /api/power-studio/compute      {"loads"?, "capacitors"?, "lines"?, "base"?}: nothing saved
POST /api/power-studio/reset | /undo | /redo
GET  /api/power-studio/examples     the examples and each field's name, unit and limits
GET  /api/power-studio/events       server-sent events for edits made through this server
"""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, StreamingResponse

from electrical_engineer.power_studio import mcp_tools, state
from electrical_engineer.ui_server.studio_events import sse_stream

BASE = "/api/power-studio"


def _bad(exc: Exception, status: int = 400) -> JSONResponse:
    return JSONResponse({"ok": False, "error": str(exc)}, status_code=status)


def register_power_studio_routes(app: FastAPI, *, root: Path) -> None:
    def act(verb: str, session: str | None, limit: bool, args: dict, status: int = 400):
        try:
            return mcp_tools.run(verb, {**args, "session_id": session, "limit": limit}, author="human", root=root)
        except state.PowerStudioError as exc:
            return _bad(exc, status)

    @app.get(f"{BASE}/state")
    async def get_state(session: str | None = None, since: int | None = None, limit: bool = False):
        try:
            revision = state.load_state(session, root)["revision"]
        except state.PowerStudioError as exc:
            return _bad(exc)
        if since is not None and revision <= since:
            return {"revision": revision, "unchanged": True}
        return act("get_state", session, limit, {})

    def post(verb: str, path: str, status: int = 400) -> None:
        async def endpoint(request: Request, session: str | None = None, limit: bool = False):
            try:
                body = await request.json() if await request.body() else {}
            except ValueError:
                body = None
            if not isinstance(body, dict):
                return _bad(state.PowerStudioError("Send a JSON object."))
            body.pop("session_id", None)
            body.pop("limit", None)
            return act(verb, session, limit, body, status)

        app.add_api_route(f"{BASE}/{path}", endpoint, methods=["POST"], name=f"power_studio_{verb}")

    for verb in ("add_bus", "move_bus", "rename_bus", "remove_bus", "connect", "disconnect", "cut", "mend",
                 "set_load", "set_capacitor", "set_base", "compute", "reset"):
        post(verb, verb.replace("_", "-"))
    post("load_example", "example")
    post("undo", "undo", status=409)
    post("redo", "redo", status=409)

    @app.get(f"{BASE}/examples")
    async def examples():
        return {
            "examples": state.EXAMPLES,
            "fields": {k: dict(zip(("label", "unit", "min", "max"), v, strict=True)) for k, v in state.FIELDS.items()},
            "max_buses": state.MAX_BUSES,
        }

    @app.get(f"{BASE}/events")
    async def events(session: str | None = None):
        try:
            sid = state.session_key(session)
        except state.PowerStudioError as exc:
            return _bad(exc)
        return StreamingResponse(
            sse_stream(sid),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache, no-transform", "Connection": "keep-alive", "X-Accel-Buffering": "no"},
        )
