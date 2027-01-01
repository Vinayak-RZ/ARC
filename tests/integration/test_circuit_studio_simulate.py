"""Circuit Studio's simulate route with a real ngspice, against hand formulas."""

from __future__ import annotations

import math

import pytest
from fastapi.testclient import TestClient

from electrical_engineer.circuit.graph import divider_graph, rc_lowpass_graph, series_rlc_graph
from electrical_engineer.engines import spice_runner as sr
from electrical_engineer.ui_server.app import create_app

pytestmark = pytest.mark.skipif(sr._ngspice_executable() is None, reason="ngspice is not installed")


@pytest.fixture()
def simulate(tmp_path):
    client = TestClient(create_app(tmp_path))
    return lambda graph: client.post("/api/circuit-sandbox/simulate", json={"graph": graph}).json()


@pytest.mark.parametrize(("r", "load"), [(10, 10), (10, 30), (2, 50)])
def test_load_across_the_capacitor(simulate, r, load) -> None:
    graph = series_rlc_graph(10, r, 0.01, 1e-4)
    graph["nodes"].append({"id": "r2", "type": "resistor", "refdes": "Load", "value": load})
    graph["edges"] += [{"id": "x1", "from": "c1.n1", "to": "r2.n1"}, {"id": "x2", "from": "r2.n2", "to": "c1.n2"}]
    m = simulate(graph)["measurements"]
    final = 10 * load / (r + load)
    a = (r / 0.01 + 1 / (load * 1e-4)) / 2
    w2 = (1 + r / load) / 1e-6
    assert a * a < w2  # it rings
    peak = final * (1 + math.exp(-math.pi * a / math.sqrt(w2 - a * a)))
    assert m["vc_peak_v"] == pytest.approx(peak, abs=5e-3)
    if a * 0.02 > 7:  # settled inside the 20 ms window
        assert m["final_v"] == pytest.approx(final, abs=5e-3)
        assert m["overshoot_pct"] == pytest.approx((peak / final - 1) * 100, abs=0.2)
    else:
        assert m["final_v"] is None
    assert "zeta" not in m  # the series formula does not apply here


def test_plain_series_rlc_still_matches(simulate) -> None:
    body = simulate(series_rlc_graph(10, 10, 0.01, 1e-4))
    m = body["measurements"]
    assert m["vc_peak_v"] == pytest.approx(10 * (1 + math.exp(-math.pi / math.sqrt(3))), abs=5e-3)
    assert m["t_peak_ms"] == pytest.approx(math.pi / math.sqrt(0.75), abs=0.01)
    assert m["final_v"] == pytest.approx(10, abs=5e-3)
    assert m["zeta"] == pytest.approx(0.5)
    assert body["headline"].startswith("Vc,peak = 11.630 V")


def parallel_rc() -> dict:
    """The studio's Parallel RC preset."""
    ends = [("vin.n1", "r1.n1"), ("vin.n1", "c1.n1"), ("r1.n2", "gnd.n1"), ("c1.n2", "gnd.n1"), ("vin.n2", "gnd.n1")]
    return {
        "nodes": [
            {"id": "vin", "type": "source_v", "refdes": "V1", "value": 10},
            {"id": "r1", "type": "resistor", "refdes": "R1", "value": 1000},
            {"id": "c1", "type": "capacitor", "refdes": "C1", "value": 1e-6},
            {"id": "gnd", "type": "ground"},
        ],
        "edges": [{"id": f"e{i}", "from": a, "to": b} for i, (a, b) in enumerate(ends)],
    }


def test_parallel_rc_preset_runs(simulate) -> None:
    body = simulate(parallel_rc())
    assert body["ok"], body
    assert body["measurements"]["probe_label"] == "V(c)"
    assert body["measurements"]["final_v"] == pytest.approx(10)
    current = next(t for t in body["traces"] if t["label"] == "I(R1)")
    assert current["points"][-1][1] == pytest.approx(0.01)


def test_circuit_without_a_capacitor_is_named_after_its_node(simulate) -> None:
    body = simulate(divider_graph(10, 1000, 3000))
    assert body["measurements"]["probe_label"] == "V(2)"
    assert body["measurements"]["vc_peak_v"] == pytest.approx(7.5)
    shown = [t["label"] for t in body["traces"] if t["defaultVisible"]]
    assert shown == ["V(2)"]


def test_slow_circuit_has_no_final_value_yet(simulate) -> None:
    body = simulate(rc_lowpass_graph(5, 1e6, 1e-6))
    assert body["ok"] and body["measurements"]["final_v"] is None
    assert "not settled" in body["headline"]


def test_rc_settling_time(simulate) -> None:
    m = simulate(rc_lowpass_graph(5, 1000, 1e-6))["measurements"]
    assert m["settling_2pct_ms"] == pytest.approx(math.log(50), abs=0.01)


def test_one_change_is_one_run(simulate, monkeypatch) -> None:
    from electrical_engineer.engines import spice_process

    started = []
    real = spice_process.run_decks
    monkeypatch.setattr(spice_process, "run_decks", lambda *a, **k: started.append(1) or real(*a, **k))
    monkeypatch.setattr(sr, "_run_ngspice", lambda deck: pytest.fail("a second run"))
    body = simulate(rc_lowpass_graph(5, 1000, 1e-6))
    assert body["ok"] and len(started) == 1
    assert body["sim"]["unchecked"] and "One run" in body["sim"]["unchecked_reason"]


def test_fast_ringing_is_bounded_and_keeps_its_peak(tmp_path) -> None:
    """10 ohm, 1 mH, 10 nF once took 15 s and answered with 8 MB."""
    graph = series_rlc_graph(10, 10, 1e-3, 1e-8)
    r = TestClient(create_app(tmp_path)).post("/api/circuit-sandbox/simulate", json={"graph": graph})
    m = r.json()["measurements"]
    zeta = 5 * math.sqrt(1e-8 / 1e-3)
    assert m["vc_peak_v"] == pytest.approx(10 * (1 + math.exp(-math.pi * zeta / math.sqrt(1 - zeta**2))), rel=5e-3)
    assert len(r.content) < 1_500_000
