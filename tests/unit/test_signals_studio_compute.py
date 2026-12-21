"""Signals Studio on the server: headless readouts, goldens, parity with the browser, undo/redo, export, typed H(s)."""

from __future__ import annotations

import json
import math
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from electrical_engineer.signals_studio import compute, parity
from electrical_engineer.signals_studio import state as state_mod
from electrical_engineer.signals_studio.mcp_tools import handle_tool
from electrical_engineer.signals_studio.schema import (
    DEFAULTS,
    EXAMPLES,
    VIEWS,
    SignalsStudioError,
    parse_h,
)

ROOT = Path(__file__).resolve().parents[2]


def call(root, name, **args):
    return handle_tool(name, args, root=root)


def value(view: str, params: dict, rid: str):
    return next(r for r in compute.readouts(view, params) if r["id"] == rid)


# --- Parity with the browser -----------------------------------------------------------------


def _close(got, want, path=""):
    if isinstance(want, dict):
        for k, v in want.items():
            _close(got[k], v, f"{path}.{k}")
    elif isinstance(want, list):
        assert len(got) == len(want), path
        for i, (g, w) in enumerate(zip(got, want)):
            _close(g, w, f"{path}[{i}]")
    else:
        assert math.isclose(got, want, rel_tol=1e-9, abs_tol=1e-12), f"{path}: {got} != {want}"


def test_python_port_matches_the_frozen_parity_cases():
    """parity.json is also checked by ui/src/studio-engine/signals/parity.test.js against the browser's JS."""
    frozen = json.loads((ROOT / "ui" / "src" / "studio-engine" / "signals" / "parity.json").read_text(encoding="utf-8"))
    _close(parity.cases(), frozen)


# --- Goldens: textbook answers ----------------------------------------------------------------


def test_golden_convolutions():
    # rect * exp: y(0.5) = 1 − e^(−1)
    assert value("convolution", {}, "y")["value"] == pytest.approx(1 - math.exp(-1), rel=1e-4)
    # e^(−t)u(t) * e^(−2t)u(t) = (e^(−t) − e^(−2t))u(t)
    ex = EXAMPLES["convolution"]["exp_t_conv_exp_2t"]["params"]
    assert value("convolution", ex, "y")["value"] == pytest.approx(math.exp(-1) - math.exp(-2), rel=1e-3)
    # rect * rect = Λ: peak 1 at t = 0; area ∫x·∫h = 1
    rr = EXAMPLES["convolution"]["rect_conv_rect"]["params"]
    assert value("convolution", rr, "y")["value"] == pytest.approx(1.0, rel=1e-3)
    dt = {"mode": "dt", "x_values": [1, 2, 3], "h_values": [1, 1, 1], "n": 2}
    seq = value("convolution", dt, "yseq")
    assert seq["value"] == [1, 3, 6, 5, 3] and seq["status"] == "verified"
    assert value("convolution", dt, "yn")["value"] == 6


def test_golden_fourier_series():
    sq = compute.readouts("series", {"wave": "square", "amp": 1, "N": 9})
    c1 = next(r for r in sq if r["id"] == "c1")
    assert c1["value"] == pytest.approx(4 / math.pi, rel=1e-4) and c1["status"] == "verified"
    a0 = value("series", {"wave": "half_rect_sine"}, "a0")
    assert a0["value"] == pytest.approx(1 / math.pi, rel=1e-6) and a0["status"] == "verified"
    # A typed wave has no solver: it must say unchecked, not verified.
    assert value("series", {"wave": "custom", "expr": "exp(-t/2)", "T": math.pi}, "c1")["status"] == "unchecked"
    h1 = value("series", {"system": "lowpass", "cutoff": 1.0, "T": 1.0}, "h1")
    assert h1["value"] == pytest.approx(1 / math.sqrt(2), rel=1e-9)


def test_golden_transform_and_parseval():
    rs = {r["id"]: r for r in compute.readouts("transform", {"signal": {"shape": "rect", "width": 2.0}})}
    assert rs["x0"]["value"] == pytest.approx(2.0)  # ∫ rect(t/2) dt
    assert rs["et"]["value"] == pytest.approx(2.0, rel=1e-3)
    assert rs["ef"]["value"] == pytest.approx(rs["et"]["value"], rel=1e-2)  # Parseval
    assert rs["dft"]["status"] == "verified"


