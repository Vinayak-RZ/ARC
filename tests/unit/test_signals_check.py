"""Signals Studio readout check: a number is verified only when solvers.signals agrees."""

import math

from fastapi.testclient import TestClient

from electrical_engineer.ui_server.app import create_app


def _check(client, *checks):
    res = client.post("/api/signals/check", json={"checks": list(checks)})
    assert res.status_code == 200
    return {c["id"]: c for c in res.json()["checks"]}


def test_agreeing_numbers_are_verified_and_others_unchecked(tmp_path):
    client = TestClient(create_app(tmp_path))
    out = _check(
        client,
        {"id": "y", "solver": "dt_convolution", "params": {"x": [1, 2, 3], "h": [1, 1]}, "key": "y", "value": [1, 3, 5, 3]},
        {"id": "alias", "solver": "sampling_alias", "params": {"f_signal_hz": 100, "fs_hz": 80}, "value": 20},
        {"id": "ok", "solver": "sampling_alias", "params": {"f_signal_hz": 100, "fs_hz": 80}, "key": "nyquist_ok", "value": False},
        {
            "id": "f1",
            "solver": "laplace_inverse_pf",
            "params": {"num": [1], "den": [1, 3, 2], "t_eval": 1.0},
            "value": math.exp(-1) - math.exp(-2),
        },
        {"id": "poles", "solver": "laplace_inverse_pf", "params": {"num": [1], "den": [1, 3, 2]}, "key": "poles"},
        {"id": "wrong", "solver": "sampling_alias", "params": {"f_signal_hz": 100, "fs_hz": 80}, "value": 25},
        {"id": "bad", "solver": "dft_spectrum", "params": {"samples": [1], "fs_hz": 8}, "value": 0},
        {"id": "nope", "solver": "load_flow_json", "params": {}, "value": 1},
    )
    for verified in ("y", "alias", "ok", "f1"):
        assert out[verified]["status"] == "verified", out[verified]
    assert sorted(out["poles"]["value"]) == [[-2.0, 0.0], [-1.0, 0.0]]
    assert out["poles"]["status"] == "unchecked"
    assert out["wrong"] == {**out["wrong"], "status": "unchecked", "value": 20.0}
    assert out["bad"]["status"] == "unchecked" and "at least 2" in out["bad"]["reason"]
    assert out["nope"]["status"] == "unchecked" and "unknown" in out["nope"]["reason"]


def test_rejects_malformed_bodies(tmp_path):
    client = TestClient(create_app(tmp_path))
    assert client.post("/api/signals/check", json=[1]).status_code == 400
    assert client.post("/api/signals/check", json={"checks": [{}] * 33}).status_code == 400
