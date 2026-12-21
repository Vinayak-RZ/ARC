"""HTTP routes for the studio page. Same functions as the MCP tools; mounted from the registry."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from . import session
from .compute import compute
from .schema import StudioError


def register_example_studio_routes(app: FastAPI, *, root: Path) -> None:
    @app.post("/api/example-studio/sessions")
    def create(body: dict | None = None) -> dict:
        return session.create_session(str((body or {}).get("title") or "Untitled"), author="human", root=root)

    @app.put("/api/example-studio/sessions/{session_id}")
    async def set_values(session_id: str, request: Request):
        try:
            return session.set_values(session_id, await request.json(), author="human", root=root)
        except StudioError as exc:
            return JSONResponse({"ok": False, "error": str(exc)}, status_code=400)

    @app.get("/api/example-studio/sessions/{session_id}/compute")
    def compute_session(session_id: str) -> dict:
        d = session.STORE.load(session_id, root=root)["diagram"]
        return compute(d["r_ohm"], d["c_farad"])
