"""Pages stay quick with many saved problems: the workflows folder is looked up once, not once per problem."""

import json

import pytest
from fastapi.testclient import TestClient

from electrical_engineer import catalog
from electrical_engineer.ui_server.app import create_app


@pytest.mark.parametrize("path", ["/api/runs", "/api/learn/achievements"])
def test_the_workflows_folder_is_not_searched_for_every_problem(path, tmp_path, monkeypatch):
    monkeypatch.setenv("EE_NO_SEED", "1")
    for n in range(30):
        d = tmp_path / "runs" / f"r{n}"
        d.mkdir(parents=True)
        (d / "summary.json").write_text(json.dumps({"recipe_id": "resonance-study", "title": "t", "unchecked": False}), encoding="utf-8")
    client = TestClient(create_app(tmp_path))
    calls = []
    real = catalog.workflows_root
    monkeypatch.setattr(catalog, "workflows_root", lambda cwd=None: calls.append(1) or real(cwd))
    body = client.get(path).json()
    assert len(calls) <= 5
    if path == "/api/runs":
        assert {r["subject"] for r in body["runs"]} == {"Circuits"}
    else:
        assert any(a["unlocked_at"] and "circuits" in a["id"] for a in body["achievements"])
