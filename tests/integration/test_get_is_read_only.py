"""No GET creates a file or a folder, whatever the project looks like."""

from __future__ import annotations

import re
from pathlib import Path

from fastapi.testclient import TestClient

from electrical_engineer.ui_server.app import create_app


def test_no_get_route_writes(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.delenv("EE_CORPUS_DIR", raising=False)
    monkeypatch.chdir(tmp_path)
    client = TestClient(create_app(tmp_path), raise_server_exceptions=False)
    paths = [p for p, ops in client.get("/openapi.json").json()["paths"].items() if "get" in ops]
    assert len(paths) > 25
    for path in paths:
        if path.endswith("/events"):  # an endless stream
            continue
        client.get(re.sub(r"\{[^}]*\}", "x", path))
        assert not list(tmp_path.rglob("*")), path


def test_first_write_creates_what_it_needs(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.delenv("EE_CORPUS_DIR", raising=False)
    client = TestClient(create_app(tmp_path))
    assert client.put("/api/signals/state", json={"view": "sampling", "params": {"f": 7}}).status_code == 200
    assert client.post("/api/signals/results", json={"view": "sampling", "revision": 1}).json() == {"ok": True}
    for studio in ("control-studio", "digital-studio"):
        assert client.post(f"/api/{studio}/sessions", json={}).json()["session_id"]
    q = {"rights": "yes", "filename": "a.md"}
    assert client.post("/api/rag/upload", params=q, content=b"Ohm").status_code == 200
