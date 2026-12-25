"""What Circuit Studio is told about a run: which simulator, why it failed, whether it is current."""

from __future__ import annotations

import json
import math

import pytest
from fastapi.testclient import TestClient

from electrical_engineer.circuit import simulate_graph as sg
from electrical_engineer.circuit.graph import series_rlc_graph
from electrical_engineer.ui_server.app import create_app

GRAPH = series_rlc_graph(vin=10, r_ohm=10, l_h=0.01, c_f=1e-4)


def _fake_run(cir, run_dir, problem):
    """A finished run from some other simulator, with a peak the closed form would not give."""
    pts = [[t / 10, 12.5 if t == 40 else 10 * (1 - math.exp(-t / 10))] for t in range(201)]
    return {
        "ok": True,
        "tool": "ltspice",
        "value": 12.5,
        "t_peak_s": 0.004,
        "trace": {"vc_trace_ms": pts, "t_Vc_peak_s": 0.004, "Vc_peak_V": 12.5},
        "vectors": {"v(3)": pts},
    }


@pytest.fixture()
def simulator(monkeypatch):
    def use(available: bool):
        status = {"available": available, "backend": None, "reason": None if available else "ngspice not on PATH"}
        monkeypatch.setattr(sg, "simulator_status", lambda: status)
        monkeypatch.setattr(sg, "run_spice_netlist", _fake_run)

    return use


def test_missing_simulator_is_flagged_for_the_install_help(simulator, tmp_path) -> None:
    simulator(False)
    r = TestClient(create_app(tmp_path)).post("/api/circuit-sandbox/simulate", json={"graph": GRAPH})
    assert r.status_code == 503
    assert r.json()["skipped"] is True


def test_result_names_the_simulator_that_ran_and_uses_its_numbers(simulator, tmp_path) -> None:
    simulator(True)
    body = TestClient(create_app(tmp_path)).post("/api/circuit-sandbox/simulate", json={"graph": GRAPH}).json()
    assert body["engine"] == "ltspice"
    # Closed form gives 16.3 %; the simulated peak of 12.5 V on a 10 V step is 25 %.
    assert body["measurements"]["overshoot_pct"] == pytest.approx(25.0)
    # The fake run reports no settling time, so none is credited to it.
    assert body["measurements"]["settling_2pct_ms"] == 0


def test_saved_lab_result_goes_stale_when_the_circuit_changes(simulator, tmp_path) -> None:
    simulator(True)
    run = tmp_path / "runs" / "lab1"
    run.mkdir(parents=True)
    (run / "graph.json").write_text(json.dumps(GRAPH), encoding="utf-8")
    sg.simulate_graph(GRAPH, {"analysis": "tran", "kind": "series_rlc"}, run_dir=run)
    client = TestClient(create_app(tmp_path))
    assert client.get("/api/runs/lab1/lab").json()["lab_simulate"]["stale"] is False

    moved = json.loads(json.dumps(GRAPH))
    moved["nodes"][1]["x"] += 50
    (run / "graph.json").write_text(json.dumps(moved), encoding="utf-8")
    assert client.get("/api/runs/lab1/lab").json()["lab_simulate"]["stale"] is False

    moved["nodes"][1]["value"] = 47
    (run / "graph.json").write_text(json.dumps(moved), encoding="utf-8")
    assert client.get("/api/runs/lab1/lab").json()["lab_simulate"]["stale"] is True


def test_engine_list_goes_by_the_ngspice_program(monkeypatch, tmp_path) -> None:
    from electrical_engineer.engines import spice_runner

    def spice_row() -> dict:
        rows = TestClient(create_app(tmp_path)).get("/api/engines").json()["engines"]
        return next(r for r in rows if "SPICE" in r["name"])

    monkeypatch.setattr(spice_runner, "_pyspice_installed", lambda: False)
    monkeypatch.setattr(spice_runner, "_ngspice_executable", lambda: "/usr/bin/ngspice")
    assert spice_row()["available"] is True
    monkeypatch.setattr(spice_runner, "_pyspice_installed", lambda: True)
    monkeypatch.setattr(spice_runner, "_ngspice_executable", lambda: None)
    assert spice_row()["available"] is False
