"""Signals Studio on the server: headless readouts, goldens and parity with the browser."""

from __future__ import annotations

import json
import math
from pathlib import Path

import pytest

from electrical_engineer.signals_studio import compute, parity
from electrical_engineer.signals_studio.mcp_tools import handle_tool
from electrical_engineer.signals_studio.schema import (
    DEFAULTS,
    EXAMPLES,
    VIEWS,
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
    elif want is None or isinstance(want, str):
        assert got == want, f"{path}: {got} != {want}"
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
    # A typed wave is checked by quadrature now.
    typed = value("series", {"wave": "custom", "expr": "exp(-t/2)", "T": math.pi}, "c1")
    assert typed["status"] == "verified" and typed["solver"] == "fourier_series_numeric"
    h1 = value("series", {"system": "lowpass", "cutoff": 1.0, "T": 1.0}, "h1")
    assert h1["value"] == pytest.approx(1 / math.sqrt(2), rel=1e-9)


def test_golden_transform_and_parseval():
    rs = {r["id"]: r for r in compute.readouts("transform", {"signal": {"shape": "rect", "width": 2.0}})}
    assert rs["x0"]["value"] == pytest.approx(2.0)  # ∫ rect(t/2) dt
    assert rs["et"]["value"] == pytest.approx(2.0, rel=1e-3)
    assert rs["ef"]["value"] == pytest.approx(rs["et"]["value"], rel=1e-2)  # Parseval
    assert rs["dft"]["status"] == "verified"
    assert rs["x0"]["status"] == rs["et"]["status"] == "verified"


def test_checks_cover_the_views_that_were_unchecked():
    conv = value("convolution", {}, "y")
    assert conv["status"] == "verified" and conv["solver"] == "ct_convolution_at"
    f = {r["id"]: r for r in compute.readouts("filters", {"taper": "hamming", "delay": 4.0})}
    assert all(f[k]["status"] == "verified" for k in ("causal", "ripple", "stop"))
    # The studio's trapezoid loses ~0.5% at the jump of e^(−2t)u(t): the check says so instead of passing it.
    et = value("transform", {"signal": {"shape": "exp", "width": 0.5}}, "et")
    assert et["status"] == "unchecked" and "differs from the solver (0.25)" in et["reason"]
    # Typed and truncated signals stay unchecked, with a reason.
    typed = value("convolution", {"x": {"shape": "custom", "expr": "exp(-t)*u(t)"}}, "y")
    assert typed["status"] == "unchecked" and "rect, tri, gaussian and exp" in typed["reason"]
    assert "no solver check for sinc" in value("transform", {"signal": {"shape": "sinc"}}, "x0")["reason"].lower()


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


def _rs(view: str, patch: dict) -> dict:
    from electrical_engineer.signals_studio.schema import validate_patch

    params = validate_patch(view, DEFAULTS[view], patch)[0]
    return {r["id"]: r for r in compute.readouts(view, params)}


def test_golden_typed_h():
    # (s+1)/(s²+2s+5): zero −1, poles −1 ± 2j; residues ½ each; h(t) = e^(−t)cos 2t; H(0) = 1/5
    out = _rs("laplace", {"H": "(s+1)/(s^2+2s+5)", "t": 1.0, "w": 2.0})
    assert out["h"]["value"] == pytest.approx(math.exp(-1) * math.cos(2), rel=1e-9)
    assert out["dc"]["value"] == pytest.approx(0.2) and out["dc"]["status"] == "verified"
    assert out["pfe"]["value"] == pytest.approx([0.5, 0.5]) and out["pfe"]["status"] == "verified"
    H = (2j + 1) / ((2j) ** 2 + 4j + 5)
    assert out["mag"]["value"] == pytest.approx(20 * math.log10(abs(H))) and out["mag"]["status"] == "verified"
    assert out["phase"]["value"] == pytest.approx(math.degrees(math.atan2(H.imag, H.real)))
    # 10/(s(s+2)) = 5/s − 5/(s+2): impulse response 5 − 5e^(−2t); a pole at 0, so no DC gain
    out = _rs("laplace", {"H": "10/s(s+2)", "input": "impulse", "t": 1.0})
    assert out["y"]["value"] == pytest.approx(5 - 5 * math.exp(-2)) and out["y"]["status"] == "verified"
    assert out["stability"]["value"] == "marginal" and out["dc"]["value"] is None
    # 5/((s+1)(s+3)): step response 5/3 − 2.5e^(−t) + (5/6)e^(−3t)
    out = _rs("laplace", {"H": "5/((s+1)(s+3))", "input": "step", "t": 1.0})
    assert out["y"]["value"] == pytest.approx(5 / 3 - 2.5 * math.exp(-1) + 5 / 6 * math.exp(-3)) and out["y"]["status"] == "verified"
    assert out["pfe"]["text"] == "2.5/(s + 1) − 2.5/(s + 3)"
    assert out["fv"]["value"] == pytest.approx(5 / 3) and out["fv"]["status"] == "verified"


def test_golden_typed_input():
    # 1/(s+2) driven by e^(−t)u(t): y = e^(−t) − e^(−2t); X(s) = 1/(s+1), X(1) = ½
    out = _rs("laplace", {"H": "1/(s+2)", "input": "typed", "x": "exp(-t)*u(t)", "t": 1.0})
    assert out["y"]["value"] == pytest.approx(math.exp(-1) - math.exp(-2), rel=1e-9) and out["y"]["status"] == "verified"
    assert out["X"]["text"] == "1/(s + 1)" and out["X_at"]["value"] == pytest.approx(0.5) and out["X_at"]["status"] == "verified"
    # repeated pole: 1/(s+1) driven by e^(−t)u(t) gives t·e^(−t)
    out = _rs("laplace", {"H": "1/(s+1)", "input": "typed", "x": "exp(-t)u(t)", "t": 2.0})
    assert out["y"]["value"] == pytest.approx(2 * math.exp(-2), rel=1e-9) and out["y"]["status"] == "verified"
    # no library pair: rect(t − 1) into 1/(s+1) is 1 − e^(−(t−0.5)) at t = 1.5, by numerical convolution
    out = _rs("laplace", {"H": "1/(s+1)", "input": "typed", "x": "rect(t-1)", "t": 1.5})
    assert out["y"]["value"] == pytest.approx(1 - math.exp(-1), rel=1e-3) and out["y"]["status"] == "verified"
    assert out["X"]["text"] == "not in the library" and "rect" in out["X"]["reason"]
    assert "delay" in _rs("laplace", {"input": "typed", "x": "u(t-1)"})["X"]["reason"]


def test_typed_h_validation_and_dragging_clears_it():
    from electrical_engineer.signals_studio.schema import SignalsStudioError, validate_patch

    params, changed = validate_patch("laplace", DEFAULTS["laplace"], {"H": "(s+1)/(s^2+2s+5)"})
    assert params["roots"] == [{"kind": "zero", "re": -1.0, "im": 0.0}, {"kind": "pole", "re": -1.0, "im": 2.0}]
    assert params["gain"] == 1.0 and {"H", "roots"} <= set(changed)
    moved, changed = validate_patch("laplace", params, {"roots": [{"kind": "pole", "re": -2.0, "im": 0.0}]})
    assert moved["H"] == "" and changed["H"] == ""
    for bad, msg in [("s^2/(s+1)", "no more zeros"), ("1/(s+1", "never closed"), ("sin(s)", "polynomials"), ("s+1", "at least one pole")]:
        with pytest.raises(SignalsStudioError, match=msg):
            validate_patch("laplace", DEFAULTS["laplace"], {"H": bad})


def test_golden_typed_sampling():
    # sinc(4t) ↔ ¼·rect(f/4): band edge 2 Hz, Nyquist rate 4 Hz
    out = _rs("sampling", {"mode": "typed", "expr": "sinc(4t)", "fs": 10.0})
    assert out["bw"]["value"] == 2.0 and out["rate"]["value"] == 4.0 and out["bl"]["value"] is True
    assert out["ok"]["value"] is True and out["ok"]["status"] == "verified"
    assert out["err"]["value"] < 1e-4  # oversampled: ideal reconstruction is exact up to truncation
    # sinc²(2t) at 3 Hz: band edge 2 Hz folds to 1 Hz
    out = _rs("sampling", {"mode": "typed", "expr": "sinc(2t)^2", "fs": 3.0})
    assert out["ok"]["value"] is False and out["alias"]["value"] == pytest.approx(1.0) and out["alias"]["status"] == "verified"
    # e^(−|t|) ↔ 2/(1 + (2πf)²): not band-limited; 99 % of the energy lies below B where
    # (2/π)(atan u + u/(1+u²)) = 0.99, u = 2πB  →  B ≈ 0.551 Hz
    out = _rs("sampling", {"mode": "typed", "expr": "exp(-abs(t))", "fs": 4.0})
    assert out["bl"]["value"] is False and out["rate"]["value"] is None and "not band-limited" in out["rate"]["reason"].lower()
    assert out["bw"]["value"] == pytest.approx(0.551, abs=0.01)


def test_golden_tones():
    # 1 Hz + 3 Hz at 4 Hz: 3 Hz aliases to 1 Hz; Nyquist needs 6 Hz
    out = _rs("sampling", {"mode": "tones", "tones": [{"f": 1, "amp": 1}, {"f": 3, "amp": 0.5}], "fs": 4.0})
    assert out["aliases"]["value"] == [1.0, 1.0] and out["aliases"]["status"] == "verified"
    assert out["ok"]["value"] is False and out["rate"]["value"] == 6.0
    out = _rs("sampling", {"mode": "tones", "tones": [{"f": 1, "amp": 1}, {"f": 3, "amp": 0.5}], "fs": 10.0})
    assert out["ok"]["value"] is True and out["err"]["value"] < 1e-9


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


def test_golden_practical_filters():
    bw = {r["id"]: r for r in compute.readouts("filters", EXAMPLES["filters"]["butterworth_4"]["params"])}
    assert bw["hc"]["value"] == pytest.approx(-10 * math.log10(2), abs=1e-9) and bw["hc"]["status"] == "verified"
    assert bw["gd"]["value"] == pytest.approx(1 / (2 * math.pi * math.sin(math.pi / 8)), rel=1e-9)
    assert all(bw[k]["status"] == "verified" for k in ("gd", "ypk", "ey"))
    ch = value("filters", EXAMPLES["filters"]["chebyshev_4"]["params"], "hc")
    assert ch["value"] == pytest.approx(-1.0, abs=1e-9)
    rc = {r["id"]: r for r in compute.readouts("filters", {"design": "rc", "by": "parts", "R_ohm": 1000, "C_farad": 1e-4, "input": "u(t)"})}
    assert rc["fc"]["value"] == pytest.approx(1 / (2 * math.pi * 0.1)) and rc["fc"]["status"] == "verified"
    assert rc["gd"]["value"] == pytest.approx(0.1, rel=1e-12)
    assert rc["ypk"]["value"] == pytest.approx(1.0, abs=1e-4)  # step response settles at 1
    rlc = {r["id"]: r for r in compute.readouts("filters", {"design": "rlc", "type": "lowpass", "by": "fc", "W": 1.0, "Q": 2.0})}
    assert rlc["hc"]["value"] == pytest.approx(20 * math.log10(2), abs=1e-9)
    assert rlc["q"]["status"] == "unchecked"
    # The windowed ideal filter: linear phase, delay t_d; its output stays unchecked.
    ideal = {r["id"]: r for r in compute.readouts("filters", {"delay": 4.0})}
    assert ideal["gd"]["value"] == 4.0 and ideal["ypk"]["status"] == "unchecked"


def test_filters_validation():
    from electrical_engineer.signals_studio.schema import SignalsStudioError, validate_patch

    with pytest.raises(SignalsStudioError, match="no band-pass"):
        validate_patch("filters", DEFAULTS["filters"], {"design": "rc", "type": "bandpass"})
    with pytest.raises(SignalsStudioError, match="must be below f0"):
        validate_patch("filters", DEFAULTS["filters"], {"design": "butterworth", "type": "bandpass", "W": 5.0, "f0": 3.0})
    with pytest.raises(SignalsStudioError, match="order"):
        validate_patch("filters", DEFAULTS["filters"], {"order": 9})
    with pytest.raises(SignalsStudioError, match="input"):
        validate_patch("filters", DEFAULTS["filters"], {"input": "sin("})


def test_golden_dt_convolution_from_formulas():
    # 0.8ⁿu[n] * (u[n] − u[n−5]): y[n] = Σ_{k=max(0,n−4)}^{n} 0.8^k, checked against numpy.convolve
    ex = EXAMPLES["convolution"]["dt_exp_conv_pulse"]["params"]
    rs = {r["id"]: r for r in compute.readouts("convolution", ex)}
    assert rs["yseq"]["status"] == rs["ysum"]["status"] == "verified"
    assert rs["yn"]["value"] == pytest.approx(sum(0.8**k for k in range(5)), rel=1e-12)  # n = 4
    y = rs["yseq"]["value"]
    for n in range(len(y)):
        want = sum(0.8**k for k in range(max(0, n - 4), min(n, 20) + 1))
        assert y[n] == pytest.approx(want, rel=1e-12), n
    tri = value("convolution", EXAMPLES["convolution"]["dt_pulse_conv_pulse"]["params"], "yseq")
    assert tri["value"] == [1, 2, 3, 4, 3, 2, 1]
    assert compute.formula_sequence("u(n)-u(n-5)", -4, 12) == ([1.0] * 5, 0)


def test_dt_formula_validation():
    from electrical_engineer.signals_studio.schema import SignalsStudioError, validate_patch

    with pytest.raises(SignalsStudioError, match="at most 64"):
        validate_patch("convolution", DEFAULTS["convolution"], {"k_lo": 0, "k_hi": 80})
    with pytest.raises(SignalsStudioError, match="k_hi must be above"):
        validate_patch("convolution", DEFAULTS["convolution"], {"k_lo": 5, "k_hi": 5})


def test_panels_for_filters_and_convolution():
    from electrical_engineer.signals_studio import figures

    for view, params in [
        ("filters", {}),
        ("filters", EXAMPLES["filters"]["chebyshev_4"]["params"]),
        ("filters", {"type": "highpass"}),
        ("convolution", {}),
        ("convolution", EXAMPLES["convolution"]["dt_exp_conv_pulse"]["params"]),
    ]:
        merged = {**DEFAULTS[view], **params}
        ps = figures.panels(view, merged)
        assert ps and all(s["x"] and len(s["x"]) == len(s["y"]) for p in ps for s in p["series"]), view
        assert figures.to_csv(view, ps).startswith("view,panel")


# Readouts where the studio's grid really is off by more than the check allows; the check reports
# them as unchecked, which is the point. Fixing the studio's integration would remove them.
KNOWN_GAPS = {("transform", "exp_a_2", "et")}  # trapezoid across the jump of e^(−2t)u(t): −0.5%


@pytest.mark.parametrize(("view", "example"), [(v, k) for v, exs in EXAMPLES.items() for k in exs])
def test_every_example_computes_and_its_solver_checks_pass(view, example):
    rs = compute.readouts(view, EXAMPLES[view][example]["params"])
    assert rs and all(r["status"] in ("verified", "unchecked") for r in rs)
    failed = {(view, example, r["id"]) for r in rs if r.get("solver") and r["status"] != "verified"}
    assert failed <= KNOWN_GAPS, rs


@pytest.mark.parametrize("view", VIEWS)
def test_defaults_compute_and_are_json(view):
    json.dumps(compute.readouts(view, DEFAULTS[view]), allow_nan=False)


# --- MCP: headless results, compute, undo/redo, export ----------------------------------------


def test_agent_gets_current_readouts_with_no_browser(tmp_path):
    out = call(tmp_path, "signals_studio_set", view="sampling", params={"f": 7, "fs": 10})
    res = out["results"]["sampling"]
    assert res["stale"] is False and res["revision"] == out["revision"] == 2
    alias = next(r for r in res["readouts"] if r["id"] == "alias")
    assert alias["value"] == pytest.approx(3) and alias["status"] == "verified"


def test_compute_does_not_change_the_shared_state(tmp_path):
    out = call(tmp_path, "signals_studio_compute", view="series", params={"wave": "triangle", "N": 9})
    c1 = next(r for r in out["readouts"] if r["id"] == "c1")
    assert c1["value"] == pytest.approx(8 / math.pi**2, rel=1e-4) and c1["status"] == "verified"
    assert call(tmp_path, "signals_studio_get_state")["revision"] == 1
    bad = call(tmp_path, "signals_studio_compute", view="series", params={"N": 0})
    assert "error" in bad


def test_get_state_has_every_view_and_writes_nothing_new(tmp_path):
    out = call(tmp_path, "signals_studio_get_state")
    assert set(out["results"]) == set(VIEWS)
    assert all(r["source"] == "server" and r["readouts"] for r in out["results"].values())
    assert not (tmp_path / ".electrical-engineer" / "signals_studio" / "results.json").exists()


def test_load_example_returns_its_readouts(tmp_path):
    out = call(tmp_path, "signals_studio_load_example", view="laplace", example="exp_2t")
    h = next(r for r in out["results"]["laplace"]["readouts"] if r["id"] == "h")
    assert h["status"] == "verified"
