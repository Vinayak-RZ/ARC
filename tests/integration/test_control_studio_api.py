from fastapi.testclient import TestClient

from electrical_engineer.control_studio.goldens import GOLDENS
from electrical_engineer.ui_server.app import create_app


def test_studio_api_smoke(tmp_path) -> None:
    client = TestClient(create_app(root=tmp_path))
    pal = client.get("/api/control-studio/palette")
    assert pal.status_code == 200
    assert "palette" in pal.json()
    created = client.post("/api/control-studio/sessions", json={"title": "test", "seed_golden": False})
    assert created.status_code == 200
    sid = created.json()["session_id"]
    diagram = GOLDENS["unity_first_order"]()
    put = client.put(f"/api/control-studio/sessions/{sid}/diagram", json={"diagram": diagram, "author": "human"})
    assert put.status_code == 200
    val = client.post(f"/api/control-studio/sessions/{sid}/validate")
    assert val.status_code == 200
    assert val.json().get("ok") is True


def test_run_summary_says_when_a_result_is_unchecked(tmp_path) -> None:
    """The run list showed every Control Studio result as checked, even one a linear model cannot answer."""
    import json

    client = TestClient(create_app(root=tmp_path))
    for middle, unchecked in (({"type": "gain", "params": {"k": 2}}, False), ({"type": "saturation", "params": {}}, True)):
        sid = client.post("/api/control-studio/sessions", json={"title": "t", "seed_golden": False}).json()["session_id"]
        diagram = GOLDENS["unity_first_order"]()
        wire = next(w for w in diagram["wires"] if w["to"].startswith("y") or w["to"].startswith("scope"))
        diagram["blocks"].append({"id": "mid", "x": 0, "y": 0, **middle})
        diagram["wires"].append({"id": "extra", "from": "mid:out", "to": wire["to"]})
        wire["to"] = "mid:in"
        client.put(f"/api/control-studio/sessions/{sid}/diagram", json={"diagram": diagram, "author": "human"})
        out = client.post(f"/api/control-studio/sessions/{sid}/simulate", json={}).json()
        summary = json.loads((tmp_path / "runs" / sid / "summary.json").read_text(encoding="utf-8"))
        assert (out.get("unchecked"), summary["unchecked"]) == (unchecked, unchecked), out.get("error")


def test_simulate_analyses_once_and_leaves_the_server_free(tmp_path, monkeypatch) -> None:
    """Simulating used to analyse twice on the event loop, so every other request waited for it."""
    import asyncio
    import threading

    from electrical_engineer.ui_server import studio_routes

    calls = []
    real = studio_routes.analyze_mod.analyze

    def spy(*args, **kwargs):
        try:
            asyncio.get_running_loop()
            on_loop = True
        except RuntimeError:
            on_loop = False
        calls.append((on_loop, threading.current_thread().name))
        return real(*args, **kwargs)

    monkeypatch.setattr(studio_routes.analyze_mod, "analyze", spy)
    client = TestClient(create_app(root=tmp_path))
    sid = client.post("/api/control-studio/sessions", json={"golden": "pid_dc_motor"}).json()["session_id"]
    out = client.post(f"/api/control-studio/sessions/{sid}/simulate").json()
    assert out["ok"] is True
    assert out["phase_margin_deg"] == out["analyze"]["phase_margin_deg"]
    assert len(calls) == 1
    assert calls[0][0] is False
