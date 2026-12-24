"""Signals Studio Discrete (Z-transform, DFT) and LTI views: parsers, goldens, solver checks, panels."""

from __future__ import annotations

import cmath
import math

import numpy as np
import pytest
from scipy import signal

from electrical_engineer.engines.ee_v2_runner import solve_ee_v2
from electrical_engineer.signals_studio import compute, figures
from electrical_engineer.signals_studio import zdomain as zd
from electrical_engineer.signals_studio.mcp_tools import handle_tool
from electrical_engineer.signals_studio.schema import (
    DEFAULTS,
    VIEWS,
    SignalsStudioError,
    validate_patch,
)


def ro(view: str, params: dict) -> dict:
    full = validate_patch(view, dict(DEFAULTS[view]), params)[0] if params else dict(DEFAULTS[view])
    return {r["id"]: r for r in compute.readouts(view, full)}


# --- Parsers ---------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("text", "num", "den"),
    [
        ("1/(1-0.5z^-1)", [1, 0], [1, -0.5]),
        ("(z+1)/(z^2-0.5z+0.06)", [1, 1], [1, -0.5, 0.06]),
        ("(1+z^-1)/(1-0.5z^-1+0.06z^-2)", [1, 1, 0], [1, -0.5, 0.06]),
        ("2z/(z - 1)", [2, 0], [1, -1]),
        ("z^-2", [1], [1, 0, 0]),
    ],
)
def test_rational_h_of_z(text, num, den):
    s = zd.z_system_from_text("hz", text)
    assert s["num"] == pytest.approx(num) and s["den"] == pytest.approx(den)


@pytest.mark.parametrize(
    ("text", "b", "a"),
    [
        ("y[n] = 0.5y[n-1] + x[n]", [1, 0], [1, -0.5]),
        ("y[n] - 0.9y[n-1] = (x[n] + x[n-1])/2", [0.5, 0.5], [1, -0.9]),
        ("2y[n] = y[n-1] + x[n-1]", [0, 0.5], [1, -0.5]),
        ("y[n+1] = 0.5y[n] + x[n]", [0, 1], [1, -0.5]),
    ],
)
def test_difference_equations(text, b, a):
    gb, ga = zd.parse_difference(text)
    assert gb == pytest.approx(b) and ga == pytest.approx(a)


@pytest.mark.parametrize(
    ("kind", "text", "message"),
    [
        ("hz", "z^2/(z-1)", "2 zeros but 1 poles"),
        ("hz", "z^0.5", "whole numbers"),
        ("hz", "1/(z-", "ends too early"),
        ("hz", "w/(z-1)", 'unknown name "w"'),
        ("diff", "y[n] = x[n+1]", "future inputs"),
        ("diff", "y[n] = y[n-1]*x[n]", "multiplied by numbers"),
        ("diff", "y[n] = x[n] + 1", "constant term"),
        ("diff", "x[n] = x[n-1]", "needs the output"),
    ],
)
def test_bad_systems_are_refused_with_a_reason(kind, text, message):
    with pytest.raises(zd.ZDomainError, match=message):
        zd.z_system_from_text(kind, text)


def test_roots_match_numpy():
    for c in ([1, -0.5, 0.06], [1, 2, 3, 4, 5], [1, -1.2728, 0.81], [2, 0, 0, -1]):
        mine = sorted(zd.roots(c), key=lambda z: (round(z.real, 6), z.imag))
        ref = sorted(np.roots(c), key=lambda z: (round(z.real, 6), z.imag))
        assert np.allclose(mine, ref, atol=1e-9)


# --- Goldens ---------------------------------------------------------------------------------


