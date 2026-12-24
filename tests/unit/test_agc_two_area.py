"""Golden checks for EEC-301 Exp 7 two-area AGC twin."""

from __future__ import annotations

import pytest

from electrical_engineer.engines.agc_two_area import TwoAreaAgcCase, simulate_two_area
from electrical_engineer.engines.eec301_goldens import load_exp07_golden
from electrical_engineer.nodes.sim import run_agc_two_area


def test_primary_steady_matches_exp07() -> None:
    gold = load_exp07_golden()
    case = TwoAreaAgcCase.eec301_default()
    out = simulate_two_area(case, run="primary", t_end_s=30.0)
    st = out["steady"]
    ref = gold["run1_primary"]["steady"]
    assert abs(st["df1_hz"] - ref["df1_Hz"]) < 0.002
    assert abs(st["P12_MW"] - ref["P12_MW"]) < 0.5
    assert abs(st["Pm1_MW"] - ref["Pm1_MW"]) < 0.5


def test_agc_steady_frequency_and_tie_near_zero() -> None:
    gold = load_exp07_golden()
    case = TwoAreaAgcCase.eec301_default().with_k(0.3)
    out = simulate_two_area(case, run="agc", t_end_s=60.0)
    st = out["steady"]
    ref = gold["run2_agc"]["steady"]
    assert abs(st["df1_hz"] - ref["df1_Hz"]) < 1e-4
    assert abs(st["P12_MW"] - ref["P12_MW"]) < 0.01
    assert abs(st["Pm1_MW"] - 100.0) < 0.05


def test_agc_first_dip_and_peak_tie() -> None:
    gold = load_exp07_golden()
    case = TwoAreaAgcCase.eec301_default().with_k(0.3)
    out = simulate_two_area(case, run="agc", t_end_s=60.0)
    dip = out["first_dip"]
    peak = out["peak_P12"]
    assert abs(dip["f1_Hz"] - gold["run2_agc"]["first_dip"]["f1_Hz"]) < 0.002
    assert abs(peak["P12_MW"] - gold["run2_agc"]["peak_P12"]["P12_MW"]) < 0.05


def test_gain_one_diverges() -> None:
    gold = load_exp07_golden()
    row = next(r for r in gold["run4_gain_sweep"] if r["K"] == 1.0)
    case = TwoAreaAgcCase.eec301_default()
    out = simulate_two_area(case.with_k(1.0), run="agc", t_end_s=60.0)
    assert row["diverged"] is True
    assert out["diverged"] is True


def _node(tmp_path, problem: dict) -> dict:
    return run_agc_two_area({"run_dir": str(tmp_path), "problem": problem}, {})


def test_node_uses_every_given(tmp_path) -> None:
    # Droop: df = -dP/(beta1 + beta2), beta = D + 1/R.
    out = _node(tmp_path, {"dpl_mw": 300, "f0_hz": 50, "base_mva": 2000})
    assert out["unchecked"] is False
    assert out["psa"]["primary_steady"]["df1_hz"] == pytest.approx(-0.15 / (20.6 + 16.9) * 50, rel=5e-3)

    area = {"tg": 0.2, "tt": 0.5, "m": 10.0, "d": 1.0, "r": 0.1, "b": 11.0}
    out = _node(tmp_path, {"K": 0.3, "area1": area, "area2": area, "dpl2_pu": 0.05, "f0_hz": 50})
    st = out["psa"]["primary_steady"]
    assert st["df1_hz"] == pytest.approx(-0.05 / (11 + 11) * 50, rel=5e-3)
    assert st["P12_pu"] == pytest.approx(0.025, rel=5e-3)  # area 1 exports half of area 2's step


@pytest.mark.parametrize(
    "problem",
    [
        {"K": 0.3, "R1": 0.1, "D1": 2},  # not inputs of this model
        {"K": 0},  # that is the primary run, not AGC
        {"K": 1.0},  # diverges (Exp 7 gain sweep)
        {"K": 0.05},  # still drifting at 60 s
        {"K": 0.3, "area1": {"tg": 0.2}},
    ],
)
def test_node_rejects_what_it_cannot_answer(tmp_path, problem: dict) -> None:
    out = _node(tmp_path, problem)
    assert out["ok"] is False and out["unchecked"] is True
    assert "value" not in out and out["error"]