def test_golden_laplace():
    # 1/(s+2) ↔ e^(−2t)u(t)
    out = {r["id"]: r for r in compute.readouts("laplace", {"roots": [{"kind": "pole", "re": -2.0, "im": 0.0}], "t": 1.0})}
    assert out["h"]["value"] == pytest.approx(math.exp(-2), rel=1e-9) and out["h"]["status"] == "verified"
    assert out["dc"]["value"] == pytest.approx(0.5)
    assert out["stability"]["value"] == "stable"
    # ζ = 0.5 second order: overshoot e^(−πζ/√(1−ζ²)) ≈ 16.3 %
    os_ = value("laplace", {}, "os")["value"]
    assert os_ == pytest.approx(100 * math.exp(-math.pi * 0.5 / math.sqrt(0.75)), rel=1e-2)
    unstable = {r["id"]: r for r in compute.readouts("laplace", {"roots": [{"kind": "pole", "re": 0.5, "im": 0.0}]})}
    assert unstable["stability"]["value"] == "unstable" and unstable["fv"]["value"] is None


def test_golden_sampling_filters_discrete():
    s = {r["id"]: r for r in compute.readouts("sampling", {"f": 7, "fs": 10})}
    assert s["alias"]["value"] == pytest.approx(3) and s["alias"]["status"] == "verified"
    assert s["ok"]["value"] is False and s["ok"]["status"] == "verified"
    assert value("sampling", {"f": 3, "fs": 20}, "err")["value"] < 1e-9  # ideal reconstruction above Nyquist
    f = {r["id"]: r for r in compute.readouts("filters", {"delay": 4.0, "length": 8.0})}
    assert f["causal"]["value"] is True and f["need"]["value"] == 4.0
    d = {r["id"]: r for r in compute.readouts("discrete", {"expr": "0.8^n*u(n)", "n0": 0, "n1": 200})}
    assert d["x0"]["value"] == pytest.approx(5.0, rel=1e-9)  # Σ 0.8ⁿ = 1/(1 − 0.8)
    assert d["pv"]["value"] == pytest.approx(d["e"]["value"], rel=1e-3)  # Parseval
    per = value("discrete", {"omega0": 1.0}, "per")
    assert per["value"] is False and per["text"] == "no"


@pytest.mark.parametrize(("view", "example"), [(v, k) for v, exs in EXAMPLES.items() for k in exs])
def test_every_example_computes_and_its_solver_checks_pass(view, example):
    rs = compute.readouts(view, EXAMPLES[view][example]["params"])
    assert rs and all(r["status"] in ("verified", "unchecked") for r in rs)
    assert all(r["status"] == "verified" for r in rs if r.get("solver")), rs


@pytest.mark.parametrize("view", VIEWS)
def test_defaults_compute_and_are_json(view):
    json.dumps(compute.readouts(view, DEFAULTS[view]), allow_nan=False)


# --- MCP: headless results, compute, undo/redo, export ----------------------------------------


def test_agent_gets_current_readouts_with_no_browser(tmp_path):
    out = call(tmp_path, "signals_studio_set", view="sampling", params={"f": 7, "fs": 10})
    res = out["results"]["sampling"]
    assert res["stale"] is False and res["revision"] == out["revision"] == 1
    alias = next(r for r in res["readouts"] if r["id"] == "alias")
    assert alias["value"] == pytest.approx(3) and alias["status"] == "verified"


def test_compute_does_not_change_the_shared_state(tmp_path):
    out = call(tmp_path, "signals_studio_compute", view="series", params={"wave": "triangle", "N": 9})
    c1 = next(r for r in out["readouts"] if r["id"] == "c1")
    assert c1["value"] == pytest.approx(8 / math.pi**2, rel=1e-4) and c1["status"] == "verified"
    assert call(tmp_path, "signals_studio_get_state")["revision"] == 0
    bad = call(tmp_path, "signals_studio_compute", view="series", params={"N": 0})
    assert "error" in bad


def test_undo_and_redo_walk_the_history(tmp_path):
    call(tmp_path, "signals_studio_set", view="series", params={"N": 9})
    call(tmp_path, "signals_studio_set", view="series", params={"N": 21})
    st = state_mod.load_state(tmp_path)
    assert st["undo"] == 2 and st["redo"] == 0
    back = call(tmp_path, "signals_studio_undo")
    assert back["views"]["series"]["N"] == 9 and back["undo"] == 1 and back["redo"] == 1
    back = call(tmp_path, "signals_studio_undo")
    assert back["views"]["series"]["N"] == DEFAULTS["series"]["N"]
    assert "error" in call(tmp_path, "signals_studio_undo")
    fwd = call(tmp_path, "signals_studio_redo")
    assert fwd["views"]["series"]["N"] == 9
    # A new edit clears redo.
    call(tmp_path, "signals_studio_set", view="series", params={"N": 3})
    assert state_mod.load_state(tmp_path)["redo"] == 0
    # Switching view or animation is not an undo step.
    call(tmp_path, "signals_studio_show", view="laplace", running=True)
    assert state_mod.load_state(tmp_path)["undo"] == 2


