"""The typed-signal language against ui/src/studio-engine/signals/expr_cases.json.

expr.test.js checks the same file against expr.js, so the two parsers evaluate, keep impulses,
parse H(s)/H(z) and refuse (word for word, with the position) the same way.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import pytest

from electrical_engineer.signals_studio import compute, figures
from electrical_engineer.signals_studio.expr import (
    ExprError,
    check_vars,
    compile_expr,
    expr_names,
    parse_rational,
)
from electrical_engineer.signals_studio.schema import DEFAULTS, SignalsStudioError, validate_patch

CASES = json.loads((Path(__file__).parents[2] / "ui/src/studio-engine/signals/expr_cases.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("c", CASES["eval"], ids=lambda c: c["text"])
def test_evaluates(c):
    assert compile_expr(c["text"], c["variable"], c.get("vars"))(c["x"]) == pytest.approx(c["want"], rel=1e-12, abs=1e-12)


@pytest.mark.parametrize("c", CASES["impulses"], ids=lambda c: c["text"])
def test_impulses(c):
    fn = compile_expr(c["text"], "t", c.get("vars"), impulses=True)
    assert fn(c["x"]) == pytest.approx(c["want"], abs=1e-12)
    assert [v for p in fn.impulses for v in p] == pytest.approx([v for p in c["impulses"] for v in p])


@pytest.mark.parametrize("c", CASES["errors"], ids=lambda c: c["text"][:30])
def test_errors(c):
    with pytest.raises(ExprError) as exc:
        compile_expr(c["text"], c["variable"], c.get("vars"), impulses=c.get("impulses", False))
    assert str(exc.value) == c["error"]
    assert exc.value.position == c["at"]


@pytest.mark.parametrize("c", CASES["rational"], ids=lambda c: c["text"])
def test_rational(c):
    r = parse_rational(c["text"], c["variable"])
    assert r["num"] == pytest.approx(c["num"]) and r["den"] == pytest.approx(c["den"]) and r["cancelled"] == c["cancelled"]


@pytest.mark.parametrize("c", CASES["rational_errors"], ids=lambda c: c["text"])
def test_rational_errors(c):
    with pytest.raises(ExprError) as exc:
        parse_rational(c["text"], c["variable"])
    assert (str(exc.value), exc.value.position) == (c["error"], c["at"])


@pytest.mark.parametrize("c", CASES["names"], ids=lambda c: c["text"])
def test_names(c):
    assert expr_names(c["text"], c["variable"]) == c["names"]


def test_textbook_transfer_functions():
    # Poles of 1/(s^2 + 2ζω s + ω²) with ζ = 0.5, ω = 1: −0.5 ± j0.866 (the studio's default RLC).
    import numpy as np

    r = parse_rational("1/(s^2 + s + 1)", "s")
    poles = sorted(np.roots(r["den"]), key=lambda p: p.imag)
    assert poles[1] == pytest.approx(complex(-0.5, math.sqrt(3) / 2))
    # y[n] = 0.5y[n-1] + x[n]  ->  H(z) = z/(z - 0.5): one zero at 0, one pole at 0.5.
    r = parse_rational("1/(1 - 0.5z^-1)", "z")
    assert np.roots(r["num"]).tolist() == [0.0] and np.roots(r["den"]).tolist() == [0.5]


def test_vars_are_checked():
    assert check_vars({"a": 1, "w0": 2}) == {"a": 1.0, "w0": 2.0}
    with pytest.raises(ExprError, match="at most 6"):
        check_vars({k: 1 for k in "abcfgh"} | {"k": 1})
    with pytest.raises(ExprError, match="finite"):
        check_vars({"a": math.inf})
    with pytest.raises(ExprError, match="finite"):
        check_vars({"a": True})


# --- The additions in the views: goldens, schema and figures ---------------------------------



def _ro(view, params):
    return {r["id"]: r for r in compute.readouts(view, params)}


def test_golden_impulse_convolution_is_a_shift():
    # x(t) * δ(t − 1) = x(t − 1): rect(t − 1) is 1 on (0.5, 1.5) and 0 outside.
    h = {"shape": "custom", "expr": "delta(t-1)"}
    for t, want in ((1.0, 1.0), (0.7, 1.0), (1.4, 1.0), (2.0, 0.0), (0.2, 0.0)):
        assert _ro("convolution", {"x": {"shape": "rect"}, "h": h, "t": t})["y"]["value"] == pytest.approx(want, abs=1e-12)
    # 2δ(t) * 3δ(t − 1) = 6δ(t − 1): ∫y counts the impulse; ∫x·∫h = 6.
    r = _ro("convolution", {"x": {"shape": "custom", "expr": "2*delta(t)"}, "h": {"shape": "custom", "expr": "3*delta(t-1)"}, "t": 0.5})
    assert r["ax"]["value"] == pytest.approx(6.0) and r["ay"]["value"] == pytest.approx(6.0)
    assert "impulse" in r["ay"]["reason"]


def test_golden_parameters():
    # e^(−at)u(t) * rect(t) at t = 1 with a = 2: ∫_{0.5}^{1.5} e^(−2τ) dτ = (e^(−1) − e^(−3))/2.
    x = {"shape": "custom", "expr": "exp(-a t)*u(t)", "vars": {"a": 2}}
    want = (math.exp(-1) - math.exp(-3)) / 2
    assert _ro("convolution", {"x": x, "h": {"shape": "rect"}, "t": 1.0})["y"]["value"] == pytest.approx(want, rel=1e-4)
    # X(0) of e^(−at)u(t) is 1/a.
    assert _ro("transform", {"signal": {**x, "vars": {"a": 3}}})["x0"]["value"] == pytest.approx(1 / 3, rel=5e-3)
    # A typed ramp k·t over one period T: sawtooth with |c₁| = kT/π, checked by quadrature.
    r = _ro("series", {"wave": "custom", "expr": "k*t", "vars": {"k": 0.5}, "T": 2.0})
    assert r["c1"]["value"] == pytest.approx(1 / math.pi, rel=1e-6) and r["c1"]["status"] == "verified"


def test_golden_impulse_train_series_and_transform():
    # δ(t) repeated every T: a₀ = 1/T, aₙ = 2/T; checked by the numeric solver's exact sifting.
    r = _ro("series", {"wave": "custom", "expr": "delta(t)", "T": 0.5})
    assert r["a0"]["value"] == pytest.approx(2.0) and r["c1"]["value"] == pytest.approx(4.0)
    assert r["a0"]["status"] == r["c1"]["status"] == "verified"
    assert r["power"]["value"] is None and r["power"]["text"] == "—"
    # F{δ} = 1, F{δ(t − 1)} = e^(−j2πf): X(0) = 1, energy infinite.
    t = _ro("transform", {"signal": {"shape": "custom", "expr": "delta(t-1)"}})
    assert t["x0"]["value"] == pytest.approx(1.0) and t["et"]["text"] == "∞" and t["bw"]["value"] is None
    m = compute.transform_model({"signal": {"shape": "custom", "expr": "delta(t-1)"}, "modulate": False})
    assert m["mags"] == pytest.approx(1.0)
    assert t["dft"]["status"] == "verified"


def test_golden_piecewise():
    # pw(t<0.5, 1, 0) over T = 1 is a square pulse train of duty ½: a₀ = ½, |c₁| = 2/π.
    r = _ro("series", {"wave": "custom", "expr": "pw(t<0.5, 1, 0)", "T": 1.0})
    assert r["a0"]["value"] == pytest.approx(0.5) and r["c1"]["value"] == pytest.approx(2 / math.pi, rel=1e-6)


def test_schema_takes_vars_and_impulses():
    out, _ = validate_patch("transform", DEFAULTS["transform"], {"signal": {"expr": "exp(-a t)*u(t)", "vars": {"a": 2}}})
    assert out["signal"]["vars"] == {"a": 2.0} and out["signal"]["shape"] == "custom"
    with pytest.raises(SignalsStudioError, match='Unknown name "a" at position 6; .*give "a" a value in vars'):
        validate_patch("transform", DEFAULTS["transform"], {"signal": {"expr": "exp(-a t)*u(t)"}})
    with pytest.raises(SignalsStudioError, match="is taken"):
        validate_patch("convolution", DEFAULTS["convolution"], {"x": {"expr": "exp(-t)", "vars": {"pi": 1}}})
    # Dropping a parameter the formula still uses is refused.
    with pytest.raises(SignalsStudioError, match='Unknown name "a"'):
        validate_patch("transform", out, {"signal": {"vars": {}}})
    out, _ = validate_patch("series", DEFAULTS["series"], {"wave": "custom", "expr": "k*t", "vars": {"k": 2}})
    assert out["vars"] == {"k": 2.0}
    with pytest.raises(SignalsStudioError, match="series.expr"):
        validate_patch("series", out, {"vars": {}})
    validate_patch("convolution", DEFAULTS["convolution"], {"h": {"expr": "delta(t-1)"}})
    # Views that can't treat an impulse exactly still refuse one.
    with pytest.raises(SignalsStudioError, match="not a function you can draw"):
        compute._vectorize("delta(t)")


def test_series_and_transform_panels():
    sp = figures.panels("series", {**DEFAULTS["series"], "wave": "custom", "expr": "delta(t)", "show_error": True, "show_phase": True})
    assert [p["id"] for p in sp] == ["time", "error", "spectrum", "phase"]
    spectrum = sp[2]["series"][0]
    assert spectrum["x"][:3] == pytest.approx([0, 1, 2]) and spectrum["y"][:3] == pytest.approx([1, 2, 2])
    tp = figures.panels("transform", {**DEFAULTS["transform"], "signal": {**DEFAULTS["transform"]["signal"], "width": 2.0}})
    assert [p["id"] for p in tp] == ["time", "magnitude", "phase"]
    mag = tp[1]["series"][0]
    i0 = min(range(len(mag["x"])), key=lambda i: abs(mag["x"][i]))
    assert mag["y"][i0] == pytest.approx(2.0, rel=1e-6)  # |X(0)| of rect(t/2) is 2
    assert figures.to_csv("transform", tp).startswith("view,panel,series,x,y")
