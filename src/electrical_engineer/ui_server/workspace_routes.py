"""HTTP routes for Workspaces. They exist only when the desktop shell started this server.

The shell makes a random token, passes it in ``ARC_DESKTOP_TOKEN`` and gives it to its own window.
These routes read folders the student picked, so every request must carry the token: another web
page open in a browser can reach 127.0.0.1 but cannot know it.
"""

from __future__ import annotations

import hmac
import os
from pathlib import Path

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse

from electrical_engineer.workspaces import store
from electrical_engineer.workspaces.send import send
from electrical_engineer.workspaces.store import WorkspaceError
from electrical_engineer.workspaces.targets import TARGETS, suggest

TOKEN_ENV = "ARC_DESKTOP_TOKEN"
_MEDIA = {".pdf": "application/pdf", ".md": "text/plain; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".json": "text/plain; charset=utf-8"}


def register_workspace_routes(app: FastAPI, *, root: Path) -> None:
    token = os.environ.get(TOKEN_ENV, "")
    if not token:
        return

    def desktop_only(request: Request) -> None:
        given = request.headers.get("x-arc-desktop", "")
        if not hmac.compare_digest(given.encode(), token.encode()):
            raise HTTPException(status_code=403, detail="desktop only")

    api = APIRouter(prefix="/api/workspaces", dependencies=[Depends(desktop_only)])

    @app.exception_handler(WorkspaceError)
    async def workspace_error(_request: Request, exc: WorkspaceError) -> JSONResponse:
        return JSONResponse({"error": str(exc)}, status_code=400)

    @api.get("")
    def recent() -> dict:
        return {"workspaces": store.recent()}

    @api.post("")
    def bind(body: dict) -> dict:
        return {"workspace": store.bind(str(body.get("path") or ""))}

    @api.delete("/{workspace_id}")
    def forget(workspace_id: str) -> dict:
        store.forget(workspace_id)
        return {"ok": True}

    @api.get("/targets")
    def targets() -> dict:
        return {"targets": [t.public() for t in TARGETS]}

    @api.post("/suggest")
    def suggest_values(body: dict) -> dict:
        return suggest(str(body.get("text") or "")[:8000])

    @api.get("/{workspace_id}/files")
    def files(workspace_id: str, since: str = "") -> dict:
        out = store.list_files(store.root_of(workspace_id))
        return {"revision": since, "unchanged": True} if since == out["revision"] else out

    @api.get("/{workspace_id}/file")
    def file(workspace_id: str, path: str) -> FileResponse:
        found = store.resolve_file(store.root_of(workspace_id), path, set(_MEDIA))
        return FileResponse(found, media_type=_MEDIA[found.suffix.lower()], headers={"Cache-Control": "no-store"})

    @api.get("/{workspace_id}/sidecar")
    def sidecar(workspace_id: str, path: str) -> dict:
        return store.read_sidecar(store.resolve_file(store.root_of(workspace_id), path, {".pdf"}))

    @api.post("/{workspace_id}/send")
    def send_selection(workspace_id: str, body: dict) -> dict:
        try:
            return {"entry": send(store.root_of(workspace_id), body, cwd=root)}
        except OSError as exc:
            raise WorkspaceError(f"Arc could not write to this folder ({exc.strerror or exc}).") from exc

    app.include_router(api)
