"""Reading a Signals workspace writes nothing, and its export stays in the project's runs folder."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from electrical_engineer.signals_studio import state as state_mod
from electrical_engineer.signals_studio.mcp_tools import handle_tool
from electrical_engineer.ui_server.app import create_app


def _files(root: Path) -> set[str]:
    return {p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file()}


@pytest.fixture
def client(tmp_path: Path) -> TestClient:
    (tmp_path / "proj").mkdir()
    return TestClient(create_app(tmp_path / "proj"), raise_server_exceptions=False)


def test_get_creates_no_files_and_the_first_edit_does(client: TestClient, tmp_path: Path) -> None:
    before = _files(tmp_path)
    fresh = client.get("/api/signals/state", params={"workspace": "new"}).json()
    assert fresh["workspace"] == "new" and fresh["views"]
    for url in ("state", "workspaces", "readouts", "readouts?workspace=new", "export/state.json?workspace=new"):
        client.get(f"/api/signals/{url}")
    assert _files(tmp_path) == before
    assert not list((tmp_path / "proj").rglob("exports")) and not list((tmp_path / "proj").rglob("results"))
    listed = client.get("/api/signals/workspaces").json()["workspaces"]
    assert [w["workspace"] for w in listed] == ["default"]

    edited = client.put("/api/signals/state?workspace=new", json={"view": "sampling", "params": {"f": 7}}).json()
    assert edited["revision"] == fresh["revision"] + 1 and edited["can_undo"] is True
    assert any(f.endswith("sg-new.json") for f in _files(tmp_path))
    assert client.get("/api/signals/state?workspace=new").json()["views"]["sampling"]["f"] == 7


@pytest.mark.parametrize("rid", ["../../victim", "..", "..\\..\\victim", "<abs>"])
def test_stored_run_binding_cannot_send_an_export_outside(client: TestClient, tmp_path: Path, rid: str) -> None:
    root = tmp_path / "proj"
    rid = rid.replace("<abs>", str(tmp_path / "victim"))
    state_mod.open_workspace("shared", root=root)
    stored = state_mod.STORE.path("sg-shared", root)
    payload = json.loads(stored.read_text(encoding="utf-8"))
    stored.write_text(json.dumps({**payload, "run_binding": {"run_id": rid}}), encoding="utf-8")
    before = _files(tmp_path)
    assert client.post("/api/signals/export?workspace=shared", json={"view": "sampling"}).status_code == 400
    assert client.get("/api/signals/export/state.json?workspace=shared").status_code == 400
    with pytest.raises(ValueError, match="invalid id"):
        handle_tool("signals_studio_export", {"workspace": "shared", "view": "sampling"}, root=root)
    assert _files(tmp_path) == before and not (tmp_path / "victim").exists()


def test_events_refuses_a_bad_workspace_name(client: TestClient) -> None:
    assert client.get("/api/signals/events", params={"workspace": "../x"}).status_code == 400
