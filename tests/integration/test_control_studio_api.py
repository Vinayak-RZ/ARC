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


def test_plots_are_drawn_when_asked_for_and_match_the_numbers(tmp_path, monkeypatch) -> None:
    """Simulate drew ten pictures before it answered. The page shows one."""
    from electrical_engineer.ui_server import studio_routes

    drawn = []
    real = studio_routes.analyze_mod.draw_plot
    monkeypatch.setattr(studio_routes.analyze_mod, "draw_plot", lambda d, name, theme, run_dir: drawn.append((d["title"], name, theme)) or real(d, name, theme, run_dir))
    client = TestClient(create_app(root=tmp_path))
    session = client.post("/api/control-studio/sessions", json={"golden": "pid_dc_motor"}).json()
    base = f"/api/control-studio/sessions/{session['session_id']}"
    assert client.get(f"{base}/plot/bode").status_code == 404  # nothing simulated yet
    assert client.post(f"{base}/simulate").json()["ok"] is True
    assert drawn == []
    first = client.get(f"{base}/plot/bode?theme=dark")
    assert first.headers["content-type"] == "image/png"
    assert first.content.startswith(b"\x89PNG")
    assert client.get(f"{base}/plot/bode?theme=dark").content == first.content
    assert [d[1:] for d in drawn] == [("bode", "dark")]

    # An edit without a new run leaves the old numbers on the page, so its plots stay those of the old diagram.
    diagram = client.get(base).json()["diagram"]
    old_title = drawn[0][0]
    assert client.put(f"{base}/diagram", json={"diagram": {**diagram, "title": "edited"}, "author": "human"}).status_code == 200
    client.get(f"{base}/plot/nyquist")
    assert drawn[-1] == (old_title, "nyquist", "light")
    client.post(f"{base}/simulate")
    client.get(f"{base}/plot/nyquist")
    assert drawn[-1] == ("edited", "nyquist", "light")
    for name in ("step", "impulse"):
        assert client.get(f"{base}/plot/{name}").content.startswith(b"\x89PNG")
    for name in ("nope", "..%2f..%2fsummary"):
        assert client.get(f"{base}/plot/{name}").status_code == 404
