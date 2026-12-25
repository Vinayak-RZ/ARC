"""A body of the wrong type gets a plain 400, never a server error."""

from __future__ import annotations

import importlib
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from electrical_engineer.ui_server.app import create_app


@pytest.fixture
def client(tmp_path: Path) -> TestClient:
    return TestClient(create_app(tmp_path), raise_server_exceptions=False)


ROUTES = (
    ("POST", "/api/problems"),
    ("POST", "/api/rag/query"),
    ("POST", "/api/rag/tag"),
    ("PUT", "/api/signals/state"),
    ("POST", "/api/signals/results"),
    ("POST", "/api/signals/reset"),
    ("POST", "/api/signals/check"),
    ("POST", "/api/circuit-sandbox/simulate"),
    ("PUT", "/api/runs/r1/graph"),
    ("POST", "/api/control-studio/sessions"),
    ("PUT", "/api/control-studio/sessions/{control}/diagram"),
    ("POST", "/api/control-studio/sessions/{control}/notes"),
    ("POST", "/api/digital-studio/sessions"),
    ("PUT", "/api/digital-studio/sessions/{digital}/diagram"),
    ("POST", "/api/syllabus/rectifier"),
)


def _sessions(client: TestClient) -> dict[str, str]:
    return {
        k: client.post(f"/api/{k}-studio/sessions", json={}).json()["session_id"]
        for k in ("control", "digital")
    }


@pytest.mark.parametrize("raw", [b"{bad", b"\xff\xfe", b"[1]", b'"text"', b"5"])
def test_body_that_is_not_an_object(client: TestClient, raw: bytes) -> None:
    ids = _sessions(client)
    for method, url in ROUTES:
        r = client.request(method, url.format(**ids), content=raw)
        assert r.status_code == 400, (url, r.status_code, r.text)
        assert isinstance(r.json()["error"], str), url


def test_undo_with_a_broken_body(client: TestClient) -> None:
    url = f"/api/control-studio/sessions/{_sessions(client)['control']}/undo"
    assert client.post(url, content=b"{bad").status_code == 400


@pytest.mark.parametrize(
    ("method", "url", "body"),
    [
        ("PUT", "/api/digital-studio/sessions/{digital}/diagram", {"diagram": [1]}),
        ("PUT", "/api/digital-studio/sessions/{digital}/diagram", {"diagram": {"meta": 5}}),
        ("PUT", "/api/digital-studio/sessions/{digital}/diagram", {"diagram": {"inputs": 5}}),
        ("POST", "/api/digital-studio/sessions/{digital}/simulate", [1]),
        ("POST", "/api/circuit-sandbox/simulate", {"graph": {"nodes": [], "edges": []}, "t_stop": "x"}),
        ("POST", "/api/syllabus/digital", {"gates": -1}),
    ],
)
def test_field_of_the_wrong_type(client: TestClient, method: str, url: str, body: object) -> None:
    r = client.request(method, url.format(**_sessions(client)), json=body)
    assert r.status_code == 400, r.text
    assert r.json()["error"]


def test_unusable_signal_checks_are_unchecked(client: TestClient) -> None:
    checks = [{"solver": [1]}, {"solver": "convolution", "key": [1]}, {"solver": "convolution", "rel_tol": "x"}]
    r = client.post("/api/signals/check", json={"checks": checks})
    assert r.status_code == 200
    assert [c["status"] for c in r.json()["checks"]] == ["unchecked"] * 3


def test_a_fault_in_the_server_is_not_blamed_on_the_body(client: TestClient, monkeypatch) -> None:
    def broken(*_args: object, **_kw: object) -> dict:
        raise TypeError("bug")

    module = importlib.import_module("electrical_engineer.rag.retrieve")
    monkeypatch.setattr(module, "retrieve", broken)
    assert client.post("/api/rag/query", json={"query": "ohm"}).status_code == 500
