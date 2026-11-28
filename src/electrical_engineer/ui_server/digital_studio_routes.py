"""HTTP routes for Digital Studio sessions."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.responses import StreamingResponse

from electrical_engineer.digital_studio import session as session_mod
from electrical_engineer.digital_studio.goldens import GOLDEN_TEMPLATES
from electrical_engineer.digital_studio.library import PALETTE, PALETTE_GROUPS
from electrical_engineer.digital_studio.minimize import minimize_diagram
from electrical_engineer.digital_studio.schema import StudioError
from electrical_engineer.digital_studio.simulate import simulate_sequence
from electrical_engineer.digital_studio.sync import fsm_from_table, table_from_fsm
from electrical_engineer.digital_studio.validate import validate
from electrical_engineer.ui_server.studio_events import sse_stream


def register_digital_studio_routes(app: FastAPI, *, root: Path) -> None:
    @app.get("/api/digital-studio/palette")
    def ds_palette() -> dict:
        return {"palette": PALETTE, "groups": PALETTE_GROUPS, "templates": GOLDEN_TEMPLATES}

    @app.get("/api/digital-studio/sessions")
    def ds_list() -> dict:
        return {"sessions": session_mod.list_sessions(root)}

    @app.post("/api/digital-studio/sessions")
    async def ds_create(request: Request) -> dict:
        body = await request.json()
        if not isinstance(body, dict):
            return JSONResponse({"error": "body must be object"}, status_code=400)
        golden = body.get("golden")
        title = str(body.get("title") or "Digital Studio")
        seed = str(golden) if golden else None
        try:
            return session_mod.create_session(title, root, golden=seed)
        except StudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)

    @app.get("/api/digital-studio/sessions/{session_id}")
    def ds_get(session_id: str) -> dict:
        try:
            return session_mod.load_session(session_id, root=root)
        except StudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=404)

    @app.put("/api/digital-studio/sessions/{session_id}/diagram")
    async def ds_put_diagram(session_id: str, request: Request) -> dict:
        body = await request.json()
        if not isinstance(body, dict):
            return JSONResponse({"error": "body must be object"}, status_code=400)
        author = str(body.get("author") or "human")
        op = str(body.get("op") or "edit")
        target = body.get("target")
        detail = body.get("detail") if isinstance(body.get("detail"), dict) else None
        diagram = body.get("diagram") or body
        sync = str((diagram.get("meta") or {}).get("sync") or "from_fsm")
        try:
            if sync == "from_table":
                diagram = fsm_from_table(diagram)
            elif sync == "from_fsm":
                diagram = table_from_fsm(diagram)
            return session_mod.apply_diagram(
                session_id,
                diagram,
                author=author,
                op=op,
                target=str(target) if target is not None else None,
                detail=detail,
                root=root,
                auto_sync_table=False,
            )
        except StudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)

    @app.post("/api/digital-studio/sessions/{session_id}/undo")
    async def ds_undo(session_id: str, request: Request) -> dict:
        body = {}
        try:
            body = await request.json()
        except Exception:  # noqa: BLE001
            body = {}
        author = str(body.get("author") or "human") if isinstance(body, dict) else "human"
        try:
            return session_mod.undo(session_id, author=author, root=root)
        except StudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)

    @app.post("/api/digital-studio/sessions/{session_id}/redo")
    async def ds_redo(session_id: str, request: Request) -> dict:
        try:
            return session_mod.redo(session_id, root=root)
        except StudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)

    @app.post("/api/digital-studio/sessions/{session_id}/validate")
    def ds_validate(session_id: str) -> dict:
        try:
            payload = session_mod.load_session(session_id, root)
            return validate(payload["diagram"])
        except StudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=404)

    @app.post("/api/digital-studio/sessions/{session_id}/minimize")
    def ds_minimize(session_id: str) -> dict:
        try:
            payload = session_mod.load_session(session_id, root)
            return minimize_diagram(payload["diagram"])
        except StudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)

    @app.post("/api/digital-studio/sessions/{session_id}/simulate")
    async def ds_simulate(session_id: str, request: Request) -> dict:
        try:
            body = {}
            try:
                body = await request.json()
            except Exception:  # noqa: BLE001
                body = {}
            payload = session_mod.load_session(session_id, root)
            input_string = str(body.get("input_string") or payload["diagram"].get("meta", {}).get("sim_example") or "")
            result = simulate_sequence(payload["diagram"], input_string)
            if result.get("ok"):
                session_mod.store_sim_result(session_id, result, root=root)
            result["revision"] = payload.get("revision")
            result["results_stale"] = False
            return result
        except StudioError as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)

    @app.get("/api/digital-studio/sessions/{session_id}/events")
    async def ds_events(session_id: str) -> StreamingResponse:
        return StreamingResponse(sse_stream(session_id), media_type="text/event-stream")
