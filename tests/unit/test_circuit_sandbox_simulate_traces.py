"""Circuit Studio simulate always returns named traces for the waveform dock."""

from __future__ import annotations

from fastapi.testclient import TestClient

from electrical_engineer.ui_server.app import create_app


def _rc_lowpass_graph() -> dict:
    return {
        "schema": "arc.circuit.v1",
        "nodes": [
            {"id": "vin", "type": "source_v", "refdes": "V1", "value": 5, "unit": "V", "x": 40, "y": 100, "rot": 0},
            {"id": "r1", "type": "resistor", "refdes": "R1", "value": 1000, "unit": "ohm", "x": 200, "y": 40, "rot": 0},
            {"id": "c1", "type": "capacitor", "refdes": "C1", "value": 1e-6, "unit": "F", "x": 360, "y": 120, "rot": 90},
            {"id": "gnd", "type": "ground", "refdes": "Gnd", "value": 0, "unit": "", "x": 40, "y": 220, "rot": 0},
        ],
        "edges": [
            {"id": "e1", "from": "vin.n1", "to": "r1.n1"},
            {"id": "e2", "from": "r1.n2", "to": "c1.n1"},
            {"id": "e3", "from": "c1.n2", "to": "gnd.n1"},
            {"id": "e4", "from": "vin.n2", "to": "gnd.n1"},
        ],
    }


def test_non_series_rlc_simulate_returns_traces() -> None:
    client = TestClient(create_app())
    r = client.post("/api/circuit-sandbox/simulate", json={"graph": _rc_lowpass_graph()})
    if r.status_code == 503:
        return  # ngspice not installed in this environment
    assert r.status_code == 200
    body = r.json()
    assert body.get("ok") is True
    traces = body.get("traces") or []
    assert traces, "waveform dock requires named traces even for RC (non series-RLC)"
    assert any(t.get("id") == "vc" for t in traces)
    assert body.get("cir")
    assert body.get("t_end_ms", 0) > 0
