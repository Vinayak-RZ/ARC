"""HTTP routes for the Machines Studio page. Every route takes ``?session=`` (default: the shared one).

GET  /api/machines-studio/state      state plus results (``since=<revision>`` skips unchanged, ``curve=true`` adds the curve)
PUT  /api/machines-studio/state      a student's edit: any settings, e.g. {"load_nm": 80}. ``author_before`` says who edited last
POST /api/machines-studio/example    {"example": "460v_60hz"}
POST /api/machines-studio/compute    results for trial settings, nothing saved
POST /api/machines-studio/reset | /undo | /redo
GET  /api/machines-studio/examples   the example motors and each setting's name, unit and limits
GET  /api/machines-studio/events     server-sent events for edits made through this server
"""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, StreamingResponse

from electrical_engineer.machines_studio import mcp_tools, state
from electrical_engineer.ui_server.studio_events import sse_stream

BASE = "/api/machines-studio"


def _bad(exc: Exception, status: int = 400) -> JSONResponse:
    return JSONResponse({"ok": False, "error": str(exc)}, status_code=status)


def register_machines_studio_routes(app: FastAPI, *, root: Path) -> None:
    def act(verb: str, session: str | None, args: dict | None = None, status: int = 400, curve: bool = False):
        try:
            before = {"author_before": state.load_state(session, root)["last_author"]} if verb == "set" else {}
            return {**mcp_tools.run(verb, {**(args or {}), "session_id": session}, author="human", curve=curve, root=root), **before}
        except state.MachinesStudioError as exc:
            return _bad(exc, status)

    async def body_of(request: Request) -> dict:
        try:
            body = await request.json() if await request.body() else {}
        except ValueError:
            body = None
        if not isinstance(body, dict):
            raise state.MachinesStudioError("Send a JSON object.")
        body.pop("session_id", None)
        return body

    @app.get(f"{BASE}/state")
    async def get_state(session: str | None = None, since: int | None = None, curve: bool = False):
        try:
            revision = state.load_state(session, root)["revision"]
        except state.MachinesStudioError as exc:
            return _bad(exc)
        if revision == since:  # a lower one means that the saved file was removed and the motor starts again
            return {"revision": revision, "unchanged": True}
        return act("get_state", session, curve=curve)

    def post(verb: str, path: str, method: str = "POST", status: int = 400) -> None:
        async def endpoint(request: Request, session: str | None = None):
            try:
                body = await body_of(request)
            except state.MachinesStudioError as exc:
                return _bad(exc)
            return act(verb, session, body, status)

        app.add_api_route(f"{BASE}/{path}", endpoint, methods=[method], name=f"machines_studio_{verb}")

    post("set", "state", "PUT")
    post("load_example", "example")
    post("compute", "compute")
    post("reset", "reset")
    post("undo", "undo", status=409)
    post("redo", "redo", status=409)

    @app.get(f"{BASE}/examples")
    async def examples():
        fields = {**state.MOTOR_FIELDS, **state.OTHER_FIELDS}
        return {
            "examples": state.EXAMPLES,
            "fields": {k: dict(zip(("label", "unit", "min", "max"), v, strict=True)) for k, v in fields.items()},
        }

    @app.get(f"{BASE}/events")
    async def events(session: str | None = None):
        try:
            sid = state.session_key(session)
        except state.MachinesStudioError as exc:
            return _bad(exc)
        return StreamingResponse(
            sse_stream(sid),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache, no-transform", "Connection": "keep-alive", "X-Accel-Buffering": "no"},
        )
