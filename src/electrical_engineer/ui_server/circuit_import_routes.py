"""POST /api/circuit-sandbox/import: a circuit file in, a drawing (and optionally a run) out."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse

from electrical_engineer.circuit.import_run import run_original
from electrical_engineer.circuit.spice_import import MAX_BYTES, CircuitImportError, import_circuit


def register(app: FastAPI, *, root: Path) -> None:
    @app.post("/api/circuit-sandbox/import", response_model=None)
    async def circuit_import(request: Request, name: str, run: bool = False) -> dict | JSONResponse:
        """The body is the file itself. Nothing is saved: the browser keeps the drawing."""
        # Another website can post text or a form here without asking, but not this content type.
        if request.headers.get("content-type", "").split(";")[0].strip() != "application/octet-stream":
            return JSONResponse({"ok": False, "error": "Send the file as application/octet-stream."}, status_code=415)
        data = b""
        async for chunk in request.stream():
            data += chunk
            if len(data) > MAX_BYTES:
                break  # import_circuit words the refusal

        def work() -> dict:
            report = import_circuit(data, name)
            return {**report, "run": run_original(report)} if run else report

        try:
            return await run_in_threadpool(work)
        except CircuitImportError as exc:
            return JSONResponse({"ok": False, "error": str(exc)}, status_code=400)