def test_export_writes_json_and_csv(tmp_path):
    call(tmp_path, "signals_studio_set", view="sampling", params={"f": 7, "fs": 10})
    out = call(tmp_path, "signals_studio_export", view="sampling", directory=str(tmp_path / "out"))
    doc = json.loads(Path(out["paths"][0]).read_text(encoding="utf-8"))
    assert doc["schema"] == "arc.signals_studio.export.v1" and doc["views"]["sampling"]["params"]["fs"] == 10
    csv_text = Path(out["paths"][1]).read_text(encoding="utf-8")
    assert csv_text.startswith("view,id,label,value,unit,status,reason") and "sampling,alias" in csv_text


# --- Typed H(s) ------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("text", "poles", "zeros", "gain"),
    [
        ("1/(s+2)", [(-2, 0)], [], 1.0),
        ("(s+1)/(s^2+2s+5)", [(-1, 2)], [(-1, 0)], 1.0),
        ("10/(s(s+2))", [(-2, 0), (0, 0)], [], 10.0),
        ("2(s+1)/((s+2)(s+3))", [(-3, 0), (-2, 0)], [(-1, 0)], 2.0),
        ("s/(s^2+4)", [(0, 2)], [(0, 0)], 1.0),
    ],
)
def test_typed_h_sets_roots_and_gain(text, poles, zeros, gain):
    roots, k = parse_h(text)
    got = {kind: sorted((round(r["re"], 9), round(r["im"], 9)) for r in roots if r["kind"] == kind) for kind in ("pole", "zero")}
    assert got == {"pole": sorted(poles), "zero": sorted(zeros)} and k == pytest.approx(gain)


@pytest.mark.parametrize(("text", "message"), [("s^2/(s+1)", "no more zeros than poles"), ("5", "at least one pole"), ("(s+1", "laplace.H")])
def test_typed_h_refuses_with_a_message(text, message):
    with pytest.raises(SignalsStudioError, match=message):
        parse_h(text)


def test_agent_types_h_and_dragging_clears_it(tmp_path):
    out = call(tmp_path, "signals_studio_set", view="laplace", params={"H": "1/(s+2)", "t": 1.0})
    assert out["views"]["laplace"]["roots"] == [{"kind": "pole", "re": -2.0, "im": 0.0}]
    h = next(r for r in out["results"]["laplace"]["readouts"] if r["id"] == "h")
    assert h["value"] == pytest.approx(math.exp(-2)) and h["status"] == "verified"
    out = call(tmp_path, "signals_studio_set", view="laplace", params={"gain": 3})
    assert out["views"]["laplace"]["H"] == ""


# --- HTTP routes the studio uses --------------------------------------------------------------


def test_routes_undo_readouts_export(tmp_path):
    from electrical_engineer.ui_server.app import create_app

    client = TestClient(create_app(tmp_path))
    assert client.post("/api/signals/undo").status_code == 409  # nothing to undo yet
    assert client.put("/api/signals/state", json={"view": "laplace", "params": {"H": "1/(s+2)"}}).status_code == 200
    assert client.put("/api/signals/state", json={"view": "laplace", "params": {"H": "s^3/(s+1)"}}).status_code == 400
    r = client.get("/api/signals/readouts", params={"view": "laplace"}).json()
    assert next(x for x in r["readouts"] if x["id"] == "dc")["value"] == pytest.approx(0.5)
    undone = client.post("/api/signals/undo").json()
    assert undone["views"]["laplace"]["roots"] == DEFAULTS["laplace"]["roots"] and undone["redo"] == 1
    assert client.post("/api/signals/redo").json()["views"]["laplace"]["H"] == "1/(s+2)"
    csv_resp = client.get("/api/signals/export", params={"view": "laplace", "format": "csv"})
    assert csv_resp.status_code == 200 and "laplace,dc" in csv_resp.text
    assert client.get("/api/signals/export", params={"view": "nope"}).status_code == 400