def test_golden_geometric_sequence_and_its_dtft():
    # 0.8ⁿu[n] ↔ 1/(1 − 0.8e^(−jΩ)), poles at 0.8, h[3] = 0.512
    r = ro("discrete", {"mode": "z", "hz": "1/(1-0.8z^-1)", "z_n": 3, "z_omega": math.pi / 4})
    assert r["hn"]["value"] == pytest.approx(0.8**3, rel=1e-12)
    assert r["Hw"]["value"] == pytest.approx(1 / abs(1 - 0.8 * cmath.exp(-1j * math.pi / 4)), rel=1e-12)
    assert r["roc"]["value"] == pytest.approx(0.8) and r["roc"]["text"] == "|z| > 0.8"
    assert r["dc"]["value"] == pytest.approx(5.0)
    assert all(r[k]["status"] == "verified" for k in ("hn", "Hw", "roc", "stable"))


def test_impulse_response_matches_lfilter_and_typed_forms_agree():
    for src, text in (("hz", "(z+1)/(z^2-0.5z+0.06)"), ("diff", "y[n] - 0.5y[n-1] + 0.06y[n-2] = x[n-1] + x[n-2]")):
        m = compute.z_model({"z_source": src, "hz": text, "diff_eq": text})
        imp = np.zeros(20)
        imp[0] = 1
        assert compute.impulse_z(m["b"], m["a"], 20) == pytest.approx(signal.lfilter(m["b"], m["a"], imp).tolist(), abs=1e-12)
        assert sorted(z.real for z in m["poles"]) == pytest.approx([0.2, 0.3])


def test_unstable_and_marginal_systems():
    r = ro("discrete", {"mode": "z", "z_source": "diff", "diff_eq": "y[n] = 1.1y[n-1] + x[n]", "z_n": 5})
    assert r["stable"]["value"] is False and r["stable"]["status"] == "verified"
    assert r["hn"]["value"] == pytest.approx(1.1**5)
    acc = ro("discrete", {"mode": "z", "z_source": "diff", "diff_eq": "y[n] = y[n-1] + x[n]"})
    assert acc["stable"]["value"] is False and acc["dc"]["value"] is None  # pole on the unit circle


def test_moving_average_nulls_two_pi_over_three():
    r = ro("discrete", {"mode": "z", "z_source": "diff", "diff_eq": "y[n] = (x[n]+x[n-1]+x[n-2])/3", "z_omega": 2 * math.pi / 3})
    assert abs(r["Hw"]["value"]) < 1e-12 and r["dc"]["value"] == pytest.approx(1.0)


def test_dft_samples_the_dtft_and_obeys_parseval():
    r = ro("discrete", {"mode": "dft", "expr": "0.8^n*u(n)", "dft_L": 8, "dft_N": 32})
    xs = 0.8 ** np.arange(8)
    k = r["k"]["value"]
    assert k == 1 and r["xk"]["value"] == pytest.approx(abs(np.sum(xs * np.exp(-2j * math.pi * k * np.arange(8) / 32))))
    assert r["pk"]["value"] == pytest.approx(r["e"]["value"]) == pytest.approx(np.sum(xs**2))
    c = ro("discrete", {"mode": "dft", "expr": "cos(2*pi*0.1*n)", "dft_L": 20, "dft_N": 20})
    assert c["k"]["value"] == 2 and c["xk"]["value"] == pytest.approx(10.0)  # two whole cycles: L/2
    assert all(c[i]["status"] == "verified" for i in ("k", "xk", "pk"))


def test_dft_length_must_cover_the_samples():
    with pytest.raises(SignalsStudioError, match="at least dft_L"):
        validate_patch("discrete", dict(DEFAULTS["discrete"]), {"dft_L": 40, "dft_N": 32})


