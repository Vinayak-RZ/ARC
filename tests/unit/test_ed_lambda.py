"""Golden checks for EEC-301 Exp 8 λ-iteration ED."""

from __future__ import annotations

import numpy as np
import pytest

from electrical_engineer.engines.ed_lambda import EdCase, solve_lambda_ed
from electrical_engineer.engines.eec301_goldens import load_exp08_golden
from electrical_engineer.nodes.sim import run_ed_lambda


def test_ed_cases_match_exp08_json() -> None:
    gold = load_exp08_golden()
    case = EdCase.eec301_default()
    for key in ("PD_450", "PD_500", "PD_300"):
        g = gold["cases"][key]
        r = solve_lambda_ed(case, g["PD"])
        assert abs(r["lam"] - g["lam"]) < 1e-9
        for i in range(3):
            assert abs(r["P"][i] - g["P"][i]) < 1e-6
        assert r["status"] == g["status"]


def test_pd_500_unit2_at_max() -> None:
    gold = load_exp08_golden()["cases"]["PD_500"]
    r = solve_lambda_ed(EdCase.eec301_default(), 500.0)
    assert r["status"][1] == "at_max"
    assert r["P"][1] == gold["P"][1] == 150.0
    assert r["IC"][1] < r["lam"]


def test_unit_put_at_pmin_is_released_when_lambda_rises() -> None:
    # Unlimited λ = (250 + 100 + 400)/100 = 7.5 puts unit 2 below 50 MW and unit 1 at 275 MW.
    # With unit 1 held at 150, unit 2 must carry 100 MW: λ = 8 + 0.02*100 = 10.
    r = solve_lambda_ed(EdCase.from_coeff_lists([0, 0], [2, 8], [0.01, 0.01], [50, 50], [150, 300]), 250)
    assert r["P"] == pytest.approx([150, 100])
    assert r["lam"] == pytest.approx(10.0)
    assert r["status"] == ["at_max", "free"]


def test_random_cases_match_bisection() -> None:
    rng = np.random.default_rng(301)
    for _ in range(200):
        n = int(rng.integers(1, 7))
        b, c, pmin = rng.uniform(1, 12, n), rng.uniform(1e-3, 0.05, n), rng.uniform(0, 100, n)
        pmax = pmin + rng.uniform(0, 300, n)
        pd = rng.uniform(pmin.sum(), pmax.sum())
        lo, hi = 0.0, 100.0
        for _ in range(100):
            mid = (lo + hi) / 2
            if np.clip((mid - b) / (2 * c), pmin, pmax).sum() < pd:
                lo = mid
            else:
                hi = mid
        r = solve_lambda_ed(EdCase.from_coeff_lists([0.0] * n, *(x.tolist() for x in (b, c, pmin, pmax))), pd)
        np.testing.assert_allclose(r["P"], np.clip((hi - b) / (2 * c), pmin, pmax), atol=1e-6)


@pytest.mark.parametrize("pd", [50.0, 1000.0])
def test_infeasible_demand_is_rejected(pd: float, tmp_path) -> None:
    with pytest.raises(ValueError, match="100 to 570 MW"):
        solve_lambda_ed(EdCase.eec301_default(), pd)
    out = run_ed_lambda({"run_dir": str(tmp_path), "problem": {"PD": pd}}, {})
    assert out["ok"] is False and out["unchecked"] is True and "value" not in out


@pytest.mark.parametrize(
    "problem",
    [
        {"b": [8, 7], "c": [0.01, 0.02], "pd_mw": 100},
        {"units": [{"b": 8, "c": 0.01, "pmin": 0, "pmax": 100}]},
        {"b": [8, 7], "c": [0.01], "pmin": [0, 0], "pmax": [100, 100], "PD": 100},
    ],
)
def test_incomplete_unit_data_does_not_fall_back_to_the_lab_sheet(problem: dict, tmp_path) -> None:
    out = run_ed_lambda({"run_dir": str(tmp_path), "problem": problem}, {})
    assert out["ok"] is False and out["unchecked"] is True and out["error"]