def test_golden_lti_outputs():
    # pulse of 2 s into 1/(s+1): y(1) = 1 − e^(−1); |H(j1)| = 1/√2; |X(j1)| = |2 sinc|: 2|sin 1|
    r = ro("lti", {})
    assert r["y"]["value"] == pytest.approx(1 - math.exp(-1), rel=1e-4)
    assert r["hw"]["value"] == pytest.approx(1 / math.sqrt(2), rel=1e-12)
    assert r["xw"]["value"] == pytest.approx(2 * abs(math.sin(1.0)), rel=1e-3)
    # e^(−t)u(t) * e^(−2t)u(t) = e^(−t) − e^(−2t)
    e = ro("lti", {"system": "h", "x": "exp(-t)*u(t)", "h": "exp(-2t)*u(t)", "t": 1.0})
    assert e["y"]["value"] == pytest.approx(math.exp(-1) - math.exp(-2), rel=1e-3)
    # step into y[n] = 0.5y[n−1] + x[n]: y[n] = 2 − 0.5ⁿ
    d = ro("lti", {"system": "diff", "xn": "u(n)", "n": 3})
    assert d["y"]["value"] == pytest.approx(2 - 0.5**3) and d["dc"]["value"] == pytest.approx(2.0)
    for rs in (r, e, d):
        assert all(rs[i]["status"] == "verified" for i in ("y", "xw", "hw", "yw")), rs


def test_second_order_step_response():
    r = ro("lti", {"x": "u(t)", "hs": "4/(s^2+2s+4)", "t": 2.0})
    wd, zeta = math.sqrt(3), 0.5
    want = 1 - math.exp(-2) / math.sqrt(1 - zeta**2) * math.sin(wd * 2 + math.acos(zeta))
    assert r["y"]["value"] == pytest.approx(want, rel=1e-3) and r["stability"]["value"] == "stable"


def test_lti_refuses_improper_or_poleless_h_of_s():
    with pytest.raises(SignalsStudioError, match="no more zeros than poles"):
        validate_patch("lti", dict(DEFAULTS["lti"]), {"hs": "s^2/(s+1)"})
    with pytest.raises(SignalsStudioError, match="at least one pole"):
        validate_patch("lti", dict(DEFAULTS["lti"]), {"hs": "3"})


# --- Solvers, panels, MCP --------------------------------------------------------------------


def test_new_solvers_through_the_runner():
    z = solve_ee_v2({"solver": "z_system_response", "b": [1, 0], "a": [1, -0.8], "n_eval": 4, "omega": 0.0})
    assert z["value"] == pytest.approx(0.8**4) and z["result"]["H_mag"] == pytest.approx(5.0)
    d = solve_ee_v2({"solver": "dft_bin", "samples": [1, 1, 1, 1], "n_fft": 4, "k": 0})
    assert d["value"] == pytest.approx(4.0) and d["result"]["parseval"] == pytest.approx(4.0)
    y = solve_ee_v2({"solver": "lti_response_at", "x_expr": "u(t)", "x_lo": 0, "x_hi": 20, "t_eval": 1, "num": [1], "den": [1, 1], "h_hi": 10})
    assert y["value"] == pytest.approx(1 - math.exp(-1), rel=1e-6)


def test_lti_is_a_view_with_panels():
    assert "lti" in VIEWS
    assert {"discrete", "lti"} <= set(figures.views_with_panels())
    for params, ids in (
        ({}, ["time", "freq"]),
        ({"system": "diff"}, ["time", "freq"]),
    ):
        assert [p["id"] for p in figures.panels("lti", {**DEFAULTS["lti"], **params})] == ids
    assert [p["id"] for p in figures.panels("discrete", {**DEFAULTS["discrete"], "mode": "z"})] == ["zplane", "h", "H"]
    assert [p["id"] for p in figures.panels("discrete", {**DEFAULTS["discrete"], "mode": "dft"})] == ["x", "dft"]


def test_agent_sets_a_z_system_and_gets_verified_numbers(tmp_path):
    out = handle_tool("signals_studio_set", {"view": "discrete", "params": {"mode": "z", "hz": "1/(1-0.8z^-1)"}}, root=tmp_path)
    assert "error" not in out, out
    bad = handle_tool("signals_studio_set", {"view": "discrete", "params": {"hz": "z^2/(z-1)"}}, root=tmp_path)
    assert "2 zeros but 1 poles" in bad["error"]
    lti = handle_tool("signals_studio_load_example", {"view": "lti", "example": "diff_step"}, root=tmp_path)
    assert "error" not in lti, lti
